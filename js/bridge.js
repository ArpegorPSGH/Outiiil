/*
 * bridge.js
 * Content script that runs in the ISOLATED world.
 * Acts as the communication bridge between the dynamic runtime (MAIN world
 * user script) and the background service worker.
 *
 * Message flow:
 *   MAIN world (runtime.js)  --postMessage-->  Isolated (this script)  --runtime.sendMessage-->  Background (SW)
 *   Background (SW)          --sendMessage-->  Isolated (this script)  --postMessage-->        MAIN world (runtime.js)
 */

(function () {
    'use strict';

    // --- Constantes et état interne ---

    /**
     * Identifiant cible utilisé pour filtrer les messages `window.postMessage` destinés à Outiiil.
     *
     * @type {string}
     * @const
     */
    const OUTIIIL_TARGET = 'outiiil';

    /**
     * Type de message émis par `browserAPI` pour demander un appel d'API Chrome via le background.
     *
     * @type {string}
     * @const
     */
    const REQUEST_TYPE = 'OUTIIIL_RPC_REQUEST';

    /**
     * Type de message retourné au monde `MAIN` avec le résultat d'un appel RPC.
     *
     * @type {string}
     * @const
     */
    const RESPONSE_TYPE = 'OUTIIIL_RPC_RESPONSE';

    /**
     * Type de message relayant un événement `chrome.*` vers le monde `MAIN`.
     *
     * @type {string}
     * @const
     */
    const EVENT_TYPE = 'OUTIIIL_RPC_EVENT';

    /**
     * Type de message signalant au monde `MAIN` que le bridge est prêt.
     *
     * @type {string}
     * @const
     */
    const BRIDGE_READY_TYPE = 'OUTIIIL_BRIDGE_READY';

    /**
     * Type de message reçu du runtime pour configurer l'apparence et les textes du toast de mise à jour.
     *
     * @type {string}
     * @const
     */
    const TOAST_CONFIG_TYPE = 'OUTIIIL_TOAST_CONFIG';

    /**
     * Action des notifications de statut de mise à jour envoyées par le background.
     *
     * @type {string}
     * @const
     */
    const UPDATE_STATUS_ACTION = 'OUTIIIL_UPDATE_STATUS';

    /**
     * Type de message avertissant le monde `MAIN` qu'une nouvelle version du runtime est prête en cache.
     *
     * @type {string}
     * @const
     */
    const UPDATE_AVAILABLE_TYPE = 'OUTIIIL_UPDATE_AVAILABLE';

    /**
     * Type de message envoyé par le monde `MAIN` pour afficher le toast de mise à jour en attente.
     *
     * @type {string}
     * @const
     */
    const SHOW_PENDING_TYPE = 'OUTIIIL_SHOW_PENDING';

    /**
     * Type de message envoyé par le monde `MAIN` à un point sûr (hors transaction) pour déclencher le rechargement.
     *
     * @type {string}
     * @const
     */
    const RELOAD_NOW_TYPE = 'OUTIIIL_RELOAD_NOW';

    /**
     * Type de message envoyé par le monde `MAIN` lorsque le runtime a fini de s'initialiser.
     *
     * @type {string}
     * @const
     */
    const RUNTIME_READY_TYPE = 'OUTIIIL_RUNTIME_READY';

    /**
     * Origine cible utilisée pour `window.postMessage` (le filtrage repose sur `target === OUTIIIL_TARGET`).
     *
     * @type {string}
     * @const
     */
    const ORIGIN = '*';

    /**
     * Configuration du toast poussée par le runtime au démarrage (`null` = replis intégrés de `getToastConfig()`).
     *
     * @type {?Object}
     */
    let toastConfig = null;

    // --- Initialisation et notifications en attente ---

    /**
     * URL racine de l'extension injectée sur `<html>` comme repli pour `Utils.getExtensionURL()`.
     *
     * @type {string}
     * @const
     */
    const extensionBaseUrl = chrome.runtime.getURL('');
    document.documentElement.setAttribute('data-outiiil-base-url', extensionBaseUrl);

    // Initialiser l'attribut DEV_MODE à false avant de recevoir la réponse réelle du background
    document.documentElement.setAttribute('data-outiiil-dev-mode', 'false');

    // Signaler immédiatement au monde MAIN que le bridge est prêt à relayer les messages
    window.postMessage({
        type: BRIDGE_READY_TYPE,
        target: OUTIIIL_TARGET
    }, ORIGIN);

    // When the extension was just re-enabled, tabs might not have had the bridge
    // injected when notifyTabs was called. The background stores 'blocked' toasts
    // so we can replay them here.
    (function checkPendingToast() {
        try {
            chrome.storage.local.get(['outiiil_pending_toast'], function (result) {
                var pending = result['outiiil_pending_toast'];
                if (pending && pending.action === 'OUTIIIL_UPDATE_STATUS' && pending.status === 'blocked') {
                    chrome.storage.local.remove('outiiil_pending_toast', function () {
                        if (pending.version !== undefined) {
                            showToast('blocked', pending.version, pending.error || null,
                                pending.rollbackDetected);
                        }
                    });
                }
            });
        } catch (e) {
            // Storage not available — ignore
        }
    })();

    // Interroger le background sur DEV_MODE et propager l'information au DOM et au monde MAIN
    chrome.runtime.sendMessage({ type: 'GET_DEV_MODE' }, function (response) {
        if (chrome.runtime.lastError) {
            console.warn('[Outiiil Bridge] GET_DEV_MODE failed:', chrome.runtime.lastError.message);
            document.documentElement.setAttribute('data-outiiil-dev-mode', 'false');
            window.postMessage({
                type: 'OUTIIIL_DEV_MODE',
                target: OUTIIIL_TARGET,
                devMode: false
            }, ORIGIN);
            return;
        }
        if (response && response.devMode !== undefined) {
            document.documentElement.setAttribute('data-outiiil-dev-mode', response.devMode ? 'true' : 'false');
            window.postMessage({
                type: 'OUTIIIL_DEV_MODE',
                target: OUTIIIL_TARGET,
                devMode: response.devMode
            }, ORIGIN);
        }
    });

    // --- RPC Request Forwarding (runtime -> bridge -> background) ---

    window.addEventListener('message', function (event) {
        var data = event.data;
        if (!data || typeof data !== 'object') return;
        if (data.target !== OUTIIIL_TARGET) return;

        // Enregistrer la configuration visuelle/textuelle du toast envoyée par le runtime
        if (data.type === TOAST_CONFIG_TYPE) {
            toastConfig = (data.config && typeof data.config === 'object') ? data.config : null;
            return;
        }

        // Afficher le toast d'attente de mise à jour demandé par le runtime
        if (data.type === SHOW_PENDING_TYPE) {
            showToast('success', data.version, null);
            return;
        }

        // Runtime reached a safe point (no in-progress transaction) and asks the
        // bridge to reload the page so the new runtime takes effect. The bridge owns
        // the toast DOM and the actual location.reload().
        if (data.type === RELOAD_NOW_TYPE) {
            performReload(data.version);
            return;
        }

        // Fermer le toast de mise à jour une fois le runtime complètement initialisé
        if (data.type === RUNTIME_READY_TYPE) {
            removeToast();
            return;
        }

        // Relayer la découverte des fichiers de documentation vers le background
        if (data.type === 'GET_DOC_LIST') {
            chrome.runtime.sendMessage({
                type: 'GET_DOC_LIST',
                requestId: data.requestId
            }).then(function (response) {
                window.postMessage({
                    type: 'GET_DOC_LIST_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    docs: response && response.docs ? response.docs : [],
                    ok: response && response.ok,
                    error: response && !response.ok ? response.error : undefined
                }, ORIGIN);
            }).catch(function (e) {
                window.postMessage({
                    type: 'GET_DOC_LIST_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    docs: [],
                    ok: false,
                    error: e && e.message ? e.message : String(e)
                }, ORIGIN);
            });
            return;
        }

        // Relayer la lecture d'un fichier de documentation Markdown
        if (data.type === 'GET_DOC') {
            chrome.runtime.sendMessage({
                type: 'GET_DOC',
                file: data.file
            }).then(function (response) {
                window.postMessage({
                    type: 'GET_DOC_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: response && response.ok,
                    result: response && response.ok ? response.result : undefined,
                    error: response && !response.ok ? response.error : undefined
                }, ORIGIN);
            }).catch(function (e) {
                window.postMessage({
                    type: 'GET_DOC_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: false,
                    error: e && e.message ? e.message : String(e)
                }, ORIGIN);
            });
            return;
        }

        // Relayer la vérification d'accessibilité d'une URL externe (évite les restrictions CORS de la page)
        if (data.type === 'CHECK_URL') {
            chrome.runtime.sendMessage({
                type: 'CHECK_URL',
                url: data.url,
                requestId: data.requestId
            }).then(function (response) {
                window.postMessage({
                    type: 'CHECK_URL_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: response && response.ok,
                    reachable: !!(response && response.reachable),
                    error: response && !response.ok ? response.error : undefined
                }, ORIGIN);
            }).catch(function (e) {
                window.postMessage({
                    type: 'CHECK_URL_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: false,
                    reachable: false,
                    error: e && e.message ? e.message : String(e)
                }, ORIGIN);
            });
            return;
        }

        // Relayer la récupération des exports publics Fourmizzz (cache L1/L2 du service worker)
        if (data.type === 'GET_EXPORT') {
            chrome.runtime.sendMessage({
                type: 'GET_EXPORT',
                typeExport: data.typeExport || data.exportType,
                versions: data.versions,
                entrees: data.entrees,
                baseUrl: data.baseUrl
            }).then(function (response) {
                if (!response || !response.ok) {
                    console.warn('[Outiiil Bridge] GET_EXPORT failed or empty response:', {
                        exportType: data.exportType,
                        hasResponse: !!response,
                        ok: response ? response.ok : undefined,
                        error: response ? response.error : undefined
                    });
                }
                window.postMessage({
                    type: 'GET_EXPORT_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: !!(response && response.ok),
                    data: response && response.ok ? response.data : null,
                    error: response && !response.ok ? response.error : undefined
                }, ORIGIN);
            }).catch(function (e) {
                console.warn('[Outiiil Bridge] GET_EXPORT sendMessage rejected:', e);
                window.postMessage({
                    type: 'GET_EXPORT_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: false,
                    data: null,
                    error: e && e.message ? e.message : String(e)
                }, ORIGIN);
            });
            return;
        }

        // Relayer la récupération d'une version datée précise d'export public
        if (data.type === 'GET_EXPORT_VERSION') {
            chrome.runtime.sendMessage({
                type: 'GET_EXPORT_VERSION',
                exportType: data.exportType,
                version: data.version,
                baseUrl: data.baseUrl
            }).then(function (response) {
                window.postMessage({
                    type: 'GET_EXPORT_VERSION_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: !!(response && response.ok),
                    data: response && response.ok ? response.data : null,
                    error: response && !response.ok ? response.error : undefined
                }, ORIGIN);
            }).catch(function (e) {
                window.postMessage({
                    type: 'GET_EXPORT_VERSION_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: false,
                    data: null,
                    error: e && e.message ? e.message : String(e)
                }, ORIGIN);
            });
            return;
        }

        // Relayer la récupération de la liste des versions d'exports disponibles sur le serveur
        if (data.type === 'GET_EXPORT_VERSIONS') {
            chrome.runtime.sendMessage({
                type: 'GET_EXPORT_VERSIONS',
                baseUrl: data.baseUrl
            }).then(function (response) {
                window.postMessage({
                    type: 'GET_EXPORT_VERSIONS_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: !!(response && response.ok),
                    versions: response && response.ok ? response.versions : null,
                    error: response && !response.ok ? response.error : undefined
                }, ORIGIN);
            }).catch(function (e) {
                window.postMessage({
                    type: 'GET_EXPORT_VERSIONS_RESPONSE',
                    target: OUTIIIL_TARGET,
                    requestId: data.requestId,
                    ok: false,
                    versions: null,
                    error: e && e.message ? e.message : String(e)
                }, ORIGIN);
            });
            return;
        }

        if (data.type !== REQUEST_TYPE) return;

        // Transmettre l'appel RPC générique (`browserAPI`) au service worker et renvoyer sa réponse
        chrome.runtime.sendMessage({
            type: 'CHROME_API_CALL',
            requestId: data.id,
            path: data.path,
            args: data.args
        }, function (response) {
            var lastErr = chrome.runtime.lastError;
            if (lastErr) {
                console.warn('[Outiiil Bridge] RPC forward failed for', data.path, 'id=' + data.id, lastErr.message);
                var errMsg = lastErr.message || 'RPC error (no details)';
                window.postMessage({
                    type: RESPONSE_TYPE,
                    target: OUTIIIL_TARGET,
                    id: data.id,
                    ok: false,
                    error: errMsg
                }, ORIGIN);
                return;
            }

            if (!response) {
                console.warn('[Outiiil Bridge] RPC forward: no response for', data.path, 'id=' + data.id);
                window.postMessage({
                    type: RESPONSE_TYPE,
                    target: OUTIIIL_TARGET,
                    id: data.id,
                    ok: false,
                    error: 'RPC error: no response from background'
                }, ORIGIN);
                return;
            }

            if (response.ok === undefined) {
                console.warn('[Outiiil Bridge] RPC response malformed (missing ok) for', data.path, 'id=' + data.id);
                window.postMessage({
                    type: RESPONSE_TYPE,
                    target: OUTIIIL_TARGET,
                    id: data.id,
                    ok: false,
                    error: 'RPC error: malformed response from background'
                }, ORIGIN);
                return;
            }

            var respErr = response && !response.ok ? response.error : undefined;
            window.postMessage({
                type: RESPONSE_TYPE,
                target: OUTIIIL_TARGET,
                id: data.id,
                path: data.path,
                ok: response.ok,
                result: response.ok ? response.result : undefined,
                error: response.ok ? undefined : respErr
            }, ORIGIN);
        });
    });

    // --- Update Status Toast ---
    // The bridge owns the toast DOM. Update status arrives from the background
    // service worker (chrome.tabs.sendMessage) and is rendered here. The page
    // reload, however, is only triggered on OUTIIIL_RELOAD_NOW, which the
    // MAIN-world runtime sends once it has confirmed no in-progress transaction.
    // This keeps the toast visible even before the runtime is ready, while still
    // deferring the actual reload so it never interrupts a transaction.

    /**
     * Retourne la configuration effective du toast en fusionnant la config poussée par le runtime
     * avec les valeurs minimales par défaut requises avant son chargement.
     *
     * @returns {Object} Configuration du toast prête à l'emploi.
     */
    function getToastConfig() {
        var base = (toastConfig && typeof toastConfig === 'object') ? toastConfig : {};
        // Default: action buttons (retry, download, releases) are always available
        // until the runtime pushes its config. This ensures the "blocked" reinstall
        // buttons appear even when the runtime hasn't loaded yet.
        if (base.cancelable === undefined) {
            base.cancelable = true;
        }
        return base;
    }

    /**
     * Applique un dictionnaire de propriétés CSS inline sur un élément DOM.
     *
     * @param {HTMLElement} el - Élément DOM cible.
     * @param {Object<string, string>} props - Paires propriété/valeur CSS à appliquer.
     * @returns {void}
     */
    function applyStyle(el, props) {
        for (var key in props) {
            el.style[key] = props[key];
        }
    }

    /**
     * Masque en fondu puis supprime du DOM l'éventuel toast de mise à jour affiché.
     *
     * @returns {void}
     */
    function removeToast() {
        var existing = document.getElementById('outiiil-update-toast');
        if (existing && existing.parentNode) {
            existing.style.opacity = '0';
            setTimeout(function () {
                if (existing.parentNode) existing.parentNode.removeChild(existing);
            }, 180);
        }
    }

    /**
     * Affiche ou met à jour le toast de statut de mise à jour dans la page Fourmizzz.
     *
     * @param {string} status - État à afficher (`'in_progress'`, `'success'`, `'reloading'`, `'error'` ou `'blocked'`).
     * @param {?string} version - Numéro de version concerné par la notification.
     * @param {?string} error - Message d'erreur éventuel lorsque `status === 'error'`.
     * @param {boolean} [rollbackDetected=false] - Indique si la notification résulte d'un rollback serveur.
     * @returns {void}
     */
    function showToast(status, version, error, rollbackDetected) {
        if (!status) return;
        var cfg = getToastConfig();
        var pos = cfg.position || 'top-right';

        // Remplacer tout toast précédent afin de n'afficher qu'une seule bannière à la fois
        var existing = document.getElementById('outiiil-update-toast');
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

        var toast = document.createElement('div');
        toast.id = 'outiiil-update-toast';

        var fixed = {
            position: 'fixed',
            zIndex: String(cfg.zIndex || 2147483646),
            maxWidth: cfg.maxWidth || '360px',
            minWidth: cfg.minWidth || '240px',
            padding: '12px 14px',
            borderRadius: (cfg.radius !== undefined) ? cfg.radius : '10px',
            boxShadow: (cfg.shadow !== undefined) ? cfg.shadow : '0 8px 24px rgba(0,0,0,0.28)',
            background: cfg.background || 'rgba(255,255,255,0.95)',
            color: cfg.textColor || '#111111',
            fontFamily: '-apple-system, "Segoe UI", Roboto, Arial, sans-serif',
            fontSize: '13px',
            lineHeight: '1.4',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            opacity: '0',
            transition: 'opacity 180ms ease',
            outline: 'none'
        };

        // Calculer le positionnement CSS selon le coin configuré
        var p;
        switch (pos) {
            case 'top-left': p = { top: '16px', left: '16px' }; break;
            case 'top-center': p = { top: '16px', left: '50%', transform: 'translateX(-50%)' }; break;
            case 'bottom-left': p = { bottom: '16px', left: '16px' }; break;
            case 'bottom-center': p = { bottom: '16px', left: '50%', transform: 'translateX(-50%)' }; break;
            case 'bottom-right': p = { bottom: '16px', right: '16px' }; break;
            default: p = { top: '16px', right: '16px' }; break;
        }
        for (var pk in p) fixed[pk] = p[pk];
        applyStyle(toast, fixed);
        document.documentElement.appendChild(toast);
        requestAnimationFrame(function () { toast.style.opacity = '1'; });

        // Construit le contenu interne (icône, message, boutons d'action) selon la nature du statut
        function setKind(kind) {
            while (toast.firstChild) toast.removeChild(toast.firstChild);

            var icon, text, color;
            if (kind === 'success') {
                icon = cfg.iconSuccess || '✅';
                if (rollbackDetected) {
                    text = (cfg.rollbackSuccessText || 'Rollback v{version} appliqué — rechargement imminent.')
                        .replace('{version}', version || '');
                } else {
                    text = (cfg.successText || 'Mise à jour v{version} terminée')
                        .replace('{version}', version || '');
                }
                color = cfg.successColor || '#16a34a';
            } else if (kind === 'reloading') {
                icon = cfg.iconInProgress || '⏳';
                text = cfg.reloadingText || 'Rechargement en cours...';
                color = cfg.reloadingTextColor || '#8a6d1a';
                toast.style.background = cfg.reloadingBackground || 'rgba(255,247,214,0.97)';
            } else if (kind === 'error') {
                icon = cfg.iconError || '⚠️';
                text = (cfg.errorText || 'Mise à jour échouée : {error}').replace('{error}', error || 'erreur inconnue');
                color = cfg.errorColor || '#dc2626';
            } else if (kind === 'blocked') {
                icon = cfg.iconBlocked || '⚠️';
                if (rollbackDetected) {
                    text = (cfg.rollbackText || 'Un rollback a été effectué sur le serveur. ' +
                        'Téléchargez la dernière release pour rétablir le fonctionnement.').replace('{version}', version || '');
                } else {
                    text = (cfg.blockedText || 'Mise à jour bloquée : le socle de l\'extension a changé. ' +
                        'Réinstallez Outiiil v{version} depuis les releases GitHub.').replace('{version}', version || '');
                }
                color = cfg.blockedColor || '#dc2626';
            } else { // in_progress (default)
                icon = cfg.iconInProgress || '⏳';
                text = cfg.inProgressText || 'Mise à jour en cours...';
                color = cfg.textColor || '#111111';
            }

            var iconEl = document.createElement('span');
            iconEl.textContent = icon;
            iconEl.style.cssText = 'flex:0 0 auto;font-size:18px;line-height:1;';

            var textEl = document.createElement('span');
            textEl.textContent = text;
            textEl.style.cssText = 'flex:1 1 auto; min-width: 0;';
            if (color) textEl.style.color = color;

            var textRow = document.createElement('div');
            textRow.style.cssText = 'display:flex;align-items:center;gap:10px;width:100%;';
            textRow.appendChild(iconEl);
            textRow.appendChild(textEl);
            toast.appendChild(textRow);

            var btnContainer = document.createElement('div');
            btnContainer.style.cssText = 'display:flex;gap:8px;width:100%;justify-content:center;';

            if (kind === 'error' && cfg.cancelable) {
                var btn = document.createElement('button');
                btn.textContent = 'Réessayer';
                btn.style.cssText = 'flex:0 0 auto;padding:6px 10px;border:none;border-radius:6px;background:#dc2626;color:#fff;cursor:pointer;font-size:12px;font-family:inherit;';
                /** @sequence Relancer la vérification de mise à jour après erreur */
                btn.addEventListener('click', function () {
                    toast.style.opacity = '0';
                    chrome.runtime.sendMessage({ type: 'CHECK_UPDATE' }, function () { });
                });
                btnContainer.appendChild(btn);
            }

            if (kind === 'blocked') {
                var btnDownload = document.createElement('button');
                btnDownload.textContent = cfg.blockedButton || 'Télécharger';
                btnDownload.style.cssText = 'flex:0 0 auto;padding:6px 10px;border:none;border-radius:6px;background:#2563eb;color:#fff;cursor:pointer;font-size:12px;font-family:inherit;';
                /** @sequence Télécharger l'archive du nouveau socle */
                btnDownload.addEventListener('click', function () {
                    toast.style.opacity = '0';
                    chrome.runtime.sendMessage({ type: 'DOWNLOAD_SOCLE', version: version });
                });
                btnContainer.appendChild(btnDownload);

                var btnReleases = document.createElement('button');
                btnReleases.textContent = 'Voir les releases';
                btnReleases.style.cssText = 'flex:0 0 auto;padding:6px 10px;border:none;border-radius:6px;background:rgba(0,0,0,0.1);color:#111;cursor:pointer;font-size:12px;font-family:inherit;';
                /** @sequence Ouvrir la page des releases GitHub */
                btnReleases.addEventListener('click', function () {
                    toast.style.opacity = '0';
                    chrome.runtime.sendMessage({ type: 'OPEN_RELEASES_PAGE' });
                });
                btnContainer.appendChild(btnReleases);

                var btnInstructions = document.createElement('button');
                btnInstructions.textContent = 'Instructions';
                btnInstructions.style.cssText = btnReleases.style.cssText;
                /** @sequence Ouvrir les instructions d'installation */
                btnInstructions.addEventListener('click', function () {
                    toast.style.opacity = '0';
                    chrome.runtime.sendMessage({ type: 'OPEN_DOC_PAGE' });
                });
                btnContainer.appendChild(btnInstructions);
            }

            if (btnContainer.firstChild) {
                toast.appendChild(btnContainer);
            }

            // Bouton de fermeture (×) pour tous les statuts sauf 'success' (qui attend le rechargement)
            if (kind !== 'success') {
                var closeBtn = document.createElement('button');
                closeBtn.textContent = '×';
                closeBtn.title = 'Fermer';
                applyStyle(closeBtn, {
                    position: 'absolute',
                    top: '4px',
                    right: '4px',
                    padding: '0',
                    margin: '0',
                    width: '20px',
                    height: '20px',
                    border: 'none',
                    borderRadius: '4px',
                    background: 'rgba(0,0,0,0.08)',
                    color: '#555',
                    fontSize: '16px',
                    lineHeight: '1',
                    cursor: 'pointer',
                    fontFamily: 'inherit'
                });
                /** @sequence Fermer le toast de mise à jour */
                closeBtn.addEventListener('click', function () {
                    toast.style.opacity = '0';
                    setTimeout(function () {
                        if (toast.parentNode) toast.parentNode.removeChild(toast);
                    }, 180);
                });
                toast.appendChild(closeBtn);
            }
        }

        setKind(status);
    }

    /**
     * Affiche brièvement l'état de rechargement puis recharge la page courante.
     * Appelée uniquement lorsque le runtime en monde `MAIN` a confirmé l'absence de transaction active.
     *
     * @param {?string} version - Numéro de la nouvelle version sur le point d'être chargée.
     * @returns {void}
     */
    function performReload(version) {
        showToast('reloading', version, null);
        setTimeout(function () { window.location.reload(); }, 600);
    }

    // --- Event Forwarding (background -> bridge -> runtime) ---
    // The background uses chrome.tabs.sendMessage to forward events to the tab,
    // which arrives here via chrome.runtime.onMessage.

    chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
        if (!message) return false;

        // Afficher les notifications de statut de mise à jour poussées par le service worker
        if (message.action === UPDATE_STATUS_ACTION) {
            if (message.status === 'in_progress') {
                showToast('in_progress', message.version, null, message.rollbackDetected);
            } else if (message.status === 'error') {
                showToast('error', null, message.error);
            } else if (message.status === 'blocked') {
                showToast('blocked', message.version, null, message.rollbackDetected);
            } else if (message.status === 'success') {
                // New runtime is cached/registered. Show the "pending" toast and hand
                // the decision to the MAIN world, which reloads only at a safe point
                // (never mid-transaction) and then sends OUTIIIL_RELOAD_NOW back.
                // The toast will be dismissed when the runtime sends OUTIIIL_RUNTIME_READY.
                showToast('success', message.version, null, message.rollbackDetected);
                window.postMessage({
                    type: UPDATE_AVAILABLE_TYPE,
                    target: OUTIIIL_TARGET,
                    version: message.version
                }, ORIGIN);
            }
            return false;
        }

        if (!message.target) return false;
        if (message.target !== OUTIIIL_TARGET) return false;

        // Relayer les événements `chrome.*` reçus du background vers `window.browserAPI`
        if (message.type === EVENT_TYPE) {
            window.postMessage({
                type: EVENT_TYPE,
                target: OUTIIIL_TARGET,
                cbId: message.cbId,
                payload: message.payload
            }, ORIGIN);
            return false;
        }

        return false;
    });
})();
