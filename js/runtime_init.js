/*
 * runtime_init.js
 * Code d'initialisation du runtime dynamique (user script dans le monde MAIN).
 * Gère :
 *   - L'attente de la disponibilité de browserAPI
 *   - Le chargement des images mises en cache dans chrome.storage.local via browserAPI
 *   - La publication de window.OUTIIIL_DYNAMIC_IMAGES avec des Blob URLs
 *   - L'exposition de la version de l'extension sur window.VERSION
 *
 * Ce fichier est préfixé au bundle du runtime avant la logique métier du jeu.
 */

(function () {
    'use strict';

    // --- Configuration ---

    /**
     * Clé de stockage local contenant la map des images mises en cache (chemin -> data URL).
     *
     * @type {string}
     * @const
     */
    const STORAGE_KEY_IMAGES = 'outiiil_cached_images';

    /**
     * Clé de stockage local contenant la version du runtime actuellement enregistrée.
     *
     * @type {string}
     * @const
     */
    const STORAGE_KEY_VERSION = 'outiiil_runtime_version';

    /**
     * Configuration visuelle et textuelle du toast de mise à jour poussée au bridge (monde ISOLATED).
     * Le bridge applique des valeurs de repli intégrées pour tout champ omis.
     *
     * @type {Object}
     * @const
     */
    const TOAST_CONFIG = {
        title: 'Outiiil',
        inProgressText: 'Mise à jour Outiiil en cours...',
        successText: 'Mise à jour v{version} disponible — application imminente.',
        errorText: 'Mise à jour échouée : {error}',
        reloadingText: 'Rechargement de la page...',
        blockedText: 'Mise à jour bloquée : le socle de l\'extension a changé. ' +
            'Réinstallez Outiiil v{version} depuis les releases GitHub.',
        rollbackText: 'Un rollback a été effectué sur le serveur. ' +
            'Téléchargez la dernière release pour rétablir le fonctionnement.',
        rollbackSuccessText: 'Rollback v{version} appliqué — rechargement imminent.',
        position: 'top-right',
        zIndex: 2147483646,
        maxWidth: '360px',
        minWidth: '240px',
        delayBeforeReload: 2500,
        cancelable: true,
        textColor: '#111111',
        radius: '10px',
        shadow: '0 8px 24px rgba(0,0,0,0.28)',
        background: 'rgba(255,255,255,0.95)',
        iconInProgress: '⏳',
        iconSuccess: '✅',
        iconError: '⚠️',
        iconBlocked: '⚠️',
        successColor: '#16a34a',
        errorColor: '#dc2626',
        blockedColor: '#dc2626',
        blockedButton: 'Télécharger',
        reloadingTextColor: '#8a6d1a',
        reloadingBackground: 'rgba(255,247,214,0.97)'
    };

    /**
     * Envoie la configuration du toast de mise à jour au bridge via `window.postMessage`.
     *
     * @returns {void}
     */
    function sendToastConfig() {
        try {
            window.postMessage({
                type: 'OUTIIIL_TOAST_CONFIG',
                target: 'outiiil',
                config: TOAST_CONFIG
            }, '*');
        } catch (e) {
            console.warn('[Outiiil] Failed to send toast config to bridge:', e);
        }
    }

    // --- Coordination du rechargement (préservation des transactions en cours) ---

    // Seul le monde MAIN sait si une Transaction est en cours. Transaction.js
    // publie `window.__outiiilTransactionActive` et émet `outiiil:transaction:end`
    // lorsqu'il n'en reste plus aucune. On planifie donc le rechargement de la page
    // uniquement à un point sûr, et on demande au bridge (monde ISOLATED) de l'exécuter
    // via OUTIIIL_RELOAD_NOW. Si un rechargement est refusé (beforeunload), la mise à jour
    // est déjà en cache en arrière-plan et s'appliquera à la navigation suivante.

    /**
     * Version de mise à jour en attente d'application par rechargement de la page.
     *
     * @type {?string}
     */
    let versionMiseAJourEnAttente = null;

    /**
     * Version pour laquelle une demande de rechargement (`OUTIIIL_RELOAD_NOW`) a déjà été envoyée au bridge.
     *
     * @type {?string}
     */
    let rechargementDemandePour = null;

    /**
     * Demande au bridge d'afficher le toast signalant qu'une mise à jour est prête à être appliquée.
     *
     * @param {string} version - Numéro de la nouvelle version disponible.
     * @returns {void}
     */
    function afficherMiseAJourDisponibleBridge(version) {
        try {
            window.postMessage({ type: 'OUTIIIL_SHOW_PENDING', target: 'outiiil', version: version }, '*');
        } catch (e) {
            console.warn('[Outiiil] Failed to notify bridge (show pending):', e);
        }
    }

    /**
     * Demande au bridge de déclencher le rechargement réel de l'onglet pour activer la nouvelle version.
     *
     * @param {string} version - Numéro de la version en attente d'activation.
     * @returns {void}
     */
    function demanderRechargementBridge(version) {
        try {
            window.postMessage({ type: 'OUTIIIL_RELOAD_NOW', target: 'outiiil', version: version }, '*');
        } catch (e) {
            console.warn('[Outiiil] Failed to notify bridge (reload now):', e);
        }
    }

    /**
     * Déclenche le rechargement de la page uniquement lorsqu'aucune transaction Outiiil n'est active.
     * Évite d'interrompre une écriture multi-étapes sur le forum en cours d'exécution.
     *
     * @returns {void}
     */
    function rechargerAuPointSur() {
        if (!versionMiseAJourEnAttente) return;
        // Différer le rechargement tant qu'une transaction forum est en cours
        if (window.__outiiilTransactionActive) {
            return;
        }
        // Éviter d'envoyer plusieurs ordres de rechargement pour la même version
        if (rechargementDemandePour === versionMiseAJourEnAttente) return;
        rechargementDemandePour = versionMiseAJourEnAttente;
        demanderRechargementBridge(versionMiseAJourEnAttente);
    }

    /**
     * Enregistre une nouvelle version disponible et tente un rechargement immédiat si aucun traitement critique n'est actif.
     *
     * @param {string} version - Numéro de la version disponible.
     * @returns {void}
     */
    function miseAJourDisponible(version) {
        if (!version || versionMiseAJourEnAttente === version) return;
        versionMiseAJourEnAttente = version;
        rechargementDemandePour = null;
        afficherMiseAJourDisponibleBridge(version);
        rechargerAuPointSur();
    }

    // Écouter les notifications de mise à jour relayées par le bridge depuis le service worker
    window.addEventListener('message', function (event) {
        const data = event.data;
        if (!data || typeof data !== 'object' || data.target !== 'outiiil') return;
        if (data.type === 'OUTIIIL_UPDATE_AVAILABLE') {
            miseAJourDisponible(data.version);
        }
    });

    // Reprendre le rechargement différé dès la fin de la dernière transaction active
    window.addEventListener('outiiil:transaction:end', rechargerAuPointSur);

    // --- Cache d'images et utilitaires RPC ---

    /**
     * Déduit le type MIME d'une image à partir de l'extension de son chemin relatif.
     *
     * @param {string} path - Chemin relatif du fichier image.
     * @returns {string} Type MIME correspondant (`image/gif`, `image/jpeg`, `image/svg+xml` ou `image/png`).
     */
    function getMimeType(path) {
        var lower = path.toLowerCase();
        if (lower.endsWith('.gif')) return 'image/gif';
        if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
        if (lower.endsWith('.svg')) return 'image/svg+xml';
        return 'image/png';
    }

    /**
     * Exécute un appel RPC avec réessais progressifs pour absorber le réveil initial du service worker.
     *
     * @async
     * @param {function(): Promise<*>} fn - Fonction retournant la promesse de l'appel RPC à exécuter.
     * @param {number} [maxRetries=5] - Nombre maximal de tentatives supplémentaires après l'essai initial.
     * @param {number} [delayMs=500] - Délai de base en millisecondes multiplié par le numéro de tentative.
     * @returns {Promise<*>} Résultat résolu de l'appel RPC.
     * @throws {Error} Dernière erreur rencontrée si toutes les tentatives échouent.
     */
    async function rpcWithRetry(fn, maxRetries, delayMs) {
        maxRetries = maxRetries || 5;
        delayMs = delayMs || 500;
        var lastError = null;
        for (var attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                var result = await fn();
                return result;
            } catch (e) {
                lastError = e;
                if (attempt < maxRetries) {
                    // Attente linéaire croissante pour laisser le temps au service worker MV3 de démarrer
                    var waitMs = delayMs * (attempt + 1);
                    await new Promise(function (r) { setTimeout(r, waitMs); });
                }
            }
        }
        throw lastError;
    }

    /**
     * Charge les images mises en cache dans `chrome.storage.local` et génère des Blob URLs
     * exposées sur `window.OUTIIIL_DYNAMIC_IMAGES` pour contourner les restrictions CSP/extension en production.
     *
     * @async
     * @returns {Promise<void>}
     */
    async function applyImagesFromCache() {
        try {
            var cached = await rpcWithRetry(function () {
                return window.browserAPI.storage.local.get([STORAGE_KEY_IMAGES]);
            });
            var images = cached[STORAGE_KEY_IMAGES];
            if (!images || Object.keys(images).length === 0) {
                return;
            }

            // Convertir chaque data URL base64 en Blob URL afin de disposer d'URLs locales rapides pour le DOM
            var blobs = {};
            for (var [path, dataUrl] of Object.entries(images)) {
                try {
                    var mime = getMimeType(path);
                    var octets = Uint8Array.from(atob(dataUrl.split(',')[1]), c => c.charCodeAt(0));
                    blobs[path] = URL.createObjectURL(new Blob([octets], { type: mime }));
                } catch (e) {
                    console.warn('[Outiiil] Image cache error for:', path, e);
                }
            }
            window.OUTIIIL_DYNAMIC_IMAGES = blobs;
        } catch (e) {
            console.warn('[Outiiil] Failed to load cached images:', e.message);
        }
    }

    // --- Initialisation du runtime ---

    /**
     * Orchestre l'initialisation précoce du runtime dynamique : envoi de la configuration toast,
     * attente du bridge, chargement du cache d'images, vérification de mise à jour et détermination de `window.VERSION`.
     *
     * @async
     * @returns {Promise<void>}
     */
    async function initRuntime() {
        // Envoyer la configuration du toast au bridge dès le départ, avant qu'un statut
        // n'arrive, afin que le bridge puisse afficher les mises à jour avec le style prévu.
        sendToastConfig();

        // Attendre que le canal RPC avec le bridge soit prêt avant d'interroger le stockage ou le background
        try {
            await window.browserAPI._ready;
        } catch (e) {
            console.warn('[Outiiil] Browser API not ready, continuing with limited functionality:', e);
        }

        // Peupler window.OUTIIIL_DYNAMIC_IMAGES avant l'exécution des classes UI
        await applyImagesFromCache();

        // Déclencher une vérification de mise à jour afin de réveiller le service worker et
        // récupérer la dernière version du runtime en cache. La `version` retournée correspond
        // au runtime le plus récent détenu par le background (fraîchement téléchargé ou déjà mis en cache).
        var availableVersion = null;
        var blocked = false;
        try {
            var updateResult = await rpcWithRetry(function () {
                return window.browserAPI.runtime.sendMessage({ type: 'CHECK_UPDATE' });
            }, 3, 1000);
            console.log('[Outiiil Runtime] CHECK_UPDATE result:', JSON.stringify(updateResult));
            availableVersion = updateResult && updateResult.version;
            blocked = !!(updateResult && updateResult.blocked);
            if (blocked) {
                console.log('[Outiiil Runtime] Runtime blocked by background' +
                    (updateResult && updateResult.rollbackDetected ? ' (rollback detected)' : '') +
                    '. The user script has been unregistered; the bridge will show a toast. ' +
                    'No auto-reload will be triggered.');
            }
        } catch (e) {
            console.warn('[Outiiil Runtime] CHECK_UPDATE failed:', e);
        }

        // Version propre du runtime en cours d'exécution, injectée dans dist/runtime.js lors du build.
        // On la compare à la version disponible pour savoir si la page exécute un code périmé
        // (et non à la version du manifest, qui reste figée sur le socle installé et bouclerait à l'infini).
        var runningVersion = window.__OUTIIIL_RUNTIME_VERSION;
        console.log('[Outiiil Runtime] running=' + runningVersion + ' available=' + availableVersion);

        // Si le runtime en cours correspond à la version disponible, tout est à jour.
        // S'ils diffèrent, soit la page exécute du code périmé, soit le background vient juste
        // d'enregistrer ce runtime (ex. après réinstallation du socle) : on vérifie la version stockée.
        // Ignorer ce contrôle si le background a bloqué le runtime (incompatibilité de socle / rollback) :
        // le user script est désenregistré et le bridge affiche le toast de blocage sans rechargement.
        if (!blocked && runningVersion && availableVersion && runningVersion !== availableVersion) {
            // Vérifier si le background vient d'enregistrer exactement cette version du runtime.
            // Si la version stockée correspond à la version exécutée, le background signale simplement
            // la dernière version disponible du registre lors d'une réinstallation du socle.
            var storedVersion = null;
            try {
                var storedResult = await rpcWithRetry(function () {
                    return window.browserAPI.storage.local.get([STORAGE_KEY_VERSION]);
                });
                storedVersion = storedResult[STORAGE_KEY_VERSION];
            } catch (e) {
                console.warn('[Outiiil Runtime] Failed to read stored version:', e);
            }

            // Ne déclencher un rechargement que si la version stockée diffère à la fois de la version
            // exécutée et de la version disponible, signe que le runtime actif est réellement périmé.
            if (storedVersion && storedVersion === runningVersion) {
                console.log('[Outiiil Runtime] Running version matches stored version ' +
                    '(stored=' + storedVersion + '), background reports newer available=' +
                    availableVersion + '. Proceeding with current runtime.');
            } else {
                // La page exécute un runtime périmé alors qu'une version plus récente est disponible :
                // planifier le rechargement à un point sûr (jamais en pleine transaction).
                console.log('[Outiiil Runtime] Running ' + runningVersion +
                    ' differs from available ' + availableVersion + ' -> update pending, will reload at a safe point');
                miseAJourDisponible(availableVersion);
                return;
            }
        }

        // Exposer la version disponible courante pour la logique du jeu.
        // En cas de blocage (ex. rollback avec socle incompatible), ne pas exposer la version
        // rollbackée afin de ne pas masquer la version réellement exécutée.
        if (!blocked && availableVersion) {
            window.VERSION = availableVersion;
            console.log('[Outiiil Runtime] window.VERSION = ' + window.VERSION);
        }

        // Repli : lire la version depuis le background ou le stockage si la vérification ci-dessus
        // n'en a pas fourni (ex. échec RPC transitoire).
        if (!window.VERSION) {
            try {
                var info = await rpcWithRetry(function () {
                    return window.browserAPI.runtime.sendMessage({ type: 'RUNTIME_INFO' });
                });
                if (info && info.result && info.result.version) {
                    window.VERSION = info.result.version;
                    console.log('[Outiiil Runtime] Version from RUNTIME_INFO: ' + window.VERSION);
                }
            } catch (e) {
                console.warn('[Outiiil Runtime] RUNTIME_INFO failed:', e);
                try {
                    var stored = await rpcWithRetry(function () {
                        return window.browserAPI.storage.local.get([STORAGE_KEY_VERSION]);
                    });
                    if (stored[STORAGE_KEY_VERSION]) {
                        window.VERSION = stored[STORAGE_KEY_VERSION];
                        console.log('[Outiiil Runtime] Version from storage: ' + window.VERSION);
                    }
                } catch (e2) {
                    // Ignorer : main.js applique son propre repli via manifest.json
                }
            }
        }
    }

    /**
     * Promesse globale d'initialisation du runtime dynamique, attendue par `main.js`
     * avant de lire `window.VERSION` et d'initialiser les outils.
     *
     * @type {Promise<void>}
     * @global
     */
    window.__outiiil_runtime_init_promise = initRuntime().then(function () {
        // Notifier le bridge que l'initialisation est terminée pour fermer un éventuel toast de succès en attente.
        try {
            window.postMessage({
                type: 'OUTIIIL_RUNTIME_READY',
                target: 'outiiil',
                version: window.VERSION
            }, '*');
        } catch (e) {
            console.warn('[Outiiil] Failed to notify bridge of runtime readiness:', e);
        }
    });
})();
