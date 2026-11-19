/*
 * main.js
 * Hraesvelg
 **********************************************************************/

/**
* Classe principale du projet : appelle les classes en fonction de la route.
*
* @class Main
*/
!async function () {
    // Save jQuery reference immediately (before page scripts can overwrite $ after DOMContentLoaded)
    var $j = window.jQuery;
    window.$j = $j;

    function getRandomAjaxDelay() {
        const u1 = Math.random() || 1e-10;
        const u2 = Math.random();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        const delay = Math.exp(Math.log(AJAX_DELAY_MEDIAN_MS) + AJAX_DELAY_SIGMA * z);
        return Math.min(AJAX_DELAY_MAX_MS, Math.max(AJAX_DELAY_MIN_MS, Math.round(delay)));
    }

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

    // Ensure the DOM is ready before running game logic
    // In userScript world: MAIN, the script runs at document_start before DOM is ready
    function domReady() {
        if (document.readyState === 'loading') {
            return new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve));
        }
        return Promise.resolve();
    }

    await domReady();

    // Wait for runtime_init.js to finish (it sets window.VERSION from the dynamic
    // runtime version, which can be newer than the installed extension manifest).
    if (window.__outiiil_runtime_init_promise) {
        try { await window.__outiiil_runtime_init_promise; } catch (e) { /* ignore */ }
    }

    // si l'utilisateur est identifié
    if ($j(".boite_connexion_titre:first").text() != "Connexion") {
        // Wait for dev mode info from bridge before proceeding
        const isDevMode = (await (window.browserAPI && window.browserAPI._devModeReady ? window.browserAPI._devModeReady : Promise.resolve(false))) === true;
        let versionRetenue = null;

        // runtime_init.js may have already set window.VERSION from the dynamic runtime
        // (RUNTIME_INFO / storage). That is the version actually loaded, which can be
        // newer than the installed extension manifest — preserve it.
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
                    window.manifest = manifest;
                    versionRetenue = manifest.version || versionRetenue;
                }
            } catch (e) {
                console.warn('[Outiiil Main] manifest.json fetch failed:', e);
            }
        } else {
            console.log('[Outiiil Main] PROD_MODE: version not set by runtime_init, using manifest.json');
            // In PROD mode, dist/version.json is NOT packaged in the extension zip
            // (only manifest.json, js/, icons/ are). The runtime + version.json are
            // served from GitHub Pages and cached in chrome.storage.local by the
            // service worker (background.js). runtime_init.js already tried to read
            // the cached version via RUNTIME_INFO RPC. If that failed, fall back to
            // the installed extension manifest version, which is always available
            // locally and never requires a network fetch.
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
        window.VERSION = versionRetenue;
        console.log('[Outiiil Main] Final version:', window.VERSION, 'isDevMode=' + isDevMode);

        // Modification du theme jquery humanity
        $j("head").append("<link rel='stylesheet' href='https://code.jquery.com/ui/1.12.1/themes/humanity/jquery-ui.min.css'/>");
        // Chargement du language francais
        numeral.locale("fr");
        moment.locale("fr");

        Highcharts.setOptions({ lang: { months: MOIS_FR, shortMonths: MOIS_RAC_FR, weekdays: JOUR_FR, decimalPoint: ',', thousandsSep: ' ' } });
        // Ajout du tri pour les nombres
        try {
            $j.fn.dataTable.ext.type.order["quantite-grade-pre"] = (d) => { return d ? parseInt(d.replace(/\s/g, '')) : 0; };
            $j.fn.dataTable.ext.type.order["moment-D MMM YYYY-pre"] = (d) => { return d ? moment(d.replace('.', ''), "D MMM YYYY", "fr", true).unix() : 0; };
            $j.fn.dataTable.ext.type.order["moment-D MMM [à] HH[h]mm-pre"] = (d) => { return d ? moment(d.replace('.', ''), "D MMM [à] HH[h]mm", "fr", true).unix() : 0; };
            $j.fn.dataTable.ext.type.order["time-unformat-pre"] = (d) => { return d ? Utils.timeToInt(d) : 0; };

            // Configuration globale de DataTables (Français)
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

        await initialiserFrameworkGlobal(); // Ensure framework is initialized before anything else

        window.logger = new Logger();
        await logger.instrumenterClassesFramework();

        // Charger et synchroniser les sections
        window.gestionnaireSections = new GestionnaireSections();

        window.gestionnaireVersions = new GestionnaireVersions();

        console.log("Sections requises découvertes :", sectionsRequises);

        // Initialisation du profil du joueur en cours
        window.monProfilUtilisateur = new ProfilUtilisateur();
        // chargement des parametre
        await monProfilUtilisateur.getParametre();

        window.monProfilJoueur = new Joueur()

        // Chargement du joueur courant et affichage des outils
        await monProfilJoueur.chargerJoueurCourant().then(async (isLoaded) => {
            try {
                if (!isLoaded) {
                    console.error("Impossible de charger les données du joueur courant. Les outils ne seront pas affichés.");
                    return;
                }
                console.log('monProfilJoueur: ', monProfilJoueur);
                // od = new OrdreRadar(null);
                // monProfilJoueur.attributs[5] = od;
                // monProfilJoueur.attributs.splice(8, 0, 'test');
                // monProfilJoueur.attributs.splice(13, 1);
                // console.error('test modifications:', monProfilJoueur);
                // console.log('monProfilUtilisateur', monProfilUtilisateur);
                // console.error('test verrouillage 2');
                // commandeTest = new Commande(null);
                // console.log('test duplication:', commandeTest);
                // await commandeTest.ecrire('Matériaux Demandés', 1000);
                // console.error('test');
                // listetest = ['Objet 1', 'Objet 2'];
                // dictest = { 'Objet 1': 'Objet 1', 'Objet 2': 'Objet 2' };
                // console.error('test duplication:', [{ 'listetest': listetest, 'dictest': dictest }, 'supplément']);
                // console.error('test duplication2:', [{ 'listetest': listetest, 'dictest': dictest }, 'supplément']);
                // console.error('test duplication2:', { base: [listetest, dictest], complement: 'supplément' });

                await gestionnaireSections.chargerSections();

                window.gestionnaireDroits = new GestionnaireDroits();

                // Ajout des outils
                let boite = new Dock();
                await boite.afficher();
                // boite compte plus
                window.boiteComptePlus = new BoiteComptePlus();
                await boiteComptePlus.afficher();
                // Boite radar
                window.boiteRadar = new BoiteRadar();
                await boiteRadar.afficher();

                // Traceur
                if (monProfilUtilisateur.parametre["cleTraceur"].valeur) {
                    let traceur1 = new TraceurJoueur(monProfilUtilisateur.parametre["etatTraceurJoueur"].valeur, monProfilUtilisateur.parametre["intervalleTraceurJoueur"].valeur, monProfilUtilisateur.parametre["nbPageTraceurJoueur"].valeur);
                    traceur1.tracer();
                    let traceur2 = new TraceurAlliance(monProfilUtilisateur.parametre["etatTraceurAlliance"].valeur, monProfilUtilisateur.parametre["intervalleTraceurAlliance"].valeur);
                    traceur2.tracer();
                }

                // Routing automatique via la fabrique Page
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

/**
 * Initialise les composants centraux du framework d'alliance.
 * Cette fonction est conçue pour être appelée au démarrage de l'extension
 * ou pour réparer un état global corrompu.
 */
async function initialiserFrameworkGlobal() {

    // 1a. Construire le registre global de classes
    window.registreClasses = {
        FonctionnaliteAlliance: new Map(),
        ObjetForum: new Map(),
        Page: new Map()
    };

    const classesMap = await Utils.decouvrirClasses();

    for (const [key, ClassConstructor] of classesMap.entries()) {
        try {
            if (ClassConstructor.prototype instanceof ObjetForum) {
                registreClasses.ObjetForum.set(key, ClassConstructor);
                // console.log(`  Added ${key} to ObjetForum registry (detected via prototype).`);
            } else if (ClassConstructor.prototype instanceof FonctionnaliteAlliance) {
                registreClasses.FonctionnaliteAlliance.set(key, ClassConstructor);
                // console.log(`  Added ${key} to FonctionnaliteAlliance registry (detected via prototype).`);
            } else if (ClassConstructor.prototype instanceof Page) {
                registreClasses.Page.set(key, ClassConstructor);
                // console.log(`  Added ${key} to Page registry (detected via prototype).`);
            }
        } catch (error) {
            // Ignorer
        }
    }

    console.log("Registre des classes 'ObjetForum':", registreClasses.ObjetForum);
    console.log("Registre des classes 'FonctionnaliteAlliance':", registreClasses.FonctionnaliteAlliance);
    console.log("Registre des classes 'Page':", registreClasses.Page);

    // 1c. Initialiser les caches globaux
    window.dependancesObjetForumsCache = new Map();
    window.appelsChargementCache = new Map();
    window.objetForumsCache = new Map(); // Nouvelle variable globale
    window.sectionsEnCache = new Map();

    // Création de la liste globale des sections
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

    window.sectionsRequises = new Set(sectionsMap.values());

    // Création de la variable globale des transactions
    window.transaction = null;
    // window.transaction2 = null;
    // window.transaction3 = null;

}
