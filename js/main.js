/*
 * main.js
 * Point d'entrée principal du runtime Outiiil :
 *   - Surcharge AJAX (temporisation log-normale et réessais exponentiels)
 *   - Détermination de la version effective du runtime
 *   - Configuration des bibliothèques tierces (jQuery UI, Numeral, Moment, Highcharts, DataTables)
 *   - Initialisation du framework global, des gestionnaires, des boîtes du dock, des traceurs et du routage Page
 */

!async function () {
    // --- Initialisation jQuery et surcharge AJAX ---

    // Sauvegarder immédiatement la référence jQuery avant que les scripts de Fourmizzz ne puissent écraser $ après DOMContentLoaded.
    var $j = window.jQuery;

    /**
     * Référence jQuery isolée de l'extension, conservée avant l'exécution des scripts de la page.
     *
     * @type {Object}
     * @global
     */
    window.$j = $j;

    /**
     * Calcule un délai aléatoire (en ms) suivant une loi log-normale bornée via la méthode de Box-Muller,
     * afin de lisser la cadence des requêtes HTTP envoyées vers Fourmizzz.
     *
     * @returns {number} Délai borné entre `AJAX_DELAY_MIN_MS` et `AJAX_DELAY_MAX_MS`.
     */
    function getRandomAjaxDelay() {
        const u1 = Math.random() || 1e-10;
        const u2 = Math.random();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        const delay = Math.exp(Math.log(AJAX_DELAY_MEDIAN_MS) + AJAX_DELAY_SIGMA * z);
        return Math.min(AJAX_DELAY_MAX_MS, Math.max(AJAX_DELAY_MIN_MS, Math.round(delay)));
    }

    // Intercepter les appels $j.ajax pour appliquer le lissage temporel et des réessais automatiques en cas d'erreur réseau
    const originalAjax = $j.ajax.bind($j);
    $j.ajax = function (url, options) {
        let settings = typeof url === "object" ? $j.extend({}, url) : $j.extend({}, options, { url });
        const userSuccess = settings.success;
        const userError = settings.error;
        const userComplete = settings.complete;
        delete settings.success;
        delete settings.error;
        delete settings.complete;

        const deferred = $j.Deferred();

        // Exécute une tentative AJAX après temporisation, avec backoff exponentiel + jitter en cas d'échec
        function executeAttempt(attempt, delay) {
            setTimeout(() => {
                originalAjax(settings)
                    .done((data, textStatus, jqXHR) => {
                        if (userSuccess) userSuccess.call(settings.context || settings, data, textStatus, jqXHR);
                        if (userComplete) userComplete.call(settings.context || settings, jqXHR, textStatus);
                        deferred.resolveWith(settings.context || settings, [data, textStatus, jqXHR]);
                    })
                    .fail((jqXHR, textStatus, errorThrown) => {
                        if (attempt < AJAX_MAX_RETRIES) {
                            const retryDelay = AJAX_RETRY_BASE_DELAY_MS * Math.pow(2, attempt) + getRandomAjaxDelay();
                            executeAttempt(attempt + 1, retryDelay);
                        } else {
                            if (userError) userError.call(settings.context || settings, jqXHR, textStatus, errorThrown);
                            if (userComplete) userComplete.call(settings.context || settings, jqXHR, textStatus);
                            deferred.rejectWith(settings.context || settings, [jqXHR, textStatus, errorThrown]);
                        }
                    });
            }, delay);
        }

        executeAttempt(0, getRandomAjaxDelay());
        return deferred.promise();
    };

    // --- Attente du DOM et du runtime ---

    /**
     * Retourne une promesse résolue lorsque le DOM est prêt à être manipulé.
     * Nécessaire car l'userScript en monde `MAIN` s'exécute dès `document_start`.
     *
     * @returns {Promise<void>} Promesse résolue à `DOMContentLoaded` (ou immédiatement si déjà prêt).
     */
    function domReady() {
        if (document.readyState === 'loading') {
            return new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve));
        }
        return Promise.resolve();
    }

    await domReady();

    // Attendre la fin de runtime_init.js afin de récupérer window.VERSION issu du runtime dynamique
    if (window.__outiiil_runtime_init_promise) {
        try { await window.__outiiil_runtime_init_promise; } catch (e) { /* ignore */ }
    }

    // --- Détection de session et de version ---

    // N'exécuter l'extension que si l'utilisateur est authentifié sur Fourmizzz
    if ($j(".boite_connexion_titre:first").text() != "Connexion") {
        // Récupérer le mode d'exécution (dev vs prod) auprès du bridge avant de résoudre la version
        const isDevMode = (await (window.browserAPI && window.browserAPI._devModeReady ? window.browserAPI._devModeReady : Promise.resolve(false))) === true;
        let versionRetenue = null;

        // Préserver window.VERSION si runtime_init.js l'a déjà résolue depuis le runtime dynamique
        if (window.VERSION) {
            versionRetenue = window.VERSION;
            console.log('[Outiiil Main] Version already set by runtime_init:', versionRetenue);
        } else if (isDevMode) {
            console.log('[Outiiil Main] DEV_MODE: reading version from manifest.json');
            try {
                const manifestURL = Utils.getExtensionURL('manifest.json');
                const manifestResponse = await fetch(manifestURL);
                if (manifestResponse.ok) {
                    const manifest = await manifestResponse.json();
                    /**
                     * Contenu du `manifest.json` de l'extension chargé localement.
                     *
                     * @type {Object}
                     * @global
                     */
                    window.manifest = manifest;
                    versionRetenue = manifest.version || versionRetenue;
                }
            } catch (e) {
                console.warn('[Outiiil Main] manifest.json fetch failed:', e);
            }
        } else {
            console.log('[Outiiil Main] PROD_MODE: version not set by runtime_init, using manifest.json');
            // En production, dist/version.json n'est pas empaqueté dans le zip socle ;
            // en cas d'échec de RUNTIME_INFO, on se replie sur manifest.json local (sans appel réseau).
            try {
                const manifestURL = Utils.getExtensionURL('manifest.json');
                const manifestResponse = await fetch(manifestURL);
                if (manifestResponse.ok) {
                    const manifest = await manifestResponse.json();
                    window.manifest = manifest;
                    versionRetenue = manifest.version || versionRetenue;
                    console.log('[Outiiil Main] Version from manifest.json:', versionRetenue);
                }
            } catch (e) {
                console.warn('[Outiiil Main] manifest.json fetch failed:', e);
            }
        }
        if (!versionRetenue) {
            console.error('[Outiiil Main] No version could be determined, defaulting to 1.0.0');
            versionRetenue = "1.0.0";
        }

        /**
         * Version effective du runtime Outiiil utilisée pour les vérifications de compatibilité.
         *
         * @type {string}
         * @global
         */
        window.VERSION = versionRetenue;
        console.log('[Outiiil Main] Final version:', window.VERSION, 'isDevMode=' + isDevMode);

        // --- Configuration des bibliothèques tierces ---

        // Injecter le thème jQuery UI Humanity et configurer la localisation française des bibliothèques
        $j("head").append("<link rel='stylesheet' href='https://code.jquery.com/ui/1.12.1/themes/humanity/jquery-ui.min.css'/>");
        numeral.locale("fr");
        moment.locale("fr");
        Highcharts.setOptions({ lang: { months: MOIS_FR, shortMonths: MOIS_RAC_FR, weekdays: JOUR_FR, decimalPoint: ',', thousandsSep: ' ' } });

        // Déclarer les types de tri personnalisés et la langue française par défaut pour DataTables
        try {
            $j.fn.dataTable.ext.type.order["quantite-grade-pre"] = (d) => { return d ? parseInt(d.replace(/\s/g, '')) : 0; };
            $j.fn.dataTable.ext.type.order["moment-D MMM YYYY-pre"] = (d) => { return d ? moment(d.replace('.', ''), "D MMM YYYY", "fr", true).unix() : 0; };
            $j.fn.dataTable.ext.type.order["moment-D MMM [à] HH[h]mm-pre"] = (d) => { return d ? moment(d.replace('.', ''), "D MMM [à] HH[h]mm", "fr", true).unix() : 0; };
            $j.fn.dataTable.ext.type.order["time-unformat-pre"] = (d) => { return d ? Utils.timeToInt(d) : 0; };

            $j.extend(true, $j.fn.dataTable.defaults, {
                bInfo: false,
                bAutoWidth: false,
                responsive: true,
                language: {
                    zeroRecords: "Aucun résultat trouvé",
                    info: "Page _PAGE_ de _PAGES_",
                    infoEmpty: "Aucun enregistrement disponible",
                    infoFiltered: "(filtré de _MAX_ enregistrements au total)",
                    search: "Rechercher : ",
                    paginate: {
                        first: "Premier",
                        last: "Dernier",
                        next: "Suivant",
                        previous: "Précédent"
                    },
                    buttons: {
                        colvis: "Colonnes",
                        copy: "Copier",
                        csv: "CSV",
                        excel: "Excel",
                        pdf: "PDF",
                        print: "Imprimer"
                    }
                }
            });
        } catch (e) {
            console.warn('[Outiiil] DataTables initialization skipped:', e.message);
        }

        // --- Initialisation applicative ---

        // Découvrir les classes et préparer les caches globaux avant d'instrumenter ou d'instancier le framework
        await initialiserFrameworkGlobal();

        /**
         * Instance globale du système de journalisation et d'instrumentation des classes du framework.
         *
         * @type {Logger}
         * @global
         */
        window.logger = new Logger();
        await logger.instrumenterClassesFramework();

        /**
         * Gestionnaire global de découverte, synchronisation et cache des sections du forum.
         *
         * @type {GestionnaireSections}
         * @global
         */
        window.gestionnaireSections = new GestionnaireSections();

        /**
         * Gestionnaire global de suivi des versions minimales requises par l'alliance.
         *
         * @type {GestionnaireVersions}
         * @global
         */
        window.gestionnaireVersions = new GestionnaireVersions();

        console.log("Sections requises découvertes :", sectionsRequises);

        /**
         * Préférences locales de l'utilisateur stockées dans le navigateur.
         *
         * @type {ProfilUtilisateur}
         * @global
         */
        window.monProfilUtilisateur = new ProfilUtilisateur();
        await monProfilUtilisateur.getParametre();

        /**
         * Instance `Joueur` représentant le compte Fourmizzz actuellement connecté.
         *
         * @type {Joueur}
         * @global
         */
        window.monProfilJoueur = new Joueur();

        // Charger le profil joueur courant, puis afficher l'interface globale et exécuter la page active
        await monProfilJoueur.chargerJoueurCourant().then(async (isLoaded) => {
            try {
                if (!isLoaded) {
                    console.error("Impossible de charger les données du joueur courant. Les outils ne seront pas affichés.");
                    return;
                }
                console.log('monProfilJoueur: ', monProfilJoueur);

                await gestionnaireSections.chargerSections();

                /**
                 * Gestionnaire global des droits Outiiil et Fourmizzz pour l'alliance courante.
                 *
                 * @type {GestionnaireDroits}
                 * @global
                 */
                window.gestionnaireDroits = new GestionnaireDroits();

                // Afficher le dock principal et les boîtes persistantes (Compte+, Radar)
                let boite = new Dock();
                await boite.afficher();

                /**
                 * Boîte flottante affichant le résumé Compte+ (constructions, recherches, pontes, attaques).
                 *
                 * @type {BoiteComptePlus}
                 * @global
                 */
                window.boiteComptePlus = new BoiteComptePlus();
                await boiteComptePlus.afficher();

                /**
                 * Boîte flottante de suivi des cibles du radar.
                 *
                 * @type {BoiteRadar}
                 * @global
                 */
                window.boiteRadar = new BoiteRadar();
                await boiteRadar.afficher();

                // Démarrer les traceurs en arrière-plan si la clé de traceur est configurée
                if (monProfilUtilisateur.parametre["cleTraceur"].valeur) {
                    let traceur1 = new TraceurJoueur(monProfilUtilisateur.parametre["etatTraceurJoueur"].valeur, monProfilUtilisateur.parametre["intervalleTraceurJoueur"].valeur, monProfilUtilisateur.parametre["nbPageTraceurJoueur"].valeur);
                    traceur1.tracer();
                    let traceur2 = new TraceurAlliance(monProfilUtilisateur.parametre["etatTraceurAlliance"].valeur, monProfilUtilisateur.parametre["intervalleTraceurAlliance"].valeur);
                    traceur2.tracer();
                }

                // Instancier et initialiser la classe Page correspondant à l'URL courante
                let page = new Page();
                if (page) {
                    console.log(`Page détectée : ${page.constructor.name}`);
                    await page.init();
                } else {
                    console.log("Aucune classe de page correspondante trouvée pour cette URL.");
                }
            } catch (e) {
                console.error("Erreur dans le main :", e);
                throw e;
            }
        });
    }
}();

// --- Initialisation globale du framework ---

/**
 * Initialise les composants centraux du framework d'alliance :
 * registre des classes découvertes, caches globaux, ensemble des sections requises
 * et état global de transaction.
 * Conçue pour être appelée au démarrage de l'extension ou pour réparer un état global corrompu.
 *
 * @async
 * @returns {Promise<void>}
 */
async function initialiserFrameworkGlobal() {

    /**
     * Registre global classant les constructeurs découverts par héritage (`ObjetForum`, `FonctionnaliteAlliance`, `Page`).
     *
     * @type {{ObjetForum: Map<string, Function>, FonctionnaliteAlliance: Map<string, Function>, Page: Map<string, Function>}}
     * @global
     */
    window.registreClasses = {
        FonctionnaliteAlliance: new Map(),
        ObjetForum: new Map(),
        Page: new Map()
    };

    const classesMap = await Utils.decouvrirClasses();

    // Répartir chaque classe enregistrée dans sa catégorie de registre selon son prototype
    for (const [key, ClassConstructor] of classesMap.entries()) {
        try {
            if (ClassConstructor.prototype instanceof ObjetForum) {
                registreClasses.ObjetForum.set(key, ClassConstructor);
            } else if (ClassConstructor.prototype instanceof FonctionnaliteAlliance) {
                registreClasses.FonctionnaliteAlliance.set(key, ClassConstructor);
            } else if (ClassConstructor.prototype instanceof Page) {
                registreClasses.Page.set(key, ClassConstructor);
            }
        } catch (error) {
            // Ignorer les entrées non constructibles ou sans prototype standard
        }
    }

    console.log("Registre des classes 'ObjetForum':", registreClasses.ObjetForum);
    console.log("Registre des classes 'FonctionnaliteAlliance':", registreClasses.FonctionnaliteAlliance);
    console.log("Registre des classes 'Page':", registreClasses.Page);

    /**
     * Cache des graphes de dépendances d'objets forum analysés par AST pour les fonctionnalités.
     *
     * @type {Map<string, *>}
     * @global
     */
    window.dependancesObjetForumsCache = new Map();

    /**
     * Cache des appels de chargement `chargerObjetsForum` détectés statiquement par classe.
     *
     * @type {Map<string, *>}
     * @global
     */
    window.appelsChargementCache = new Map();

    /**
     * Cache mémoire des instances d'`ObjetForum` chargées durant la session de page.
     *
     * @type {Map<string, *>}
     * @global
     */
    window.objetForumsCache = new Map();

    /**
     * Cache des sections de forum déjà lues (métadonnées et sujets associés).
     *
     * @type {Map<string, *>}
     * @global
     */
    window.sectionsEnCache = new Map();

    // Collecter l'ensemble des sections requises depuis LOCATION_HISTORY de chaque ObjetForum
    // en retenant, en cas de partage d'une même section, la visibilité la plus restrictive.
    const sectionsMap = new Map();

    registreClasses.ObjetForum.forEach(ClasseObjetForum => {
        if (Array.isArray(ClasseObjetForum.LOCATION_HISTORY) && ClasseObjetForum.LOCATION_HISTORY.length > 0) {
            const classSections = new Map();
            const lastLieu = ClasseObjetForum.getLastLocation();
            const lastSectionName = lastLieu.section;

            ClasseObjetForum.LOCATION_HISTORY.forEach((lieu, index) => {
                if (lieu.section) {
                    const isMostRecentForSection = ClasseObjetForum.LOCATION_HISTORY.map(l => l.section).lastIndexOf(lieu.section) === index;
                    if (isMostRecentForSection) {
                        classSections.set(lieu.section, {
                            visibilite: lieu.visibilite || 'caché',
                            estDerniere: lieu.section === lastSectionName
                        });
                    }
                }
            });

            classSections.forEach((info, nom) => {
                if (sectionsMap.has(nom)) {
                    const existing = sectionsMap.get(nom);
                    const resolvedVisibilite = GestionnaireSections.getPlusRestrictif(existing.visibilite, info.visibilite);
                    const resolvedEstDerniere = existing.estDerniere || info.estDerniere;
                    sectionsMap.set(nom, {
                        nom: nom,
                        visibilite: resolvedVisibilite,
                        estDerniere: resolvedEstDerniere
                    });
                } else {
                    sectionsMap.set(nom, {
                        nom: nom,
                        visibilite: info.visibilite,
                        estDerniere: info.estDerniere
                    });
                }
            });
        }
    });

    /**
     * Ensemble global des sections forum nécessaires au fonctionnement de l'extension.
     *
     * @type {Set<{nom: string, visibilite: string, estDerniere: boolean}>}
     * @global
     */
    window.sectionsRequises = new Set(sectionsMap.values());

    /**
     * Transaction forum actuellement active (`null` lorsqu'aucune transaction n'est en cours).
     *
     * @type {?Transaction}
     * @global
     */
    window.transaction = null;
}
