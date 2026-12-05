/*
 * background.js
 * Static bootstrapper - Service Worker (MV3).
 *
 * Responsibilities:
 *   1. Generic Chrome API RPC dispatcher (resolves any chrome.* path dynamically).
 *   2. Dynamic runtime update coordinator (version check, download, hash verification,
 *      register/update userScripts).
 *   3. Event routing (forwards chrome.* events back to the runtime via the bridge).
 *
 * This file is part of the stable bootstrapper and must avoid game-specific logic.
 */

// --- Configuration ---
const DEV_MODE = true;

// SOCLE_HASH is baked into the extension at release time (generate_zip_socle).
// In dev source it is null — production builds patch it to the computed hash.
// Used to detect when the installed socle is incompatible with the remote runtime.
const SOCLE_HASH = null;

const GITHUB_OWNER = 'ArpegorPSGH';
const GITHUB_REPO = 'Outiiil';
const GITHUB_ZIP_PREFIX = 'Outiiil-v';
const GITHUB_RELEASES_URL = 'https://github.com/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/releases';
const GITHUB_LATEST_RELEASE_URL = 'https://github.com/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/releases/latest';
const GITHUB_DEFAULT_BRANCH = 'dev';
// Chemin de base GitHub des documents. Le bouton "Instructions" du toast bloqué
// ouvre la doc d'installation/mise à jour du socle de la DERNIERE RELEASE (commit source
// déclaré dans le version.json déployé sur la branche release), via
// OUTIIIL_DOC_GITHUB_BASE_URL + source_commit + OUTIIIL_DOC_DIR.
// GITHUB_DOC_URL est la cible dégradée (branche dev) si source_commit est absent.
const OUTIIIL_DOC_GITHUB_BASE_URL = 'https://github.com/' + GITHUB_OWNER + '/' + GITHUB_REPO +
    '/blob/';
const OUTIIIL_DOC_DIR = 'documentation/';
const GITHUB_DOC_URL = OUTIIIL_DOC_GITHUB_BASE_URL + GITHUB_DEFAULT_BRANCH + '/' + OUTIIIL_DOC_DIR;
const BASE_UPDATE_URL = 'https://arpegorpsgh.github.io/Outiiil/dist/';
const DEPLOYED_BRANCH = 'release';
const VERSION_URL = BASE_UPDATE_URL + 'version.json';
const GAME_MATCHES = ['http://*.fourmizzz.fr/*', 'https://*.fourmizzz.fr/*'];
const USER_SCRIPT_ID = 'outiiil-runtime';
const STORAGE_KEY_VERSION = 'outiiil_runtime_version';
const STORAGE_KEY_CODE = 'outiiil_runtime_code';
const STORAGE_KEY_CSS = 'outiiil_runtime_css';
const STORAGE_KEY_IMAGES = 'outiiil_cached_images';
const STORAGE_KEY_SHA256 = 'outiiil_runtime_sha256';
const STORAGE_KEY_PENDING_TOAST = 'outiiil_pending_toast';
const UPDATE_CHECK_INTERVAL_MS = 60000;
const EXPORT_CHECK_INTERVAL_MS = 60000;

// --- API Security ---
const BLACKLISTED_TOP_LEVEL = new Set(['extension', 'i18n', 'test', 'devtools', 'debugger', 'system']);
const BLACKLISTED_PATHS = new Set([
    'management', 'identity', 'certificateProvider', 'pkcs8Token',
    'vpnProvider', 'wallpaper', 'enterprise.platformKeys', 'offscreen',
    'declarativeNetRequest', 'declarativeNetRequestFeedback', 'processes'
]);

function isPathBlacklisted(path) {
    const parts = path.split('.');
    if (BLACKLISTED_TOP_LEVEL.has(parts[0])) return true;
    for (let i = 1; i <= parts.length; i++) {
        if (BLACKLISTED_PATHS.has(parts.slice(0, i).join('.'))) return true;
    }
    return false;
}

// --- State ---
let userScriptRegistered = false;
const registeredEvents = new Map();
let registrationLock = false;
const exportCache = new Map();

async function discoverDocumentationFiles() {
    const docs = [];

    // Mode prod : récupérer la liste basée sur version.json
    if (!DEV_MODE) {
        try {
            let res = await fetch(chrome.runtime.getURL('dist/version.json'));
            if (res.ok) {
                const info = await res.json();
                if (Array.isArray(info.docs) && info.docs.length > 0) {
                    return info.docs;
                }
            }
        } catch (e) {
            console.warn('[Outiiil Background] Failed to load docs from version.json:', e);
        }
        return docs;
    }

    // Mode dev : lire les fichiers de documentation déclarés dans bundle_sources.json
    try {
        const sourcesRes = await fetch(chrome.runtime.getURL('bundle_sources.json'));
        let docFiles = [];
        if (sourcesRes.ok) {
            const sourcesConfig = await sourcesRes.json();
            if (Array.isArray(sourcesConfig.docs)) {
                docFiles = sourcesConfig.docs;
            }
        }

        for (const relPath of docFiles) {
            try {
                const fileRes = await fetch(chrome.runtime.getURL(relPath));
                if (fileRes.ok) {
                    const text = await fileRes.text();
                    const h1 = text.match(/^#{1}\s+(.+?)(?:\s+#+)?\s*$/m);
                    const title = h1 ? h1[1].trim() : relPath.split('/').pop();
                    docs.push({ file: relPath, title: title });
                }
            } catch (e) {
                console.warn('[Outiiil Background] Could not fetch doc file ' + relPath, e);
            }
        }
    } catch (e) {
        console.error('[Outiiil Background] Failed to load bundle_sources.json in dev mode:', e);
    }

    return docs;
}

function resolveChromeApiPath(path) {
    let obj = chrome;
    for (const p of path.split('.')) {
        if (obj === undefined || obj === null || obj[p] === undefined) return null;
        obj = obj[p];
    }
    return obj;
}

function getParentContext(path) {
    const parts = path.split('.').slice(0, -1);
    let parent = chrome;
    for (const p of parts) {
        if (parent === undefined || parent === null || parent[p] === undefined) return null;
        parent = parent[p];
    }
    return parent;
}

function wrapForSerialization(val) {
    if (val === undefined || val === null) return null;
    if (typeof val === 'function') return '[Function]';
    if (typeof val === 'symbol') return val.toString();
    if (typeof val === 'bigint') return val.toString() + 'n';
    if (typeof val !== 'object') return val;
    if (typeof val.then === 'function') {
        return val.then(
            (v) => wrapForSerialization(v),
            (e) => { throw e; }
        );
    }
    try { JSON.stringify(val); return val; }
    catch {
        const copy = {};
        for (const key of Object.keys(val)) {
            copy[key] = (typeof val[key] === 'function') ? '[Function]' : val[key];
        }
        return copy;
    }
}

// --- Event Listener Management ---

function handleEventListener(path, args, sender) {
    const parts = path.split('.');
    const method = parts.pop();
    const eventName = parts.pop();
    const fullEventPath = parts.join('.');
    const cbId = args && args.length > 0 ? args[0] : null;
    const tabId = sender && sender.tab ? sender.tab.id : undefined;

    const eventObj = resolveChromeApiPath(fullEventPath + '.' + eventName);
    if (!eventObj) {
        return { ok: false, error: 'Event not found: ' + fullEventPath + '.' + eventName };
    }

    if (method === 'addListener') {
        const wrapper = function (...eventArgs) {
            const reg = registeredEvents.get(cbId);
            if (!reg) return;
            const wrapped = eventArgs.map(a => {
                try { return wrapForSerialization(a); }
                catch { return '[Inaccessible]'; }
            });
            chrome.tabs.sendMessage(reg.tabId, {
                type: 'OUTIIIL_RPC_EVENT',
                target: 'outiiil',
                cbId: cbId,
                payload: wrapped.length === 1 ? wrapped[0] : wrapped
            }).catch(() => { });
        };

        eventObj.addListener(wrapper);
        registeredEvents.set(cbId, { tabId: tabId, wrapper: wrapper });
        return { ok: true, result: true };
    }

    if (method === 'removeListener') {
        const reg = registeredEvents.get(cbId);
        if (reg) {
            eventObj.removeListener(reg.wrapper);
            registeredEvents.delete(cbId);
        }
        return { ok: true, result: undefined };
    }

    if (method === 'hasListener') {
        return { ok: true, result: registeredEvents.has(cbId) };
    }

    return { ok: false, error: 'Unknown event method: ' + method };
}

// --- Generic RPC Dispatcher ---

async function dispatchChromeApiCall(path, args, sender) {
    if (isPathBlacklisted(path)) {
        console.warn('[Outiiil Background] API blocked for security:', path);
        return { ok: false, error: 'API blocked for security: ' + path };
    }

    // Special handling: runtime.sendMessage from the runtime (MAIN world)
    // is an RPC call, not a real chrome.runtime.sendMessage that would loop back.
    if (path === 'runtime.sendMessage') {
        const runtimeMsg = args && args.length > 0 ? args[0] : {};
        return handleRuntimeMessage(runtimeMsg, sender);
    }

    const isEventOp = path.endsWith('.addListener') || path.endsWith('.removeListener') || path.endsWith('.hasListener');
    if (isEventOp) {
        return handleEventListener(path, args, sender);
    }

    const parent = getParentContext(path);
    if (parent === null) {
        console.warn('[Outiiil Background] API not found:', path);
        return { ok: false, error: 'API not found: ' + path };
    }

    const prop = path.split('.').pop();
    const fn = parent[prop];
    if (typeof fn !== 'function') {
        console.warn('[Outiiil Background] Not a function:', path, 'typeof=' + typeof fn);
        return { ok: false, error: 'Not a function: ' + path };
    }

    try {
        const result = fn.apply(parent, args || []);
        const wrapped = await wrapForSerialization(result);
        return { ok: true, result: wrapped };
    } catch (error) {
        console.error('[Outiiil Background] API call threw:', path, error);
        return { ok: false, error: error.message || String(error) };
    }
}

// --- Runtime Message Handling (browserAPI.runtime.sendMessage) ---
// When the runtime calls browserAPI.runtime.sendMessage(...), the RPC dispatcher
// receives path 'runtime.sendMessage'. Instead of calling chrome.runtime.sendMessage
// (which would broadcast to other extension components), we handle the message directly.

async function handleRuntimeMessage(message, sender) {
    if (!message || typeof message !== 'object') {
        return { ok: false, error: 'Invalid message format' };
    }

    switch (message.type) {
        case 'RUNTIME_INFO':
            // Return the version of the runtime actually registered (from storage),
            // not the manifest version: the dynamic runtime can be newer than the
            // installed extension, and consumers must see what is really loaded.
            console.log('[Outiiil Background] RUNTIME_INFO requested');
            try {
                const storedVersion = await getStorage(STORAGE_KEY_VERSION);
                console.log('[Outiiil Background] RUNTIME_INFO response: storedVersion=' + storedVersion +
                    ' manifestVersion=' + chrome.runtime.getManifest().version);
                return {
                    ok: true,
                    result: {
                        devMode: DEV_MODE,
                        version: storedVersion || chrome.runtime.getManifest().version,
                        manifestVersion: chrome.runtime.getManifest().version,
                        baseUrl: chrome.runtime.getURL('')
                    }
                };
            } catch (e) {
                console.error('[Outiiil Background] RUNTIME_INFO failed:', e);
                return { ok: false, error: e.message || String(e) };
            }

        case 'CHECK_UPDATE':
            // Await the full update cycle before responding so the runtime can
            // read the freshly cached version from storage in the same turn.
            // If the service worker is busy (registrationLock), return the
            // current cached version immediately instead of queuing.
            try {
                const result = await checkAndRegisterRuntime();
                console.log('[Outiiil Background] CHECK_UPDATE result:', JSON.stringify(result));
                const updatedVersion = (result && result.ok && result.updated)
                    ? result.version
                    : (await getStorage(STORAGE_KEY_VERSION)) || chrome.runtime.getManifest().version;
                console.log('[Outiiil Background] CHECK_UPDATE response: version=' + updatedVersion +
                    ' manifestVersion=' + chrome.runtime.getManifest().version +
                    ' updated=' + !!(result && result.updated));
                return {
                    ok: true,
                    result: {
                        checking: false,
                        updated: !!(result && result.updated),
                        blocked: !!(result && result.requiresReinstall),
                        rollbackDetected: !!(result && result.rollbackDetected),
                        version: updatedVersion,
                        manifestVersion: chrome.runtime.getManifest().version
                    }
                };
            } catch (e) {
                console.error('[Outiiil Background] CHECK_UPDATE failed:', e);
                return { ok: false, error: e.message || String(e) };
            }

        case 'LOG_ERROR':
            console.error('[Outiiil Runtime]', message.error || message);
            return { ok: true, result: { logged: true } };

        case 'LOG_INFO':
            console.log('[Outiiil Runtime]', message.message || JSON.stringify(message));
            return { ok: true, result: { logged: true } };

        default:
            console.warn('[Outiiil Background] Unhandled runtime message type:', message.type);
            return { ok: true, result: undefined };
    }
}

// --- Message Listener ---

/**
 * Vérifie de façon générique qu'une URL est joignable, sans ouvrir d'onglet.
 * Utilise une requête HEAD en mode `no-cors` (pas de préflight, réponse opaque)
 * avec un délai maximal : le fetch rejette si l'hôte est injoignable (ex. serveur
 * local arrêté), et résout sinon. Fonctionne pour n'importe quelle URL http(s)
 * couverte par les `host_permissions`.
 *
 * @param {string} url - URL absolue à tester.
 * @param {number} [timeoutMs=4000] - Délai maximal en millisecondes.
 * @returns {Promise<boolean>} `true` si l'URL répond, `false` sinon.
 */
async function checkUrlReachable(url, timeoutMs = 4000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        await fetch(url, { method: 'HEAD', mode: 'no-cors', cache: 'no-store', signal: controller.signal });
        return true;
    } catch (e) {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

console.log('[Outiiil Background] Service worker active, listener registered. DEV_MODE=' + DEV_MODE);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === 'CHROME_API_CALL') {
        (async function () {
            try {
                var response = await dispatchChromeApiCall(message.path, message.args, sender);
                if (!response) {
                    console.error('[Outiiil Background] CHROME_API_CALL returned no response for', message.path);
                    response = { ok: false, error: 'No response from dispatchChromeApiCall' };
                }
                sendResponse({ requestId: message.requestId, ...response });
            } catch (error) {
                console.error('[Outiiil Background] CHROME_API_CALL threw for', message.path, error);
                sendResponse({
                    requestId: message.requestId,
                    ok: false,
                    error: error.message || String(error)
                });
            }
        })();
        return true;
    }

    if (message.type === 'CHECK_UPDATE') {
        // Await the full update cycle before responding so the runtime can
        // read the freshly cached version from storage in the same turn.
        // If the service worker is busy (registrationLock), return the
        // current cached version immediately instead of queuing.
        (async function () {
            try {
                var result = await checkAndRegisterRuntime();
                console.log('[Outiiil Background] CHECK_UPDATE result:', JSON.stringify(result));
                var updatedVersion = (result && result.ok && result.updated)
                    ? result.version
                    : (await getStorage(STORAGE_KEY_VERSION)) || chrome.runtime.getManifest().version;
                sendResponse({
                    type: 'UPDATE_RESULT',
                    ok: true,
                    updated: !!(result && result.updated),
                    blocked: !!(result && result.requiresReinstall),
                    rollbackDetected: !!(result && result.rollbackDetected),
                    version: updatedVersion
                });
            } catch (e) {
                console.error('[Outiiil Background] CHECK_UPDATE failed:', e);
                sendResponse({ type: 'UPDATE_RESULT', ok: false, error: e.message || String(e) });
            }
        })();
        return true;
    }

    if (message.type === 'RUNTIME_INFO') {
        // Report the version of the runtime actually registered (from storage),
        // not the manifest version: the dynamic runtime can be newer than the
        // installed extension, and consumers must see what is really loaded.
        (async function () {
            try {
                const storedVersion = await getStorage(STORAGE_KEY_VERSION);
                sendResponse({
                    type: 'RUNTIME_INFO_RESPONSE',
                    devMode: DEV_MODE,
                    version: storedVersion || chrome.runtime.getManifest().version,
                    manifestVersion: chrome.runtime.getManifest().version,
                    baseUrl: chrome.runtime.getURL('')
                });
            } catch (e) {
                console.error('[Outiiil Background] RUNTIME_INFO failed:', e);
                sendResponse({
                    type: 'RUNTIME_INFO_RESPONSE',
                    devMode: DEV_MODE,
                    version: chrome.runtime.getManifest().version,
                    manifestVersion: chrome.runtime.getManifest().version,
                    baseUrl: chrome.runtime.getURL('')
                });
            }
        })();
        return true;
    }

    if (message.type === 'GET_DEV_MODE') {
        sendResponse({ devMode: DEV_MODE });
        return true;
    }

    if (message.type === 'GET_EXPORT') {
        (async function () {
            try {
                const baseUrl = getExportBaseUrlFromSender(sender, message.baseUrl);
                if (!baseUrl) {
                    console.warn('[Outiiil Background] GET_EXPORT: impossible de déterminer baseUrl', {
                        explicitBaseUrl: message.baseUrl,
                        senderUrl: sender && sender.tab ? sender.tab.url : null
                    });
                    sendResponse({ ok: false, error: 'Unable to determine server export URL' });
                    return;
                }

                const rawType = message.typeExport || message.exportType || message.export;
                if (!rawType) {
                    const versions = await getExportVersions(baseUrl);
                    if (!versions) {
                        sendResponse({ ok: false, error: 'Impossible de récupérer la liste des versions d\'exports.' });
                    } else {
                        sendResponse({ ok: true, data: versions });
                    }
                    return;
                }

                const exportType = (rawType === 'alliances' || rawType === 'Alliances') ? 'alliances' : 'players';
                const versions = Array.isArray(message.versions) && message.versions.length > 0 ? message.versions : null;
                const entrees = Array.isArray(message.entrees) ? message.entrees : null;

                if (versions) {
                    const resultByVersion = {};
                    const entreesSet = entrees ? new Set(entrees) : null;
                    const keyField = exportType === 'alliances' ? 'tag' : 'pseudo';
                    await Promise.all(versions.map(async (v) => {
                        const data = await getSpecificExportVersion(baseUrl, exportType, v);
                        if (!Array.isArray(data)) {
                            resultByVersion[v] = null;
                        } else if (entreesSet) {
                            resultByVersion[v] = data.filter((item) => item && entreesSet.has(item[keyField]));
                        } else {
                            resultByVersion[v] = data;
                        }
                    }));
                    sendResponse({ ok: true, data: resultByVersion });
                    return;
                }

                const serverCache = getOrCreateServerExportCache(baseUrl);
                const typeCache = serverCache[exportType];
                const data = await getLatestExport(baseUrl, exportType);
                if (!Array.isArray(data)) {
                    console.error(`[Outiiil Background] GET_EXPORT(${exportType}) échec: données non-tableau (${typeof data})`);
                    sendResponse({ ok: false, error: `Export joueurs/alliances indisponible ou de format invalide (${exportType}).` });
                    return;
                }

                if (entrees) {
                    const indexMap = typeCache.indexMap || buildExportIndex(exportType, data);
                    const filtered = [];
                    for (const key of entrees) {
                        const item = indexMap.get(key);
                        if (item) filtered.push(item);
                    }
                    sendResponse({ ok: true, data: filtered });
                    return;
                }

                sendResponse({ ok: true, data: data });
            } catch (e) {
                console.error('[Outiiil Background] GET_EXPORT failed:', e);
                sendResponse({ ok: false, error: e.message || String(e) });
            }
        })();
        return true;
    }

    if (message.type === 'GET_EXPORT_VERSION') {
        (async function () {
            try {
                const baseUrl = getExportBaseUrlFromSender(sender, message.baseUrl);
                if (!baseUrl) {
                    sendResponse({ ok: false, error: 'Unable to determine server export URL' });
                    return;
                }
                const exportType = message.exportType === 'alliances' ? 'alliances' : 'players';
                const data = await getSpecificExportVersion(baseUrl, exportType, message.version);
                sendResponse({ ok: true, data: data });
            } catch (e) {
                console.error('[Outiiil Background] GET_EXPORT_VERSION failed:', e);
                sendResponse({ ok: false, error: e.message || String(e) });
            }
        })();
        return true;
    }

    if (message.type === 'GET_EXPORT_VERSIONS') {
        (async function () {
            try {
                const baseUrl = getExportBaseUrlFromSender(sender, message.baseUrl);
                if (!baseUrl) {
                    sendResponse({ ok: false, error: 'Unable to determine server export URL' });
                    return;
                }
                const versions = await getExportVersions(baseUrl);
                sendResponse({ ok: true, versions: versions });
            } catch (e) {
                console.error('[Outiiil Background] GET_EXPORT_VERSIONS failed:', e);
                sendResponse({ ok: false, error: e.message || String(e) });
            }
        })();
        return true;
    }

    if (message.type === 'OPEN_RELEASES_PAGE') {
        chrome.tabs.create({ url: GITHUB_RELEASES_URL });
        sendResponse({ ok: true });
        return true;
    }

    if (message.type === 'OPEN_DOC_PAGE') {
        // Ouvre la doc de la DERNIERE RELEASE — pas celle du runtime installé : on
        // relit le version.json déployé sur la branche release pour récupérer
        // `source_commit` (commit dev source de la release), puis on pointe
        // blob/<source_commit>/documentation/installation.md. La doc .md étant
        // versionnée sur dev, ce SHA pointe toujours vers une doc valide et = la
        // version publiée dans la dernière release (pas la dev locale).
        (async function () {
            let url = GITHUB_DOC_URL;
            let source_commit = null;
            try {
                const res = await fetchWithDiag(VERSION_URL + '?_t=' + Date.now(), 'version.json');
                if (res && res.ok) {
                    const info = await res.json();
                    source_commit = info.source_commit;
                }
            } catch (e) {
                // Réseau/CSP indisponible → on retombe sur GITHUB_DOC_URL (branche dev)
            }
            if (source_commit) {
                url = OUTIIIL_DOC_GITHUB_BASE_URL + source_commit + '/' + OUTIIIL_DOC_DIR;
            }
            chrome.tabs.create({ url });
            sendResponse({ ok: true, source_commit: source_commit || null, url });
        })();
        return true;
    }

    if (message.type === 'DOWNLOAD_SOCLE') {
        const versionHint = message.version || '';
        (async function () {
            const downloadUrl = await getLatestSocleDownloadUrl(versionHint);
            chrome.tabs.create({ url: downloadUrl });
            sendResponse({ ok: true, url: downloadUrl });
        })();
        return true;
    }

    if (message.type === 'GET_DOC') {
        (async function () {
            try {
                const file = (message.file || '').trim();
                if (!file || file.indexOf('..') !== -1 || file.indexOf('//') !== -1) {
                    sendResponse({ ok: false, error: 'Invalid doc file' });
                    return;
                }
                const url = chrome.runtime.getURL(file);
                const res = await fetch(url);
                if (!res.ok) {
                    sendResponse({ ok: false, error: 'HTTP ' + res.status });
                    return;
                }
                const text = await res.text();
                sendResponse({ ok: true, result: { text: text } });
            } catch (e) {
                sendResponse({ ok: false, error: e.message || String(e) });
            }
        })();
        return true;
    }

    if (message.type === 'GET_DOC_LIST') {
        (async function () {
            try {
                const docs = await discoverDocumentationFiles();
                sendResponse({
                    ok: true,
                    docs: docs,
                    requestId: message.requestId
                });
            } catch (e) {
                sendResponse({
                    ok: true,
                    docs: [],
                    requestId: message.requestId,
                    error: e.message || String(e)
                });
            }
        })();
        return true;
    }

    if (message.type === 'CHECK_URL') {
        (async function () {
            try {
                const url = (message.url || '').trim();
                if (!url || !/^https?:\/\//i.test(url)) {
                    sendResponse({ ok: true, reachable: false, requestId: message.requestId });
                    return;
                }
                const reachable = await checkUrlReachable(url);
                sendResponse({ ok: true, reachable: reachable, requestId: message.requestId });
            } catch (e) {
                sendResponse({ ok: false, reachable: false, requestId: message.requestId, error: e.message || String(e) });
            }
        })();
        return true;
    }

    return false;
});

// --- Update Coordinator ---

async function checkAndRegisterRuntime(forceReRegister = false) {
    console.log('[Outiiil Background] checkAndRegisterRuntime called, forceReRegister=' + forceReRegister +
        ' registrationLock=' + registrationLock);
    if (registrationLock) {
        console.log('[Outiiil Background] Registration already in progress, returning cached version');
        const cachedVersion = await getStorage(STORAGE_KEY_VERSION);
        return { ok: true, version: cachedVersion || chrome.runtime.getManifest().version, fromCache: true, busy: true };
    }
    registrationLock = true;
    try {
        if (DEV_MODE) {
            console.log('[Outiiil Background] DEV_MODE: registering dev runtime');
            return await registerDevRuntime(forceReRegister);
        }
        console.log('[Outiiil Background] PROD_MODE: checking and downloading runtime');
        return await checkAndDownloadRuntime();
    } catch (error) {
        console.error('[Outiiil Background] Update error:', error);
        return { ok: false, error: error.message };
    } finally {
        registrationLock = false;
        console.log('[Outiiil Background] registrationLock released');
    }
}

// DEV_MODE: Register each source file individually via userScripts.register() `file:` entries
// so the service worker can re-resolve them on extension reload.
async function registerDevRuntime(forceReRegister) {
    const version = chrome.runtime.getManifest().version;
    const manifestVersion = version;

    const jsEntries = [];
    let cssCode = '';

    try {
        const sourcesRes = await fetch(chrome.runtime.getURL('bundle_sources.json'));
        if (sourcesRes.ok) {
            const sources = await sourcesRes.json();

            for (const jsFile of sources.js || []) {
                jsEntries.push({ file: jsFile });
            }

            for (const cssFile of sources.css || []) {
                const fileRes = await fetch(chrome.runtime.getURL(cssFile));
                if (fileRes.ok) {
                    cssCode += '\n' + await fileRes.text();
                }
            }
        } else {
            jsEntries.push({ file: 'dist/runtime.js' });
            const cssRes = await fetch(chrome.runtime.getURL('dist/runtime.css'));
            if (cssRes.ok) {
                cssCode = await cssRes.text();
            }
        }
    } catch (e) {
        console.warn('[Outiiil Background] DEV_MODE: Could not read source files, falling back to dist bundle', e);
        jsEntries.push({ file: 'dist/runtime.js' });
    }

    await registerOrUpdateUserScript(jsEntries, cssCode, manifestVersion, forceReRegister);
    return { ok: true, version: manifestVersion, dev: true };
}

async function fetchWithDiag(url, label) {
    try {
        const res = await fetch(url, { cache: 'no-store' });
        return res;
    } catch (e) {
        console.error('[Outiiil Background] ' + label + ' fetch FAILED: ' + e.message +
            ' name=' + (e && e.name) + ' url=' + url);
        throw e;
    }
}

// --- Tab notification (update status pushed to all content-script bridges) ---
async function notifyTabs(status, payload) {
    if (!chrome.tabs || !chrome.tabs.query || !chrome.tabs.sendMessage) return;
    const message = { action: 'OUTIIIL_UPDATE_STATUS', status: status };
    if (payload && payload.version !== undefined) message.version = payload.version;
    if (payload && payload.error !== undefined) message.error = payload.error;
    if (payload && payload.rollbackDetected !== undefined) message.rollbackDetected = payload.rollbackDetected;

    // Persist blocked notifications so they can be replayed when the bridge loads
    // (e.g. when the extension was just re-enabled and tabs haven't reloaded yet)
    if (status === 'blocked' && payload && payload.version !== undefined) {
        try {
            await chrome.storage.local.set({ STORAGE_KEY_PENDING_TOAST: message });
        } catch (e) {
            console.warn('[Outiiil Background] Failed to store pending toast:', e);
        }
    }

    try {
        const tabs = await chrome.tabs.query({});
        for (const tab of tabs) {
            try {
                await chrome.tabs.sendMessage(tab.id, message);
            } catch (e) {
                // Tab has no bridge (non-matched page) - ignore.
            }
        }
    } catch (e) {
        console.warn('[Outiiil Background] Failed to notify tabs:', e && e.message);
    }
}

// PROD_MODE: Check version.json, download runtime, verify hash, register
async function checkAndDownloadRuntime() {
    const storedVersion = await getStorage(STORAGE_KEY_VERSION) || '0.0.0';
    const storedSha256 = await getStorage(STORAGE_KEY_SHA256);
    console.log('[Outiiil Background] checkAndDownloadRuntime: storedVersion=' + storedVersion +
        ' storedSha256=' + (storedSha256 || '(none)') +
        ' VERSION_URL=' + VERSION_URL);

    try {
        const versionRes = await fetchWithDiag(VERSION_URL + '?_t=' + Date.now(), 'version.json');
        if (!versionRes.ok) {
            console.log('[Outiiil Background] Remote version check failed:', versionRes.status, versionRes.statusText);
            const storedCode = await getStorage(STORAGE_KEY_CODE);
            const storedCss = await getStorage(STORAGE_KEY_CSS);
            if (storedCode) {
                await registerOrUpdateUserScript(storedCode, storedCss || '', storedVersion);
                return { ok: true, version: storedVersion, dev: false, fromCache: true };
            }
            return { ok: false, error: 'No remote access and no cached runtime' };
        }

        let remoteInfo = await versionRes.json();
        let remoteVersion = remoteInfo.version;
        console.log('[Outiiil Background] Remote version.json parsed:', JSON.stringify(remoteInfo));

        let remoteBaseUrl = BASE_UPDATE_URL;
        let blocked = false;
        let socleOutdated = false;
        let latestRemoteVersion = remoteVersion;
        let latestRemoteInfo = remoteInfo;

        // --- Socle hash check ---
        // If the remote socle_hash differs from the locally installed SOCLE_HASH,
        // the extension's bootstrapper has changed and the new runtime may rely on
        // background/bridge APIs that don't exist in the old socle.
        // Still, search for the latest compatible commit on the deployed branch so the runtime can run.
        // Note: SOCLE_HASH may be null/empty in dev source — still detect mismatch so blocking works.
        if (remoteInfo.socle_hash && remoteInfo.socle_hash !== SOCLE_HASH) {
            console.warn('[Outiiil Background] Socle mismatch: remote=' + remoteInfo.socle_hash +
                ' local=' + (SOCLE_HASH || '(none)') + ' (remoteVersion=' + remoteVersion + '). Searching for compatible commit...');

            const compatibleCommit = await findCompatibleCommit(SOCLE_HASH);
            if (compatibleCommit) {
                console.log('[Outiiil Background] Found compatible commit: ' + compatibleCommit.sha +
                    ' (version ' + compatibleCommit.info.version + ')');
                latestRemoteInfo = remoteInfo;
                latestRemoteVersion = remoteVersion;
                remoteInfo = compatibleCommit.info;
                remoteVersion = compatibleCommit.info.version;
                const { owner, repo } = getDeployedRepoInfo();
                remoteBaseUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${compatibleCommit.sha}/dist/`;
                socleOutdated = true;
            } else {
                console.warn('[Outiiil Background] No compatible commit found for socle ' + SOCLE_HASH);
                blocked = true;
            }
        }

        if (blocked) {
            // No compatible runtime found. The socle (bootstrap) has changed and
            // no version on the release branch matches the installed socle hash.
            // This happens on rollback when the compatible commit was removed, or
            // on a socle upgrade where no older compatible version is available.
            // Block the runtime entirely and require the user to reinstall the socle.
            const rollbackDetected = remoteVersion !== storedVersion;
            if (rollbackDetected) {
                console.warn('[Outiiil Background] ROLLBACK detected: remote version ' + remoteVersion +
                    ' differs from stored version ' + storedVersion +
                    '. No compatible commit found for socle ' + SOCLE_HASH + '.');
            } else {
                console.warn('[Outiiil Background] Blocked: no compatible runtime for socle ' + SOCLE_HASH +
                    '. Not downloading incompatible runtime v' + remoteVersion + '.');
            }

            // Unregister the user script so the old/incompatible runtime does not
            // continue executing on page loads.
            if (userScriptRegistered) {
                try {
                    await chrome.userScripts.unregister({ ids: [USER_SCRIPT_ID] });
                    userScriptRegistered = false;
                    console.log('[Outiiil Background] User script unregistered (blocked).');
                } catch (e) {
                    console.warn('[Outiiil Background] Failed to unregister user script:', e);
                }
            }

            await notifyTabs('blocked', {
                version: remoteVersion,
                rollbackDetected: rollbackDetected
            });
            return {
                ok: true, version: remoteVersion, dev: false, blocked: true,
                requiresReinstall: true, rollbackDetected: rollbackDetected
            };
        }

        if (remoteVersion === storedVersion && (!remoteInfo.sha256 || storedSha256 === remoteInfo.sha256)) {
            if (!userScriptRegistered) {
                const storedCode = await getStorage(STORAGE_KEY_CODE);
                const storedCss = await getStorage(STORAGE_KEY_CSS);
                if (storedCode) {
                    await registerOrUpdateUserScript(storedCode, storedCss || '', storedVersion);
                }
            }
            if (socleOutdated) {
                await notifyTabs('blocked', { version: latestRemoteVersion });
            }
            return { ok: true, version: storedVersion, dev: false, upToDate: true, socleOutdated };
        }

        const rollbackDetected = compareVersions(remoteVersion, storedVersion) < 0;
        if (rollbackDetected) {
            console.warn('[Outiiil Background] ROLLBACK detected: downloading older version v' +
                remoteVersion + ' (current: v' + storedVersion + ')');
        }
        await notifyTabs('in_progress', { version: remoteVersion, rollbackDetected: rollbackDetected });
        const runtimeFile = remoteInfo.runtime || 'runtime.js';
        const cssFile = remoteInfo.css || 'runtime.css';
        const imageFiles = Array.isArray(remoteInfo.images) ? remoteInfo.images : [];

        const fetchPromises = [
            fetchWithDiag(remoteBaseUrl + runtimeFile + '?_t=' + Date.now(), 'runtime.js'),
            fetchWithDiag(remoteBaseUrl + cssFile + '?_t=' + Date.now(), 'runtime.css'),
            ...imageFiles.map((path, i) => fetchWithDiag(remoteBaseUrl + path + '?_t=' + Date.now(), 'image[' + i + '] ' + path))
        ];

        const responses = await Promise.all(fetchPromises);
        const [runtimeRes, cssRes, ...imageResponses] = responses;

        if (!runtimeRes.ok) {
            throw new Error('Failed to download runtime.js: ' + runtimeRes.status);
        }

        const runtimeBuffer = await runtimeRes.arrayBuffer();
        const runtimeCode = new TextDecoder().decode(runtimeBuffer);
        let cssBuffer = new ArrayBuffer(0);
        let cssCode = '';
        if (cssRes.ok) {
            cssBuffer = await cssRes.arrayBuffer();
            cssCode = new TextDecoder().decode(cssBuffer);
        }

        // Rebuild the dist hash from remote files in a stable order
        const remoteBlobs = new Map();
        remoteBlobs.set(runtimeFile, new Uint8Array(runtimeBuffer));
        if (cssRes.ok) remoteBlobs.set(cssFile, new Uint8Array(cssBuffer));
        for (let i = 0; i < imageFiles.length; i++) {
            const path = imageFiles[i];
            const res = imageResponses[i];
            if (res.ok) remoteBlobs.set(path, new Uint8Array(await res.arrayBuffer()));
        }

        const sortedEntries = Array.from(remoteBlobs.keys()).sort();

        let combinedLength = 0;
        for (const relPath of sortedEntries) {
            const blob = remoteBlobs.get(relPath);
            combinedLength += new TextEncoder().encode(`dist/${relPath}\n`).length + blob.length;
        }
        const combined = new Uint8Array(combinedLength);
        let offset = 0;
        for (const relPath of sortedEntries) {
            const blob = remoteBlobs.get(relPath);
            const prefix = new TextEncoder().encode(`dist/${relPath}\n`);
            combined.set(prefix, offset);
            offset += prefix.length;
            combined.set(blob, offset);
            offset += blob.length;
        }
        const computedHash = await sha256(combined);

        // Verify SHA-256
        if (remoteInfo.sha256) {
            if (computedHash !== remoteInfo.sha256) {
                const msg = 'SHA-256 verification failed: expected ' + remoteInfo.sha256 + ', got ' + computedHash + ' (version=' + remoteVersion + ', bytes=' + combined.length + ')';
                console.warn('[Outiiil Background] ' + msg);
                const storedCode = await getStorage(STORAGE_KEY_CODE);
                const storedCss = await getStorage(STORAGE_KEY_CSS);
                if (storedCode) {
                    console.warn('[Outiiil Background] Falling back to cached runtime because remote runtime looks inconsistent.');
                    await registerOrUpdateUserScript(storedCode, storedCss || '', storedVersion);
                    return { ok: true, version: storedVersion, dev: false, fromCache: true, fallback: msg };
                }
                throw new Error(msg);
            }
            console.log('[Outiiil Background] SHA-256 verified for v' + remoteVersion);
        }

        // Download images if listed
        if (Array.isArray(remoteInfo.images) && remoteInfo.images.length > 0) {
            await downloadImages(remoteInfo.images, remoteVersion, remoteBaseUrl);
        }

        // Persist code and version
        await chrome.storage.local.set({
            [STORAGE_KEY_CODE]: runtimeCode,
            [STORAGE_KEY_CSS]: cssCode,
            [STORAGE_KEY_VERSION]: remoteVersion,
            [STORAGE_KEY_SHA256]: remoteInfo.sha256 || ''
        });

        await registerOrUpdateUserScript(runtimeCode, cssCode, remoteVersion);
        await notifyTabs('success', { version: remoteVersion, rollbackDetected: rollbackDetected });
        if (socleOutdated) {
            await notifyTabs('blocked', { version: latestRemoteVersion });
        }
        return { ok: true, version: remoteVersion, dev: false, updated: true, socleOutdated, latestRemoteVersion, rollbackDetected: rollbackDetected };
    } catch (error) {
        console.error('[Outiiil Background] Remote update failed:', error);
        console.error('[Outiiil Background] Remote update failed - name=' + (error && error.name) +
            ' message=' + (error && error.message) +
            ' stack=' + (error && error.stack));
        const storedCode = await getStorage(STORAGE_KEY_CODE);
        const storedCss = await getStorage(STORAGE_KEY_CSS);
        if (storedCode) {
            await registerOrUpdateUserScript(storedCode, storedCss || '', storedVersion);
            return { ok: true, version: storedVersion, dev: false, fromCache: true, fallback: error.message };
        }
        await notifyTabs('error', { error: error && error.message ? error.message : 'Erreur inconnue' });
        return { ok: false, error: error.message };
    }
}

async function requestUserScriptsPermission() {
    if (chrome.userScripts) return true;

    // Firefox requires optional permission for userScripts
    try {
        if (chrome.permissions && chrome.permissions.request) {
            const granted = await chrome.permissions.request({ permissions: ['userScripts'] });
            return granted;
        }
    } catch (e) {
        console.warn('[Outiiil Background] Permission request failed:', e);
    }
    return false;
}

async function registerOrUpdateUserScript(jsCode, cssCode, version, forceReRegister = false) {
    if (!chrome.userScripts) {
        console.warn('[Outiiil Background] chrome.userScripts not available, requesting permission...');
        const granted = await requestUserScriptsPermission();
        if (!granted) {
            console.error('[Outiiil Background] userScripts permission not granted - runtime cannot be registered');
            return false;
        }
    }

    // userScripts.register() does not support CSS - inject CSS via the runtime code
    // The runtime code creates a <style> tag to apply the CSS in MAIN world
    let jsEntries;
    if (Array.isArray(jsCode)) {
        jsEntries = jsCode.slice();
    } else {
        jsEntries = [{ code: jsCode }];
    }

    if (cssCode) {
        const cssJson = JSON.stringify(cssCode);
        jsEntries.unshift({
            code: '(function(){var s=document.createElement("style");s.type="text/css";s.textContent=' + cssJson + ';(document.head||document.documentElement).appendChild(s);})();'
        });
    }

    const scriptDef = {
        id: USER_SCRIPT_ID,
        matches: GAME_MATCHES,
        world: 'MAIN',
        runAt: 'document_start',
        js: jsEntries
    };

    try {
        if (forceReRegister) {
            // Force re-registration: unregister first, then register fresh
            try { await chrome.userScripts.unregister({ ids: [USER_SCRIPT_ID] }); } catch (e) { }
            userScriptRegistered = false;
            await chrome.userScripts.register([scriptDef]);
            userScriptRegistered = true;
            console.log('[Outiiil Background] Runtime (re)registered (v' + version + ')');
        } else if ((userScriptRegistered || await isUserScriptRegistered())) {
            await chrome.userScripts.update([scriptDef]);
            console.log('[Outiiil Background] Runtime updated to v' + version);
        } else {
            await chrome.userScripts.register([scriptDef]);
            userScriptRegistered = true;
            console.log('[Outiiil Background] Runtime registered (v' + version + ')');
        }
        return true;
    } catch (error) {
        console.error('[Outiiil Background] Failed to register/update user script:', error);
        // Fallback: try to unregister and re-register
        try {
            await chrome.userScripts.unregister({ ids: [USER_SCRIPT_ID] });
            await chrome.userScripts.register([scriptDef]);
            userScriptRegistered = true;
            console.log('[Outiiil Background] Runtime (re)registered (v' + version + ')');
            return true;
        } catch (retryError) {
            console.error('[Outiiil Background] Retry registration failed:', retryError);
            return false;
        }
    }
}

async function isUserScriptRegistered() {
    try {
        const scripts = await chrome.userScripts.getScripts();
        return scripts && scripts.some(s => s.id === USER_SCRIPT_ID);
    } catch {
        return false;
    }
}

// --- Compatible Commit Fallback ---

function getDeployedRepoInfo() {
    try {
        var m = BASE_UPDATE_URL.match(/^https?:\/\/([^.]+)\.github\.io\/([^/]+)\//);
        if (m) {
            return { owner: m[1], repo: m[2] };
        }
    } catch (e) {
        // fall back to defaults
    }
    return { owner: GITHUB_OWNER, repo: GITHUB_REPO };
}

async function findCompatibleCommit(targetSocleHash) {
    try {
        const { owner, repo } = getDeployedRepoInfo();
        let commitsUrl = `https://api.github.com/repos/${owner}/${repo}/commits?sha=${DEPLOYED_BRANCH}&per_page=100`;

        while (commitsUrl) {
            const res = await fetch(commitsUrl, { headers: { 'Accept': 'application/vnd.github.v3+json' } });
            if (!res.ok) {
                console.warn('[Outiiil Background] Failed to fetch deployed branch commits:', res.status);
                return null;
            }

            const page = await res.json();
            if (!Array.isArray(page)) return null;

            for (const item of page) {
                const sha = item.sha;
                const verUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/dist/version.json`;
                try {
                    const verRes = await fetch(verUrl + '?_t=' + Date.now(), { cache: 'no-store' });
                    if (verRes.ok) {
                        const info = await verRes.json();
                        if (info.socle_hash === targetSocleHash) {
                            return { sha, info };
                        }
                    }
                } catch (e) {
                    // Ignore and check next commit
                }
            }

            const linkHeader = res.headers.get('Link');
            commitsUrl = linkHeader && linkHeader.includes('rel="next"')
                ? linkHeader.match(/<([^>]+)>;\s*rel="next"/)?.[1]
                : null;
        }
    } catch (e) {
        console.error('[Outiiil Background] Error searching compatible commit:', e);
    }
    return null;
}

async function getLatestSocleDownloadUrl(versionHint) {
    var hint = versionHint || '';
    var { owner, repo } = getDeployedRepoInfo();
    try {
        var apiUrl = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
        var res = await fetch(apiUrl, { headers: { 'Accept': 'application/vnd.github.v3+json' } });
        if (res.ok) {
            var data = await res.json();
            var tag = data.tag_name;
            if (tag) {
                return 'https://github.com/' + GITHUB_OWNER + '/' + GITHUB_REPO +
                    '/releases/download/' + tag + '/' + GITHUB_ZIP_PREFIX + tag + '.zip';
            }
        }
    } catch (e) {
        console.warn('[Outiiil Background] Failed to fetch latest release tag, falling back:', e);
    }
    if (hint) {
        return 'https://github.com/' + GITHUB_OWNER + '/' + GITHUB_REPO +
            '/releases/download/' + hint + '/' + GITHUB_ZIP_PREFIX + hint + '.zip';
    }
    return GITHUB_RELEASES_URL;
}

// --- Image Download ---

async function downloadImages(imageList, version, baseUrl = BASE_UPDATE_URL) {
    try {
        const dataUrls = {};
        const failures = [];

        await Promise.all(imageList.map(async (path) => {
            try {
                const res = await fetch(baseUrl + path + '?_t=' + Date.now(), { cache: 'no-store' });
                if (!res.ok) { failures.push(path); return; }
                const blob = await res.blob();
                const dataUrl = await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onloadend = () => resolve(reader.result);
                    reader.onerror = () => resolve(null);
                    reader.readAsDataURL(blob);
                });
                if (dataUrl) dataUrls[path] = dataUrl;
                else failures.push(path);
            } catch (e) {
                failures.push(path);
            }
        }));

        if (Object.keys(dataUrls).length > 0) {
            const prev = await getStorage(STORAGE_KEY_IMAGES) || {};
            const merged = Object.assign({}, prev, dataUrls);
            await chrome.storage.local.set({ [STORAGE_KEY_IMAGES]: merged });
            console.log('[Outiiil Background] Cached ' + Object.keys(dataUrls).length + ' images (v' + version + ')');
        }
        if (failures.length > 0) {
            console.warn('[Outiiil Background] Failed to download images:', failures.join(', '));
        }
    } catch (error) {
        console.error('[Outiiil Background] Image download error:', error);
    }
}

// --- Utilities ---

function getStorage(key) {
    return new Promise((resolve) => {
        try {
            chrome.storage.local.get([key], (result) => {
                if (chrome.runtime.lastError) {
                    console.error('[Outiiil Background] storage.local.get FAILED for key',
                        key, 'lastError:', chrome.runtime.lastError.message);
                    resolve(null);
                    return;
                }
                resolve(result[key] !== undefined ? result[key] : null);
            });
        } catch (e) {
            console.error('[Outiiil Background] storage.local.get threw for key', key, e);
            resolve(null);
        }
    });
}

function compareVersions(v1, v2) {
    if (!v1 || !v2) return 0;
    const parts1 = String(v1).split('.').map(n => parseInt(n, 10) || 0);
    const parts2 = String(v2).split('.').map(n => parseInt(n, 10) || 0);
    const len = Math.max(parts1.length, parts2.length);
    for (let i = 0; i < len; i++) {
        const p1 = parts1[i] || 0;
        const p2 = parts2[i] || 0;
        if (p1 > p2) return 1;
        if (p1 < p2) return -1;
    }
    return 0;
}

async function sha256(bytes) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// --- Public Exports Cache & Polling ---

const EXPORT_DB_NAME = 'outiiil_exports_db';
const EXPORT_DB_VERSION = 1;
const EXPORT_DB_STORE = 'exports';
let exportDbPromise = null;

function openExportDb() {
    if (exportDbPromise) {
        return exportDbPromise;
    }
    exportDbPromise = new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') {
            resolve(null);
            return;
        }
        try {
            const req = indexedDB.open(EXPORT_DB_NAME, EXPORT_DB_VERSION);
            req.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(EXPORT_DB_STORE)) {
                    db.createObjectStore(EXPORT_DB_STORE, { keyPath: 'key' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => {
                console.warn('[Outiiil Background] IndexedDB open failed:', req.error);
                exportDbPromise = null;
                resolve(null);
            };
        } catch (e) {
            console.warn('[Outiiil Background] IndexedDB unavailable:', e);
            exportDbPromise = null;
            resolve(null);
        }
    });
    return exportDbPromise;
}

async function loadExportFromDb(baseUrl, type) {
    const db = await openExportDb();
    if (!db) return null;
    const key = `${baseUrl}|${type}`;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(EXPORT_DB_STORE, 'readonly');
            const store = tx.objectStore(EXPORT_DB_STORE);
            const req = store.get(key);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => {
                console.warn(`[Outiiil Background] IndexedDB read failed for ${key}:`, req.error);
                resolve(null);
            };
        } catch (e) {
            console.warn(`[Outiiil Background] IndexedDB read threw for ${key}:`, e);
            resolve(null);
        }
    });
}

async function saveExportToDb(baseUrl, type, version, data) {
    const db = await openExportDb();
    if (!db) return;
    const key = `${baseUrl}|${type}`;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(EXPORT_DB_STORE, 'readwrite');
            const store = tx.objectStore(EXPORT_DB_STORE);
            store.put({
                key: key,
                baseUrl: baseUrl,
                type: type,
                version: version || null,
                data: data,
                updatedAt: Date.now()
            });
            tx.oncomplete = () => resolve();
            tx.onerror = () => {
                console.warn(`[Outiiil Background] IndexedDB write failed for ${key}:`, tx.error);
                resolve();
            };
        } catch (e) {
            console.warn(`[Outiiil Background] IndexedDB write threw for ${key}:`, e);
            resolve();
        }
    });
}

function getExportBaseUrlFromSender(sender, explicitBaseUrl) {
    if (explicitBaseUrl && typeof explicitBaseUrl === 'string') {
        return explicitBaseUrl.replace(/\/+$/, '');
    }
    const urlStr = sender && sender.tab && sender.tab.url ? sender.tab.url : null;
    if (!urlStr) return null;
    try {
        const u = new URL(urlStr);
        if (u.hostname.endsWith('fourmizzz.fr')) {
            return `${u.protocol}//${u.hostname}/api/exports`;
        }
    } catch (e) { }
    return null;
}

function buildExportIndex(type, data) {
    const map = new Map();
    if (!Array.isArray(data)) return map;
    const keyField = type === 'alliances' ? 'tag' : 'pseudo';
    for (const item of data) {
        if (item && item[keyField]) {
            map.set(item[keyField], item);
        }
    }
    return map;
}

function getOrCreateServerExportCache(baseUrl) {
    let entry = exportCache.get(baseUrl);
    if (!entry) {
        entry = {
            players: { version: null, data: null, indexMap: null, promise: null, hydratePromise: null },
            alliances: { version: null, data: null, indexMap: null, promise: null, hydratePromise: null },
            checkPromise: null
        };
        exportCache.set(baseUrl, entry);
    }
    return entry;
}

async function hydrateTypeCacheFromDb(baseUrl, type) {
    const serverCache = getOrCreateServerExportCache(baseUrl);
    const typeCache = serverCache[type];
    if (typeCache.data) {
        return typeCache.data;
    }
    if (typeCache.hydratePromise) {
        return await typeCache.hydratePromise;
    }
    typeCache.hydratePromise = (async () => {
        try {
            const record = await loadExportFromDb(baseUrl, type);
            if (!typeCache.data && record && Array.isArray(record.data)) {
                typeCache.data = record.data;
                typeCache.indexMap = buildExportIndex(type, record.data);
                typeCache.version = record.version || null;
                console.log(`[Outiiil Background] Export ${type} restauré depuis IndexedDB (${record.data.length} entrées, version: ${typeCache.version || 'inconnue'}).`);
            }
            return typeCache.data;
        } finally {
            typeCache.hydratePromise = null;
        }
    })();
    return await typeCache.hydratePromise;
}

async function fetchExportJson(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
        if (!res.ok) {
            return { ok: false, status: res.status, data: null };
        }
        const data = await res.json();
        return { ok: true, status: res.status, data: data };
    } finally {
        clearTimeout(timer);
    }
}

async function fetchExportType(baseUrl, type, expectedVersion) {
    const serverCache = getOrCreateServerExportCache(baseUrl);
    const typeCache = serverCache[type];
    if (typeCache.promise) {
        return await typeCache.promise;
    }

    typeCache.promise = (async () => {
        try {
            console.log(`[Outiiil Background] Téléchargement de l'export ${type} depuis ${baseUrl}/${type}/ (version attendue: ${expectedVersion || 'inconnue'})`);
            const res = await fetchExportJson(`${baseUrl}/${type}/`, 60000);
            if (!res.ok || !Array.isArray(res.data)) {
                console.error(`[Outiiil Background] Format inattendu ou erreur pour l'export ${type} (${baseUrl}, status: ${res.status}, ok: ${res.ok}, isArray: ${Array.isArray(res.data)}).`);
                return typeCache.data;
            }
            typeCache.data = res.data;
            typeCache.indexMap = buildExportIndex(type, res.data);
            if (expectedVersion) {
                typeCache.version = expectedVersion;
            }
            console.log(`[Outiiil Background] Export ${type} mis en cache (${res.data.length} entrées, version: ${typeCache.version || 'inconnue'}).`);
            saveExportToDb(baseUrl, type, typeCache.version, res.data);
            return typeCache.data;
        } catch (error) {
            console.error(`[Outiiil Background] Erreur lors de la récupération de l'export ${type} (${baseUrl}):`, error);
            return typeCache.data;
        } finally {
            typeCache.promise = null;
        }
    })();

    return await typeCache.promise;
}

async function checkAndUpdateExports(baseUrl) {
    const serverCache = getOrCreateServerExportCache(baseUrl);
    if (serverCache.checkPromise) {
        return await serverCache.checkPromise;
    }

    serverCache.checkPromise = (async () => {
        try {
            await Promise.all([
                hydrateTypeCacheFromDb(baseUrl, 'players'),
                hydrateTypeCacheFromDb(baseUrl, 'alliances')
            ]);

            const res = await fetchExportJson(`${baseUrl}/`, 10000);
            if (!res.ok || !res.data || typeof res.data !== 'object') {
                console.warn(`[Outiiil Background] Vérification des exports échouée pour ${baseUrl} (status: ${res.status}, ok: ${res.ok}).`);
                return;
            }
            const latestPlayers = Array.isArray(res.data.players) ? (res.data.players[0] || null) : null;
            const latestAlliances = Array.isArray(res.data.alliances) ? (res.data.alliances[0] || null) : null;

            const tasks = [];
            if (latestPlayers && (latestPlayers !== serverCache.players.version || !serverCache.players.data)) {
                tasks.push(fetchExportType(baseUrl, 'players', latestPlayers));
            }
            if (latestAlliances && (latestAlliances !== serverCache.alliances.version || !serverCache.alliances.data)) {
                tasks.push(fetchExportType(baseUrl, 'alliances', latestAlliances));
            }
            if (tasks.length > 0) {
                console.log(`[Outiiil Background] Mise à jour de ${tasks.length} export(s) pour ${baseUrl} (players=${latestPlayers}, alliances=${latestAlliances}).`);
                await Promise.all(tasks);
            }
        } catch (error) {
            console.error(`[Outiiil Background] Erreur lors de la vérification des exports (${baseUrl}):`, error);
        } finally {
            serverCache.checkPromise = null;
        }
    })();

    return await serverCache.checkPromise;
}

async function getLatestExport(baseUrl, type) {
    const serverCache = getOrCreateServerExportCache(baseUrl);
    const typeCache = serverCache[type];

    if (typeCache.data) {
        return typeCache.data;
    }
    if (typeCache.promise) {
        return await typeCache.promise;
    }

    // L2 cache (IndexedDB) : évite de bloquer ou retélécharger si le Service Worker vient de se réveiller
    const hydrated = await hydrateTypeCacheFromDb(baseUrl, type);
    if (hydrated) {
        checkAndUpdateExports(baseUrl);
        return hydrated;
    }

    await checkAndUpdateExports(baseUrl);
    if (typeCache.data) {
        return typeCache.data;
    }
    if (typeCache.promise) {
        return await typeCache.promise;
    }
    const data = await fetchExportType(baseUrl, type, null);
    if (!data) {
        console.error(`[Outiiil Background] getLatestExport: aucune donnée valide obtenue pour l'export ${type} (${baseUrl}).`);
    }
    return data;
}

async function getSpecificExportVersion(baseUrl, type, version) {
    if (!version || typeof version !== 'string') {
        return null;
    }
    try {
        const url = `${baseUrl}/${type}/?version=${encodeURIComponent(version)}`;
        const res = await fetchExportJson(url, 60000);
        if (!res.ok || !Array.isArray(res.data)) {
            return null;
        }
        return res.data;
    } catch (error) {
        console.error(`[Outiiil Background] Erreur lors de la récupération de l'export ${type} version ${version}:`, error);
        return null;
    }
}

async function getExportVersions(baseUrl) {
    try {
        const res = await fetchExportJson(`${baseUrl}/`, 10000);
        if (!res.ok || !res.data || typeof res.data !== 'object') {
            return null;
        }
        return res.data;
    } catch (error) {
        console.error(`[Outiiil Background] Erreur lors de la récupération des versions d'exports (${baseUrl}):`, error);
        return null;
    }
}

async function pollActiveServerExports() {
    try {
        const tabs = await chrome.tabs.query({ url: GAME_MATCHES });
        const baseUrls = new Set();
        for (const tab of tabs) {
            if (!tab.url) continue;
            try {
                const u = new URL(tab.url);
                if (u.hostname.endsWith('fourmizzz.fr')) {
                    baseUrls.add(`${u.protocol}//${u.hostname}/api/exports`);
                }
            } catch (e) { }
        }
        for (const baseUrl of baseUrls) {
            checkAndUpdateExports(baseUrl);
        }
    } catch (error) {
        console.error('[Outiiil Background] Erreur lors du polling des exports:', error);
    }
}

// --- Lifecycle ---

chrome.runtime.onInstalled.addListener(() => {
    console.log('[Outiiil Background] Extension installed/updated');
    checkAndRegisterRuntime(true);
});

chrome.runtime.onStartup.addListener(() => {
    console.log('[Outiiil Background] Service worker started');
    checkAndRegisterRuntime();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // Force re-registration when navigating to fourmizzz.fr in DEV_MODE
    if (DEV_MODE && changeInfo.status === 'loading' && tab.url && tab.url.includes('fourmizzz.fr')) {
        if (!registrationLock) {
            checkAndRegisterRuntime(true);
        }
    }
});

const ALARM_CHECK_UPDATE = 'outiiil-check-update';
const ALARM_POLL_EXPORTS = 'outiiil-poll-exports';

function ensureAlarms() {
    if (!chrome.alarms) return;
    chrome.alarms.get(ALARM_CHECK_UPDATE, (alarm) => {
        if (!alarm) {
            chrome.alarms.create(ALARM_CHECK_UPDATE, {
                periodInMinutes: Math.max(1, UPDATE_CHECK_INTERVAL_MS / 60000)
            });
        }
    });
    chrome.alarms.get(ALARM_POLL_EXPORTS, (alarm) => {
        if (!alarm) {
            chrome.alarms.create(ALARM_POLL_EXPORTS, {
                periodInMinutes: Math.max(1, EXPORT_CHECK_INTERVAL_MS / 60000)
            });
        }
    });
}

if (chrome.alarms) {
    chrome.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name === ALARM_CHECK_UPDATE) {
            if (!DEV_MODE) {
                checkAndRegisterRuntime(false);
            }
        } else if (alarm.name === ALARM_POLL_EXPORTS) {
            pollActiveServerExports();
        }
    });
    ensureAlarms();
}

// Initial registration
checkAndRegisterRuntime();
pollActiveServerExports();
