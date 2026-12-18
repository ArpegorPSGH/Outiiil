/*
 * browserAPI.js
 * Abstraction layer placed at the top of the dynamic runtime (user script in MAIN world).
 * Provides window.browserAPI that proxies any chrome.* / browser.* call through
 * a generic RPC channel (window.postMessage -> bridge content script -> background).
 *
 * Message protocol:
 *   Request:  { type: 'OUTIIIL_RPC_REQUEST', target: 'outiiil', id, path, args }
 *   Response: { type: 'OUTIIIL_RPC_RESPONSE', target: 'outiiil', id, ok, result }
 *   Event:    { type: 'OUTIIIL_RPC_EVENT',   target: 'outiiil', cbId, payload }
 *   Ready:    { type: 'OUTIIIL_BRIDGE_READY', target: 'outiiil' }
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
     * Type de message émis par `browserAPI` pour demander l'exécution d'une API Chrome via le bridge.
     *
     * @type {string}
     * @const
     */
    const REQUEST_TYPE = 'OUTIIIL_RPC_REQUEST';

    /**
     * Type de message renvoyé par le bridge à l'issue d'un appel RPC.
     *
     * @type {string}
     * @const
     */
    const RESPONSE_TYPE = 'OUTIIIL_RPC_RESPONSE';

    /**
     * Type de message relayant un événement `chrome.*.on*` depuis le service worker.
     *
     * @type {string}
     * @const
     */
    const EVENT_TYPE = 'OUTIIIL_RPC_EVENT';

    /**
     * Type de message signalant que le script bridge (monde ISOLATED) est prêt à recevoir des requêtes.
     *
     * @type {string}
     * @const
     */
    const BRIDGE_READY_TYPE = 'OUTIIIL_BRIDGE_READY';

    /**
     * Type de message transmettant l'état `DEV_MODE` depuis le service worker via le bridge.
     *
     * @type {string}
     * @const
     */
    const DEV_MODE_TYPE = 'OUTIIIL_DEV_MODE';

    /**
     * Délai maximal d'attente (en ms) avant qu'un appel RPC sans réponse ne soit rejeté pour timeout.
     *
     * @type {number}
     * @const
     */
    const RPC_TIMEOUT_MS = 15000;

    /**
     * Compteur monotone servant à garantir l'unicité des identifiants de requêtes et d'écouteurs.
     *
     * @type {number}
     */
    let msgId = 0;

    /**
     * Table des requêtes RPC en attente de réponse, indexée par identifiant de requête.
     *
     * @type {Map<string, {resolve: Function, reject: Function, timeout: number, path: string}>}
     */
    const pendingRequests = new Map();

    /**
     * Table des callbacks d'événements Chrome enregistrés côté runtime, indexée par `cbId`.
     *
     * @type {Map<string, Function>}
     */
    const eventCallbacks = new Map();

    /**
     * Indique si le message `OUTIIIL_BRIDGE_READY` a déjà été reçu.
     *
     * @type {boolean}
     */
    let bridgeReady = false;

    /**
     * État `DEV_MODE` reçu du service worker (`false` par défaut).
     *
     * @type {boolean}
     */
    let devMode = false;

    /**
     * Indique si la réponse `OUTIIIL_DEV_MODE` a déjà été reçue.
     *
     * @type {boolean}
     */
    let devModeResolved = false;

    // --- Transport RPC et écouteurs ---

    /**
     * Génère un identifiant unique combinant l'horodatage en base 36 et un compteur incrémental.
     *
     * @returns {string} Identifiant unique de message RPC.
     */
    function nextId() {
        return Date.now().toString(36) + '_' + (msgId++);
    }

    /**
     * Détermine si un chemin d'API désigne un espace de noms événementiel Chrome (`chrome.*.on*`).
     *
     * @param {string} namespace - Chemin complet de la propriété (ex. `'tabs.onUpdated'`).
     * @returns {boolean} `true` si le dernier segment commence par `'on'`, sinon `false`.
     */
    function isEventNamespace(namespace) {
        const lastPart = namespace.split('.').pop();
        return Boolean(lastPart && lastPart.startsWith('on'));
    }

    /**
     * Traite les messages `window.postMessage` entrants envoyés par le bridge (monde ISOLATED).
     * Met à jour l'état de disponibilité du bridge/DEV_MODE, résout les promesses RPC en attente
     * et dispatche les événements Chrome vers les callbacks enregistrés.
     *
     * @param {MessageEvent} event - Événement `message` reçu sur `window`.
     * @returns {void}
     */
    function handleMessage(event) {
        const data = event.data;
        // Ignorer tout message qui n'est pas explicitement destiné au canal Outiiil
        if (!data || data.target !== OUTIIIL_TARGET) return;

        // Enregistrer l'initialisation du bridge et la configuration DEV_MODE dès leur réception
        if (data.type === BRIDGE_READY_TYPE) {
            bridgeReady = true;
        }

        if (data.type === DEV_MODE_TYPE) {
            devMode = data.devMode === true;
            devModeResolved = true;
            // Exposer également le mode dev dans le DOM pour les diagnostics et scripts sans accès direct à browserAPI
            document.documentElement.setAttribute('data-outiiil-dev-mode', devMode ? 'true' : 'false');
        }

        // Résoudre ou rejeter la requête RPC correspondante
        if (data.type === RESPONSE_TYPE) {
            const p = pendingRequests.get(data.id);
            if (!p) {
                console.warn('[Outiiil browserAPI] RPC response for unknown id:', data.id,
                    'bridgeReady=' + bridgeReady,
                    'pending=' + pendingRequests.size);
                return;
            }
            clearTimeout(p.timeout);
            pendingRequests.delete(data.id);
            if (data.ok) {
                p.resolve(data.result);
            } else {
                console.warn('[Outiiil browserAPI] RPC error:', data.path, data.error);
                var errMsg = data.error || ('RPC error: ' + data.path);
                var errObj = new Error(errMsg);
                try {
                    // Conserver la réponse brute pour faciliter le débogage côté appelant
                    errObj.rawResponse = data;
                } catch (e) { }
                p.reject(errObj);
            }
        }

        // Relayer les notifications d'événements Chrome vers le callback runtime associé
        if (data.type === EVENT_TYPE) {
            const cb = eventCallbacks.get(data.cbId);
            if (cb) cb(data.payload);
        }
    }

    /**
     * Active l'écoute des messages `window.postMessage` en provenance du bridge.
     *
     * @returns {void}
     */
    function start() {
        window.addEventListener('message', handleMessage);
    }

    /**
     * Envoie un appel RPC vers le service worker via le bridge et retourne une promesse résolue avec le résultat.
     *
     * @param {string|string[]} path - Chemin de l'API Chrome ciblée (ex. `'storage.local.get'`).
     * @param {Array} [args] - Arguments sérialisables passés à la méthode Chrome.
     * @returns {Promise<*>} Promesse résolue avec le résultat renvoyé par le service worker, ou rejetée en cas d'erreur/timeout.
     */
    function callApi(path, args) {
        const id = nextId();
        const fullPath = typeof path === 'string' ? path : path.join('.');

        return new Promise((resolve, reject) => {
            // Protéger contre les promesses bloquées si le bridge ou le service worker ne répond pas
            const timeout = setTimeout(() => {
                if (pendingRequests.has(id)) {
                    pendingRequests.delete(id);
                    reject(new Error('RPC timeout: ' + fullPath));
                }
            }, RPC_TIMEOUT_MS);

            pendingRequests.set(id, { resolve, reject, timeout, path: fullPath });

            window.postMessage({
                type: REQUEST_TYPE,
                target: OUTIIIL_TARGET,
                id: id,
                path: fullPath,
                args: args || []
            }, '*');
        });
    }

    /**
     * Enregistre un écouteur d'événement Chrome côté runtime et transmet son identifiant `cbId` au service worker.
     *
     * @param {string} path - Chemin complet se terminant par `.addListener`.
     * @param {Function} callback - Fonction appelée à chaque déclenchement de l'événement.
     * @returns {Promise<boolean>} Promesse résolue avec le statut d'enregistrement.
     */
    function registerEventListener(path, callback) {
        var parts = path.split('.');
        if (!isEventNamespace(parts.slice(0, -1).join('.'))) {
            return Promise.resolve(false);
        }
        var cbId = 'listener_' + nextId();
        eventCallbacks.set(cbId, callback);
        return callApi(path, [cbId]);
    }

    /**
     * Supprime un écouteur d'événement Chrome précédemment enregistré et notifie le service worker.
     *
     * @param {string} path - Chemin complet se terminant par `.removeListener`.
     * @param {Function} callback - Référence exacte du callback initialement enregistré.
     * @returns {Promise<*>} Promesse résolue à l'issue du désenregistrement, ou `false` si introuvable.
     */
    function unregisterEventListener(path, callback) {
        var cbId = null;
        for (var [id, cb] of eventCallbacks.entries()) {
            if (cb === callback) {
                cbId = id;
                eventCallbacks.delete(id);
                break;
            }
        }
        if (!cbId) return Promise.resolve(false);
        return callApi(path, [cbId]);
    }

    // --- Proxy dynamique browserAPI ---

    /**
     * Crée un proxy récursif transformant toute chaîne de propriétés (ex. `browserAPI.tabs.query(...)`)
     * en appel RPC vers le service worker, tout en exposant une interface compatible pour les événements `on*`.
     *
     * @param {string} path - Préfixe du chemin d'API accumulé jusque-là (chaîne vide à la racine).
     * @returns {Proxy} Proxy appelable représentant l'espace de noms ou la méthode Chrome ciblée.
     */
    function createProxy(path) {
        // Chaque niveau du proxy encapsule une fonction appelable pour permettre l'invocation directe à n'importe quelle profondeur
        function makeCallable(fullPath) {
            var fn = function () {
                var args = Array.prototype.slice.call(arguments);
                return callApi(fullPath, args);
            };
            fn._outiiilPath = fullPath;
            return fn;
        }

        var proxyHandler = {
            get: function (target, prop) {
                // Exclure 'then' et les propriétés spéciales/Symbol pour éviter qu'un `await` ou une inspection
                // JS ne prenne le proxy pour une Promise (thenable) ou ne déclenche un appel RPC involontaire.
                if (prop === 'then' || prop === Symbol.toPrimitive ||
                    prop === Symbol.toStringTag || prop === 'length' ||
                    prop === 'name' || prop === 'prototype' ||
                    prop === 'arguments' || prop === 'caller' || prop === '_outiiilPath') {
                    return undefined;
                }

                var propStr = String(prop);
                var newPath = path ? path + '.' + propStr : propStr;

                // Pour les espaces de noms événementiels (ex. webNavigation.onCompleted), exposer addListener/removeListener/hasListener
                if (isEventNamespace(newPath)) {
                    return {
                        addListener: function (callback) {
                            return registerEventListener(newPath + '.addListener', callback);
                        },
                        removeListener: function (callback) {
                            return unregisterEventListener(newPath + '.removeListener', callback);
                        },
                        hasListener: function () {
                            return callApi(newPath + '.hasListener', []);
                        }
                    };
                }

                // Pour les autres chemins, renvoyer un sous-proxy capturant le chemin complet accumulé
                return createProxy(newPath);
            }
        };

        return new Proxy(makeCallable(path), proxyHandler);
    }

    // --- Exposition globale et promesses de disponibilité ---

    /**
     * Proxy global exposant les API `chrome.*` / `browser.*` depuis le monde `MAIN` via RPC.
     *
     * @type {Object}
     * @global
     */
    window.browserAPI = createProxy('');

    /**
     * Point d'entrée RPC bas niveau exposé sur `browserAPI` pour les appels explicites par chemin.
     *
     * @type {function((string|string[]), Array=): Promise<*>}
     */
    window.browserAPI._callApi = callApi;

    /**
     * Promesse résolue dès que le bridge est signalé prêt (ou après un repli de 500 ms si déjà injecté/absent).
     *
     * @type {Promise<void>}
     */
    window.browserAPI._ready = new Promise(function (resolve) {
        if (bridgeReady) {
            resolve();
        } else {
            var handler = function (event) {
                if (event.data && event.data.type === BRIDGE_READY_TYPE && event.data.target === OUTIIIL_TARGET) {
                    resolve();
                    window.removeEventListener('message', handler);
                }
            };
            window.addEventListener('message', handler);
            // Repli de sécurité si OUTIIIL_BRIDGE_READY a été émis avant l'enregistrement du listener
            setTimeout(resolve, 500);
        }
    });

    /**
     * Promesse résolue avec le booléen `DEV_MODE` reçu du service worker (repli à `false` après 500 ms).
     *
     * @type {Promise<boolean>}
     */
    window.browserAPI._devModeReady = new Promise(function (resolve) {
        if (devModeResolved) {
            resolve(devMode);
        } else {
            var handler = function (event) {
                if (event.data && event.data.type === DEV_MODE_TYPE && event.data.target === OUTIIIL_TARGET) {
                    resolve(event.data.devMode === true);
                    window.removeEventListener('message', handler);
                }
            };
            window.addEventListener('message', handler);
            // Repli de sécurité pour ne pas bloquer le démarrage de main.js si le bridge ne répond pas
            setTimeout(function () { resolve(false); }, 500);
        }
    });

    // Démarrer l'écoute des messages RPC après la création des promesses de disponibilité
    start();
})();
