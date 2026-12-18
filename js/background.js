/*
 * background.js
 * Socle statique de l'extension - Service Worker (MV3).
 *
 * Responsabilités :
 *   1. Dispatch RPC générique des API `chrome.*` (résolution dynamique des chemins).
 *   2. Coordination des mises à jour dynamiques du runtime (vérification de version,
 *      téléchargement, vérification SHA-256, enregistrement/mise à jour du userScript).
 *   3. Routage d'événements (relais des événements `chrome.*` vers le runtime via le bridge).
 *   4. Cache L1/L2 (IndexedDB) et polling en arrière-plan des exports publics Fourmizzz.
 *
 * Ce fichier fait partie du socle stable et ne doit contenir aucune logique métier de jeu.
 */

// --- Configuration ---

/**
 * Mode développement : `true` charge les sources locales, `false` télécharge le runtime distant.
 *
 * @type {boolean}
 * @const
 */
const DEV_MODE = true;

/**
 * Empreinte SHA-256 du socle injectée lors du build de production (`null` en développement).
 *
 * @type {?string}
 * @const
 */
const SOCLE_HASH = null;

/**
 * Propriétaire GitHub du dépôt hébergeant les releases et GitHub Pages.
 *
 * @type {string}
 * @const
 */
const GITHUB_OWNER = 'ArpegorPSGH';

/**
 * Nom du dépôt GitHub cible (patché sur `Outiiil-test` en pré-déploiement).
 *
 * @type {string}
 * @const
 */
const GITHUB_REPO = 'Outiiil';

/**
 * Préfixe des archives zip de release du socle (ex. `Outiiil-v`).
 *
 * @type {string}
 * @const
 */
const GITHUB_ZIP_PREFIX = 'Outiiil-v';

/**
 * URL de la page des releases GitHub du dépôt.
 *
 * @type {string}
 * @const
 */
const GITHUB_RELEASES_URL = 'https://github.com/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/releases';

/**
 * URL de base du répertoire `dist/` distant utilisé pour les mises à jour dynamiques du runtime.
 *
 * @type {string}
 * @const
 */
const BASE_UPDATE_URL = 'https://arpegorpsgh.github.io/Outiiil/dist/';

// URL de base de la documentation technique auto-générée (GitHub Pages), dérivée
// de BASE_UPDATE_URL (dist/ -> doc/). Le bouton "Documentation" du toast bloqué
// ouvre le guide d'installation de la dernière version servie sur la branche
// déployée (doc/guides/installation/), en production comme en pré-déploiement.
/**
 * URL de base de la documentation technique auto-générée (dérivée de `BASE_UPDATE_URL`).
 *
 * @type {string}
 * @const
 */
const DOC_BASE_URL = BASE_UPDATE_URL.replace(/\/dist\/$/, '/doc/');

/**
 * URL directe vers le guide d'installation de la documentation en ligne.
 *
 * @type {string}
 * @const
 */
const DOC_INSTALLATION_URL = DOC_BASE_URL + 'guides/installation/';

/**
 * Nom de la branche Git déployée sur GitHub Pages (`release` en prod, `test` en pré-déploiement).
 *
 * @type {string}
 * @const
 */
const DEPLOYED_BRANCH = 'release';

/**
 * URL distante du manifeste `version.json` décrivant le runtime disponible.
 *
 * @type {string}
 * @const
 */
const VERSION_URL = BASE_UPDATE_URL + 'version.json';

/**
 * Motifs d'URL Fourmizzz ciblés par l'injection du script utilisateur et le polling des exports.
 *
 * @type {string[]}
 * @const
 */
const GAME_MATCHES = ['http://*.fourmizzz.fr/*', 'https://*.fourmizzz.fr/*'];

/**
 * Identifiant unique du script utilisateur enregistré via `chrome.userScripts`.
 *
 * @type {string}
 * @const
 */
const USER_SCRIPT_ID = 'outiiil-runtime';

/**
 * Clé `chrome.storage.local` stockant la version du runtime en cache.
 *
 * @type {string}
 * @const
 */
const STORAGE_KEY_VERSION = 'outiiil_runtime_version';

/**
 * Clé `chrome.storage.local` stockant le code JS du runtime en cache.
 *
 * @type {string}
 * @const
 */
const STORAGE_KEY_CODE = 'outiiil_runtime_code';

/**
 * Clé `chrome.storage.local` stockant le CSS du runtime en cache.
 *
 * @type {string}
 * @const
 */
const STORAGE_KEY_CSS = 'outiiil_runtime_css';

/**
 * Clé `chrome.storage.local` stockant le dictionnaire d'images en data URLs.
 *
 * @type {string}
 * @const
 */
const STORAGE_KEY_IMAGES = 'outiiil_cached_images';

/**
 * Clé `chrome.storage.local` stockant l'empreinte SHA-256 du runtime en cache.
 *
 * @type {string}
 * @const
 */
const STORAGE_KEY_SHA256 = 'outiiil_runtime_sha256';

/**
 * Clé `chrome.storage.local` stockant une notification `blocked` en attente d'affichage par le bridge.
 *
 * @type {string}
 * @const
 */
const STORAGE_KEY_PENDING_TOAST = 'outiiil_pending_toast';

/**
 * Période de vérification périodique des mises à jour du runtime (en ms).
 *
 * @type {number}
 * @const
 */
const UPDATE_CHECK_INTERVAL_MS = 60000;

/**
 * Période de polling en arrière-plan des exports publics Fourmizzz (en ms).
 *
 * @type {number}
 * @const
 */
const EXPORT_CHECK_INTERVAL_MS = 60000;

// --- Sécurité des appels API ---

/**
 * Espaces de noms `chrome.*` de premier niveau strictement interdits au dispatch RPC.
 *
 * @type {Set<string>}
 * @const
 */
const BLACKLISTED_TOP_LEVEL = new Set(['extension', 'i18n', 'test', 'devtools', 'debugger', 'system']);

/**
 * Chemins `chrome.*` sensibles bloqués pour empêcher toute élévation ou altération hors périmètre.
 *
 * @type {Set<string>}
 * @const
 */
const BLACKLISTED_PATHS = new Set([
    'management', 'identity', 'certificateProvider', 'pkcs8Token',
    'vpnProvider', 'wallpaper', 'enterprise.platformKeys', 'offscreen',
    'declarativeNetRequest', 'declarativeNetRequestFeedback', 'processes'
]);

/**
 * Vérifie si un chemin d'API Chrome demandé via RPC appartient à la liste noire de sécurité.
 *
 * @param {string} path - Chemin pointé de l'API (ex. `'storage.local.get'`).
 * @returns {boolean} `true` si l'API est interdite, sinon `false`.
 */
function isPathBlacklisted(path) {
    const parts = path.split('.');
    if (BLACKLISTED_TOP_LEVEL.has(parts[0])) return true;
    // Vérifier chaque préfixe hiérarchique afin de bloquer aussi les sous-méthodes d'un chemin interdit
    for (let i = 1; i <= parts.length; i++) {
        if (BLACKLISTED_PATHS.has(parts.slice(0, i).join('.'))) return true;
    }
    return false;
}

// --- État interne du worker ---

/**
 * Indique si le script utilisateur `USER_SCRIPT_ID` est actuellement enregistré dans cette instance du worker.
 *
 * @type {boolean}
 */
let userScriptRegistered = false;

/**
 * Table des écouteurs d'événements Chrome enregistrés par le runtime via RPC, indexée par `cbId`.
 *
 * @type {Map<string, {tabId: (number|undefined), wrapper: Function}>}
 */
const registeredEvents = new Map();

/**
 * Verrou anti-réentrance empêchant deux enregistrements/téléchargements concurrents du runtime.
 *
 * @type {boolean}
 */
let registrationLock = false;

/**
 * Cache L1 en mémoire des exports publics Fourmizzz, indexé par URL de base serveur (`https://.../api/exports`).
 *
 * @type {Map<string, Object>}
 */
const exportCache = new Map();

// --- Découverte de documentation et résolution d'API ---

/**
 * Découvre la liste des guides de documentation embarqués (`{file, title}`).
 * En production, lit `dist/version.json` ; en développement, lit `bundle_sources.json` et extrait le premier H1 de chaque fichier.
 *
 * @async
 * @returns {Promise<Array<{file: string, title: string}>>} Liste des entrées de documentation disponibles.
 */
async function discoverDocumentationFiles() {
    const docs = [];

    // Mode prod : récupérer la liste pré-calculée dans dist/version.json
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

    // Mode dev : lire les fichiers de documentation déclarés dans bundle_sources.json et extraire leur titre H1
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

/**
 * Résout dynamiquement un chemin pointé sur l'objet global `chrome`.
 *
 * @param {string} path - Chemin complet (ex. `'tabs.onUpdated'`).
 * @returns {*} Référence résolue ou `null` si un segment est inexistant.
 */
function resolveChromeApiPath(path) {
    let obj = chrome;
    for (const p of path.split('.')) {
        if (obj === undefined || obj === null || obj[p] === undefined) return null;
        obj = obj[p];
    }
    return obj;
}

/**
 * Retourne l'objet parent d'une méthode `chrome.*` afin de préserver son contexte `this` lors de `fn.apply(parent, args)`.
 *
 * @param {string} path - Chemin complet de la méthode (ex. `'storage.local.get'`).
 * @returns {?Object} Contexte parent ou `null` si introuvable.
 */
function getParentContext(path) {
    const parts = path.split('.').slice(0, -1);
    let parent = chrome;
    for (const p of parts) {
        if (parent === undefined || parent === null || parent[p] === undefined) return null;
        parent = parent[p];
    }
    return parent;
}

/**
 * Prépare une valeur (y compris une Promise) pour sa sérialisation JSON à travers `chrome.runtime.sendMessage`.
 *
 * @param {*} val - Valeur ou promesse retournée par une API Chrome.
 * @returns {*} Valeur sérialisable (ou promesse résolue vers une valeur sérialisable).
 */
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
        // En cas de référence circulaire ou de propriété non sérialisable, copier les clés propres sûres
        const copy = {};
        for (const key of Object.keys(val)) {
            copy[key] = (typeof val[key] === 'function') ? '[Function]' : val[key];
        }
        return copy;
    }
}

// --- Gestion des écouteurs d'événements ---

/**
 * Gère l'ajout, la suppression et la vérification d'écouteurs d'événements `chrome.*.on*`
 * enregistrés à distance par le runtime via `browserAPI`.
 *
 * @param {string} path - Chemin complet terminé par `.addListener`, `.removeListener` ou `.hasListener`.
 * @param {Array} args - Arguments contenant en premier élément l'identifiant `cbId` du callback côté runtime.
 * @param {chrome.runtime.MessageSender} sender - Informations sur l'onglet émetteur.
 * @returns {{ok: boolean, result?: *, error?: string}} Résultat de l'opération sur l'écouteur.
 */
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
        // Le wrapper relaye chaque déclenchement vers l'onglet d'origine via le bridge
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

// --- Dispatch RPC générique ---

/**
 * Exécute un appel `chrome.*` demandé par le runtime après validation de la liste noire de sécurité.
 * Intercepte `runtime.sendMessage` pour le router vers `handleRuntimeMessage` et délègue les événements `on*`.
 *
 * @async
 * @param {string} path - Chemin d'API Chrome demandé (ex. `'storage.local.get'`).
 * @param {Array} args - Arguments de l'appel.
 * @param {chrome.runtime.MessageSender} sender - Émetteur du message.
 * @returns {Promise<{ok: boolean, result?: *, error?: string}>} Réponse RPC sérialisable.
 */
async function dispatchChromeApiCall(path, args, sender) {
    if (isPathBlacklisted(path)) {
        console.warn('[Outiiil Background] API blocked for security:', path);
        return { ok: false, error: 'API blocked for security: ' + path };
    }

    // Cas particulier : `runtime.sendMessage` issu du runtime (monde MAIN) est traité comme
    // un message applicatif interne pour éviter de reboucler sur les autres composants
    if (path === 'runtime.sendMessage') {
        const runtimeMsg = args && args.length > 0 ? args[0] : {};
        return handleRuntimeMessage(runtimeMsg);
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

// --- Traitement des messages du runtime (browserAPI.runtime.sendMessage) ---
// Lorsque le runtime appelle browserAPI.runtime.sendMessage(...), le dispatcher RPC
// reçoit le chemin `runtime.sendMessage` et le route directement ici.

/**
 * Traite les messages applicatifs émis par le runtime via `browserAPI.runtime.sendMessage`.
 *
 * @async
 * @param {Object} message - Payload contenant au minimum une propriété `type`.
 * @returns {Promise<{ok: boolean, result?: *, error?: string}>} Réponse destinée au runtime.
 */
async function handleRuntimeMessage(message) {
    if (!message || typeof message !== 'object') {
        return { ok: false, error: 'Invalid message format' };
    }

    switch (message.type) {
        case 'RUNTIME_INFO':
            // Retourner la version du runtime réellement enregistrée (en stockage), pas celle
            // du manifest : le runtime dynamique peut être plus récent que le socle installé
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
            // Attendre la fin du cycle de mise à jour afin que le runtime puisse lire la nouvelle
            // version en stockage dès la réponse ; si un verrou est actif, renvoyer le cache courant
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

// --- Écouteur de messages du bridge ---

/**
 * Vérifie de façon générique qu'une URL est joignable, sans ouvrir d'onglet.
 * Utilise une requête HEAD en mode `no-cors` (pas de préflight, réponse opaque)
 * avec un délai maximal : le fetch rejette si l'hôte est injoignable (ex. serveur
 * local arrêté), et résout sinon. Fonctionne pour n'importe quelle URL http(s)
 * couverte par les `host_permissions`.
 *
 * @async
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

// Point d'entrée unique des messages envoyés par le bridge (monde ISOLATED) au service worker
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === 'CHROME_API_CALL') {
        (async function () {
            try {
                let response = await dispatchChromeApiCall(message.path, message.args, sender);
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
        // Attendre la fin du cycle complet avant de répondre afin que le runtime lise la version
        // mise à jour ; si un verrou est déjà actif, renvoyer immédiatement la version en cache
        (async function () {
            try {
                const result = await checkAndRegisterRuntime();
                console.log('[Outiiil Background] CHECK_UPDATE result:', JSON.stringify(result));
                const updatedVersion = (result && result.ok && result.updated)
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
        // Retourner la version du runtime réellement enregistrée (en stockage) et non celle
        // du manifest, car le runtime dynamique peut être plus récent que le socle installé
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
                // Sans type d'export précisé, renvoyer l'index des versions disponibles sur le serveur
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

                // Si des versions historiques précises sont demandées, les récupérer en parallèle et filtrer côté worker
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

                // Filtrer via l'index O(1) lorsque le runtime ne demande qu'un sous-ensemble de joueurs/alliances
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
        // Ouvre le guide d'installation de la documentation technique auto-générée
        // (GitHub Pages) de la DERNIERE version servie sur la branche release.
        // DOC_INSTALLATION_URL est dérivée de BASE_UPDATE_URL (dist/ → doc/), ce qui
        // pointe automatiquement vers le dépôt de production ou de test.
        chrome.tabs.create({ url: DOC_INSTALLATION_URL });
        sendResponse({ ok: true, url: DOC_INSTALLATION_URL });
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
                // Bloquer toute traversée de répertoire dans l'accès aux fichiers internes de l'extension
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

// --- Coordinateur de mise à jour ---

/**
 * Coordonne l'enregistrement ou la mise à jour du runtime dynamique (mode dev ou production).
 * Protégé par `registrationLock` pour éviter les exécutions concurrentes.
 *
 * @async
 * @param {boolean} [forceReRegister=false] - Force la désinscription puis réinscription du script utilisateur.
 * @returns {Promise<Object>} Résultat de l'opération (`ok`, `version`, `updated`, `blocked`, etc.).
 */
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

// En DEV_MODE, enregistrer chaque fichier source individuellement via `file:` dans userScripts.register()
// afin que le service worker recharge les sources locales à chaque rafraîchissement ou reload
/**
 * Enregistre en mode développement chaque fichier source de `bundle_sources.json` dans `chrome.userScripts`,
 * avec repli sur `dist/runtime.js` si `bundle_sources.json` est indisponible.
 *
 * @async
 * @param {boolean} forceReRegister - Indique s'il faut forcer une réinscription complète du script.
 * @returns {Promise<{ok: boolean, version: string, dev: boolean}>} Statut d'enregistrement dev.
 */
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
            // Repli sur le bundle pré-compilé si bundle_sources.json est absent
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

/**
 * Effectue un `fetch` sans cache avec journalisation détaillée en cas d'échec réseau.
 *
 * @async
 * @param {string} url - URL à télécharger.
 * @param {string} label - Libellé descriptif utilisé dans les logs d'erreur.
 * @returns {Promise<Response>} Réponse HTTP brute.
 */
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

// --- Notification des onglets (statut de mise à jour poussé aux bridges) ---

/**
 * Diffuse un changement de statut de mise à jour à tous les onglets ouverts hébergeant le bridge.
 * Persiste également les notifications `blocked` dans `chrome.storage.local` pour relecture différée
 * si un onglet n'avait pas encore injecté le bridge au moment de la détection.
 *
 * @async
 * @param {string} status - Statut de mise à jour (`'in_progress'`, `'success'`, `'error'`, `'blocked'`).
 * @param {Object} [payload] - Données associées (`version`, `error`, `rollbackDetected`).
 * @returns {Promise<void>}
 */
async function notifyTabs(status, payload) {
    if (!chrome.tabs || !chrome.tabs.query || !chrome.tabs.sendMessage) return;
    const message = { action: 'OUTIIIL_UPDATE_STATUS', status: status };
    if (payload && payload.version !== undefined) message.version = payload.version;
    if (payload && payload.error !== undefined) message.error = payload.error;
    if (payload && payload.rollbackDetected !== undefined) message.rollbackDetected = payload.rollbackDetected;

    // Persister les notifications `blocked` pour les rejouer au chargement du bridge
    // (ex. lorsque l'extension vient d'être réactivée et que les onglets n'ont pas encore rechargé)
    if (status === 'blocked' && payload && payload.version !== undefined) {
        try {
            await chrome.storage.local.set({ [STORAGE_KEY_PENDING_TOAST]: message });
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
                // Onglet sans bridge (page hors périmètre Fourmizzz) — ignorer silencieusement
            }
        }
    } catch (e) {
        console.warn('[Outiiil Background] Failed to notify tabs:', e && e.message);
    }
}

// En mode production : vérifier version.json, télécharger le runtime, contrôler l'empreinte et enregistrer
/**
 * Vérifie `version.json` en production, contrôle la compatibilité `socle_hash`
 * (avec recherche d'un commit antérieur compatible si besoin), télécharge le runtime,
 * vérifie l'empreinte SHA-256 globale de `dist/`, met en cache et enregistre le userScript.
 *
 * @async
 * @returns {Promise<Object>} Résultat de la vérification/mise à jour du runtime.
 */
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

        // --- Vérification du hash du socle ---
        // Si le socle_hash distant diffère du SOCLE_HASH local, le socle a évolué et le
        // dernier runtime peut dépendre d'API absentes. On cherche alors le dernier commit
        // compatible sur la branche déployée afin de maintenir le fonctionnement en attendant la maj du socle.
        if (remoteInfo.socle_hash && remoteInfo.socle_hash !== SOCLE_HASH) {
            console.warn('[Outiiil Background] Socle mismatch: remote=' + remoteInfo.socle_hash +
                ' local=' + (SOCLE_HASH || '(none)') + ' (remoteVersion=' + remoteVersion + '). Searching for compatible commit...');

            const compatibleCommit = await findCompatibleCommit(SOCLE_HASH);
            if (compatibleCommit) {
                console.log('[Outiiil Background] Found compatible commit: ' + compatibleCommit.sha +
                    ' (version ' + compatibleCommit.info.version + ')');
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
            // Aucun runtime compatible trouvé (rollback ou montée de socle sans version antérieure compatible) :
            // bloquer l'exécution et demander la réinstallation du socle
            const rollbackDetected = remoteVersion !== storedVersion;
            if (rollbackDetected) {
                console.warn('[Outiiil Background] ROLLBACK detected: remote version ' + remoteVersion +
                    ' differs from stored version ' + storedVersion +
                    '. No compatible commit found for socle ' + SOCLE_HASH + '.');
            } else {
                console.warn('[Outiiil Background] Blocked: no compatible runtime for socle ' + SOCLE_HASH +
                    '. Not downloading incompatible runtime v' + remoteVersion + '.');
            }

            // Désinscrire le userScript pour éviter qu'un ancien runtime incompatible continue à tourner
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

        // Si version et empreinte SHA-256 correspondent déjà au cache local, éviter un téléchargement inutile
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

        // Télécharger en parallèle le JS, le CSS et toutes les images pour vérifier l'empreinte globale de dist/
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

        // Reconstruire l'empreinte globale SHA-256 de dist/ à l'identique de build_bundle.py (ordre lexicographique des chemins)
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

        // Vérifier l'intégrité SHA-256 avant de persister ou d'exécuter le runtime téléchargé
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

        // Mettre les images en cache dans chrome.storage.local pour exposition en Blob URLs par runtime_init.js
        if (Array.isArray(remoteInfo.images) && remoteInfo.images.length > 0) {
            await downloadImages(remoteInfo.images, remoteVersion, remoteBaseUrl);
        }

        // Persister le nouveau runtime et ses métadonnées en stockage local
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

/**
 * Demande la permission optionnelle `userScripts` si l'API n'est pas encore accessible (notamment sous Firefox).
 *
 * @async
 * @returns {Promise<boolean>} `true` si l'API `chrome.userScripts` est utilisable, sinon `false`.
 */
async function requestUserScriptsPermission() {
    if (chrome.userScripts) return true;

    // Firefox exige une demande explicite pour la permission optionnelle userScripts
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

/**
 * Enregistre ou met à jour le userScript en monde `MAIN` contenant le runtime et son CSS inliné.
 *
 * @async
 * @param {(string|Array<{file: string}>)} jsCode - Code JS concaténé (prod) ou liste d'entrées `{file}` (dev).
 * @param {string} cssCode - Feuille de style CSS à injecter via une balise `<style>` en début d'exécution.
 * @param {string} version - Numéro de version associé (pour la journalisation).
 * @param {boolean} [forceReRegister=false] - Force la désinscription préalable avant réinscription.
 * @returns {Promise<boolean>} `true` si l'enregistrement ou la mise à jour a réussi.
 */
async function registerOrUpdateUserScript(jsCode, cssCode, version, forceReRegister = false) {
    if (!chrome.userScripts) {
        console.warn('[Outiiil Background] chrome.userScripts not available, requesting permission...');
        const granted = await requestUserScriptsPermission();
        if (!granted) {
            console.error('[Outiiil Background] userScripts permission not granted - runtime cannot be registered');
            return false;
        }
    }

    // userScripts.register() ne prend pas en charge le CSS : on l'injecte via une balise <style> en monde MAIN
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
            // Réinscription forcée : désinscrire d'abord pour repartir d'un état propre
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
        // Repli en cas d'échec de mise à jour : désinscrire puis réinscrire complètement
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

/**
 * Vérifie si le script utilisateur `USER_SCRIPT_ID` est déjà enregistré auprès du navigateur.
 *
 * @async
 * @returns {Promise<boolean>} `true` s'il est enregistré, sinon `false`.
 */
async function isUserScriptRegistered() {
    try {
        const scripts = await chrome.userScripts.getScripts();
        return scripts && scripts.some(s => s.id === USER_SCRIPT_ID);
    } catch {
        return false;
    }
}

// --- Repli sur un commit compatible ---

/**
 * Déduit le propriétaire et le nom du dépôt GitHub déployé à partir de `BASE_UPDATE_URL` (GitHub Pages),
 * avec repli sur `GITHUB_OWNER` et `GITHUB_REPO`.
 *
 * @returns {{owner: string, repo: string}} Identifiants du dépôt GitHub cible.
 */
function getDeployedRepoInfo() {
    try {
        const m = BASE_UPDATE_URL.match(/^https?:\/\/([^.]+)\.github\.io\/([^/]+)\//);
        if (m) {
            return { owner: m[1], repo: m[2] };
        }
    } catch (e) {
        // Repli sur les constantes statiques si BASE_UPDATE_URL n'est pas une URL github.io standard
    }
    return { owner: GITHUB_OWNER, repo: GITHUB_REPO };
}

/**
 * Parcourt l'historique des commits de la branche déployée (`DEPLOYED_BRANCH`) afin de trouver
 * la version la plus récente du runtime dont `socle_hash` correspond encore au socle installé.
 *
 * @async
 * @param {?string} targetSocleHash - Empreinte `SOCLE_HASH` du socle installé localement.
 * @returns {Promise<?{sha: string, info: Object}>} Commit et `version.json` compatibles, ou `null`.
 */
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
                    // Ignorer les commits sans dist/version.json valide et poursuivre la recherche
                }
            }

            // Suivre la pagination GitHub via l'en-tête Link rel="next"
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

/**
 * Détermine l'URL de téléchargement directe de la dernière archive zip du socle depuis GitHub Releases.
 *
 * @async
 * @param {string} [versionHint] - Indice de version de repli si l'API GitHub Releases échoue.
 * @returns {Promise<string>} URL de téléchargement de l'archive zip (ou page des releases en dernier recours).
 */
async function getLatestSocleDownloadUrl(versionHint) {
    const hint = versionHint || '';
    const { owner, repo } = getDeployedRepoInfo();
    try {
        const apiUrl = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
        const res = await fetch(apiUrl, { headers: { 'Accept': 'application/vnd.github.v3+json' } });
        if (res.ok) {
            const data = await res.json();
            const tag = data.tag_name;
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

// --- Téléchargement et mise en cache des images ---

/**
 * Télécharge les images listées dans `version.json`, les encode en data URLs et les fusionne
 * dans `chrome.storage.local` sous `STORAGE_KEY_IMAGES`.
 *
 * @async
 * @param {string[]} imageList - Chemins relatifs des images dans `dist/`.
 * @param {string} version - Version du runtime associée (pour les logs).
 * @param {string} [baseUrl=BASE_UPDATE_URL] - URL de base `dist/` depuis laquelle télécharger les images.
 * @returns {Promise<void>}
 */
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

// --- Utilitaires ---

/**
 * Lit une clé unique depuis `chrome.storage.local` sans rejeter en cas d'erreur.
 *
 * @param {string} key - Clé de stockage à récupérer.
 * @returns {Promise<*>} Valeur stockée ou `null` si absente ou en cas d'erreur.
 */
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

/**
 * Compare deux numéros de version sémantiques séparés par des points.
 *
 * @param {string} v1 - Première version.
 * @param {string} v2 - Seconde version.
 * @returns {number} `1` si `v1 > v2`, `-1` si `v1 < v2`, `0` en cas d'égalité ou d'argument manquant.
 */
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

/**
 * Calcule le condensat SHA-256 hexadécimal d'un tampon binaire via Web Crypto API.
 *
 * @async
 * @param {BufferSource} bytes - Données binaires à hacher.
 * @returns {Promise<string>} Empreinte hexadécimale en minuscules (64 caractères).
 */
async function sha256(bytes) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// --- Cache et polling des exports publics ---

/**
 * Nom de la base IndexedDB servant de cache L2 persistant pour les exports publics Fourmizzz.
 *
 * @type {string}
 * @const
 */
const EXPORT_DB_NAME = 'outiiil_exports_db';

/**
 * Version de schéma de la base IndexedDB des exports publics.
 *
 * @type {number}
 * @const
 */
const EXPORT_DB_VERSION = 1;

/**
 * Nom de l'objectStore IndexedDB contenant les exports publics mis en cache.
 *
 * @type {string}
 * @const
 */
const EXPORT_DB_STORE = 'exports';

/**
 * Promesse singleton d'ouverture de la base IndexedDB des exports (`null` si non encore ouverte ou en échec).
 *
 * @type {?Promise<?IDBDatabase>}
 */
let exportDbPromise = null;

/**
 * Ouvre (ou réutilise) la connexion IndexedDB dédiée au cache L2 des exports publics Fourmizzz.
 *
 * @returns {Promise<?IDBDatabase>} Instance `IDBDatabase` ou `null` si IndexedDB est indisponible.
 */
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

/**
 * Lit un export public (`players` ou `alliances`) depuis le cache L2 IndexedDB pour un serveur donné.
 *
 * @async
 * @param {string} baseUrl - URL de base `/api/exports` du serveur Fourmizzz.
 * @param {string} type - Type d'export (`'players'` ou `'alliances'`).
 * @returns {Promise<?Object>} Enregistrement stocké `{key, baseUrl, type, version, data, updatedAt}` ou `null`.
 */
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

/**
 * Enregistre un export public dans le cache L2 IndexedDB pour survivre au redémarrage du service worker.
 *
 * @async
 * @param {string} baseUrl - URL de base `/api/exports` du serveur Fourmizzz.
 * @param {string} type - Type d'export (`'players'` ou `'alliances'`).
 * @param {?string} version - Identifiant de version associé à cet export.
 * @param {Array<Object>} data - Tableau d'entrées de l'export.
 * @returns {Promise<void>}
 */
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

/**
 * Détermine l'URL de base `/api/exports` du serveur Fourmizzz à partir d'une URL explicite ou de l'onglet émetteur.
 *
 * @param {chrome.runtime.MessageSender} sender - Contexte émetteur du message.
 * @param {?string} [explicitBaseUrl] - URL explicite optionnelle fournie par l'appelant.
 * @returns {?string} URL normalisée sans slash final, ou `null` si indéterminable.
 */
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

/**
 * Construit un index `Map` en O(n) sur un export public (`pseudo` pour `players`, `tag` pour `alliances`)
 * afin d'accélérer les recherches filtrées de `GET_EXPORT`.
 *
 * @param {string} type - Type d'export (`'players'` ou `'alliances'`).
 * @param {Array<Object>} data - Données brutes de l'export.
 * @returns {Map<string, Object>} Index associant chaque clé à son entrée.
 */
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

/**
 * Récupère ou initialise l'entrée de cache L1 pour une URL de serveur d'exports donnée.
 *
 * @param {string} baseUrl - URL de base `/api/exports` du serveur.
 * @returns {Object} Structure de cache L1 contenant les états `players`, `alliances` et `checkPromise`.
 */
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

/**
 * Restaure en mémoire (cache L1) un export précédemment persisté dans IndexedDB (cache L2),
 * en dédupliquant les appels concurrents via `typeCache.hydratePromise`.
 *
 * @async
 * @param {string} baseUrl - URL de base `/api/exports` du serveur.
 * @param {string} type - Type d'export (`'players'` ou `'alliances'`).
 * @returns {Promise<?Array<Object>>} Tableau restauré depuis IndexedDB ou `null`.
 */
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

/**
 * Télécharge et parse un endpoint JSON d'export avec gestion d'expiration par `AbortController`.
 *
 * @async
 * @param {string} url - URL complète de l'endpoint d'export.
 * @param {number} timeoutMs - Délai maximal d'attente en millisecondes.
 * @returns {Promise<{ok: boolean, status: number, data: *}>} Résultat HTTP et JSON parsé.
 */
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

/**
 * Télécharge le dernier export `players` ou `alliances` d'un serveur, met à jour le cache L1,
 * reconstruit l'index O(1) et sauvegarde en arrière-plan dans IndexedDB.
 *
 * @async
 * @param {string} baseUrl - URL de base `/api/exports` du serveur.
 * @param {string} type - Type d'export (`'players'` ou `'alliances'`).
 * @param {?string} expectedVersion - Version annoncée par l'index `/api/exports/`.
 * @returns {Promise<?Array<Object>>} Données mises à jour ou données précédentes en cas d'erreur.
 */
async function fetchExportType(baseUrl, type, expectedVersion) {
    const serverCache = getOrCreateServerExportCache(baseUrl);
    const typeCache = serverCache[type];
    // Dédupliquer les téléchargements simultanés pour un même serveur et un même type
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

/**
 * Vérifie les dernières versions disponibles sur `/api/exports/` et ne retélécharge
 * que les exports (`players`, `alliances`) dont la version diffère du cache courant.
 *
 * @async
 * @param {string} baseUrl - URL de base `/api/exports` du serveur.
 * @returns {Promise<void>}
 */
async function checkAndUpdateExports(baseUrl) {
    const serverCache = getOrCreateServerExportCache(baseUrl);
    if (serverCache.checkPromise) {
        return await serverCache.checkPromise;
    }

    serverCache.checkPromise = (async () => {
        try {
            // Hydrater d'abord depuis IndexedDB pour disposer des numéros de version déjà en cache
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

/**
 * Retourne le dernier export public disponible pour un serveur en privilégiant le cache L1,
 * puis le cache L2 IndexedDB (avec rafraîchissement asynchrone en arrière-plan), puis le réseau.
 *
 * @async
 * @param {string} baseUrl - URL de base `/api/exports` du serveur.
 * @param {string} type - Type d'export (`'players'` ou `'alliances'`).
 * @returns {Promise<?Array<Object>>} Tableau d'entrées de l'export ou `null` en cas d'échec.
 */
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

/**
 * Télécharge une version datée précise d'un export public Fourmizzz sans altérer le cache du dernier export.
 *
 * @async
 * @param {string} baseUrl - URL de base `/api/exports` du serveur.
 * @param {string} type - Type d'export (`'players'` ou `'alliances'`).
 * @param {string} version - Identifiant de version datée (ex. `'2026-01-15'`).
 * @returns {Promise<?Array<Object>>} Données de la version demandée ou `null` si indisponible.
 */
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

/**
 * Récupère la liste des versions d'exports publics disponibles sur un serveur Fourmizzz.
 *
 * @async
 * @param {string} baseUrl - URL de base `/api/exports` du serveur.
 * @returns {Promise<?Object>} Objet `{players: string[], alliances: string[]}` ou `null` en cas d'erreur.
 */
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

/**
 * Inspecte les onglets Fourmizzz ouverts et déclenche la vérification/mise à jour des exports
 * pour chacun des serveurs actifs détectés.
 *
 * @async
 * @returns {Promise<void>}
 */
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

// --- Cycle de vie du Service Worker ---

// Réinscrire de force le userScript lors de l'installation ou de la mise à jour du socle
chrome.runtime.onInstalled.addListener(() => {
    console.log('[Outiiil Background] Extension installed/updated');
    checkAndRegisterRuntime(true);
});

// Vérifier et enregistrer le runtime dès le démarrage du navigateur
chrome.runtime.onStartup.addListener(() => {
    console.log('[Outiiil Background] Service worker started');
    checkAndRegisterRuntime();
});

// En DEV_MODE, réinscrire les sources locales à chaque rechargement d'onglet Fourmizzz
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (DEV_MODE && changeInfo.status === 'loading' && tab.url && tab.url.includes('fourmizzz.fr')) {
        if (!registrationLock) {
            checkAndRegisterRuntime(true);
        }
    }
});

/**
 * Nom de l'alarme périodique vérifiant les mises à jour du runtime en production.
 *
 * @type {string}
 * @const
 */
const ALARM_CHECK_UPDATE = 'outiiil-check-update';

/**
 * Nom de l'alarme périodique rafraîchissant les exports publics des serveurs Fourmizzz ouverts.
 *
 * @type {string}
 * @const
 */
const ALARM_POLL_EXPORTS = 'outiiil-poll-exports';

/**
 * Crée les alarmes périodiques MV3 de mise à jour runtime et de polling des exports si elles n'existent pas encore.
 *
 * @returns {void}
 */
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

// Planifier les vérifications périodiques via chrome.alarms (remplace setInterval en MV3)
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

// Enregistrement initial au réveil du service worker
checkAndRegisterRuntime();
pollActiveServerExports();
