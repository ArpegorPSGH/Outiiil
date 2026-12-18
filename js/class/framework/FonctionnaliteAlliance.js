/**
 * FonctionnaliteAlliance.js
 * Classe mère des fonctionnalités liées à l'alliance utilisant le forum comme stockage.
 * Gère la découverte des dépendances ObjetForum, le cache, la vérification des conditions
 * initiales (versions, sections, appartenance, droits) et l'exécution transactionnelle.
 */

/**
 * Classe mère de toute fonctionnalité d'alliance exploitant des objets stockés sur le forum.
 *
 * @class FonctionnaliteAlliance
 */
Utils.register(class FonctionnaliteAlliance {
    // --- Configuration déclarative statique ---

    /**
     * Configuration déclarative. Liste des abréviations historiques de la fonctionnalité.
     * La dernière entrée identifie la fonctionnalité dans le gestionnaire de droits.
     * @static
     * @type {Array<String>}
     */
    static ABREVIATIONS_HISTORY = [];

    /**
     * Niveau de droit outiiil requis pour initialiser la fonctionnalité.
     * @static
     * @type {String}
     */
    static NIVEAU_DROIT_OUTIIIL_REQUIS = 'R';

    /**
     * Niveau de droit fourmizzz requis pour initialiser la fonctionnalité.
     * @static
     * @type {String}
     */
    static NIVEAU_DROIT_FOURMIZZZ_REQUIS = "Administrer l'alliance";

    /**
     * Vérification de l'état de membre requis pour initialiser la fonctionnalité.
     * @static
     * @type {boolean}
     */
    static VERIFICATION_MEMBRE_REQUIS = true;

    // --- Propriétés d'instance ---

    /**
     * Liste des instances des classes ObjetForum utilisées par la fonctionnalité.
     * @type {Array<ObjetForum>}
     */
    objetsDependants = [];

    /**
     * Référence à l'instance de la page qui a créé cette fonctionnalité.
     * @type {Page|null}
     */
    page = null;

    /**
     * Effectue l'initialisation synchrone de la fonctionnalité.
     * @param {Page} page - L'instance de la page parente.
     */
    constructor(page) {
        this.page = page;
    }

    // --- Cycle de vie et transactions ---

    /**
     * Exécute une série d'opérations dans le contexte d'une transaction.
     * Supporte l'imbrication (nesting) et bloque les lancements concurrents hors contexte transactionnel.
     * @async
     * @param {Function} callback - La fonction asynchrone contenant les opérations à exécuter.
     * @returns {Promise<*>} Le résultat du callback, ou null si une autre transaction est déjà active hors imbrication.
     */
    async executerTransaction(callback) {
        if (transaction !== null) {
            // Pour s'assurer qu'il s'agit d'un véritable appel imbriqué (nesting)
            // et non d'une tâche de fond concurrente, on inspecte la pile d'appels.
            const stack = new Error().stack || "";
            const isNested = stack.includes("Transaction.run") || (stack.match(/executerTransaction/g) || []).length >= 2;
            if (isNested) {
                console.log("[FonctionnaliteAlliance] Transaction déjà en cours, exécution du callback dans le contexte de la transaction active (nesting).");
                return await callback();
            }

            // Bloque l'exécution concurrente hors nesting (ex: tâche de fond autonome) et informe l'utilisateur
            $j.toast({
                ...TOAST_WARNING,
                text: "Une opération est déjà en cours, veuillez patienter."
            });
            return null;
        }

        // Ouvre une nouvelle transaction globale et garantit sa libération dans le finally
        transaction = new Transaction(this);

        try {
            const resultat = await transaction.run(callback);
            return resultat;
        } finally {
            transaction = null;
        }
    }

    /**
     * Gère la séquence d'initialisation asynchrone de la fonctionnalité (conditions initiales puis exécution).
     * @async
     * @returns {Promise<Boolean>} True si l'initialisation et le lancement ont réussi, sinon false.
     */
    async init() {
        try {
            if (!await this.verifierConditionsInitiales()) {
                return false;
            }

            // La méthode run() doit être implémentée par la classe fille.
            await this.run();

            return true;
        } catch (error) {
            console.error(`Erreur lors de l'initialisation de la fonctionnalité ${this.constructor.name}:`, error);
            return false;
        }
    }

    /**
     * Regroupe les vérifications critiques (version, appartenance, droits) nécessaires
     * à l'exécution ou à la sécurisation d'une action.
     * @async
     * @param {Boolean} [forcerRafraichissement=false] - Si true, rafraîchit les gestionnaires et données clés.
     * @returns {Promise<Boolean>} True si toutes les conditions sont remplies.
     */
    async verifierConditionsInitiales(forcerRafraichissement = false) {
        // 1. Vérification des versions logiques et de l'existence des sections requises
        if (!await this.verifierVersionSuffisanteEtPresenceSections(forcerRafraichissement)) {
            console.log(`[${this.constructor.name}] Conditions de version ou de section non remplies.`);
            return false;
        }

        // 2. Vérification facultative de la présence du joueur courant parmi les membres recensés
        if (this.constructor.VERIFICATION_MEMBRE_REQUIS && !await this.verifierPresenceSujetMembre(forcerRafraichissement)) {
            console.log(`[${this.constructor.name}] Le joueur n'est pas membre.`);
            return false;
        }

        // 3. Vérification des droits Outiiil et Fourmizzz requis
        if (!await this.verifierDroits(forcerRafraichissement)) {
            console.log(`[${this.constructor.name}] Droits d'initialisation insuffisants.`);
            return false;
        }

        return true;
    }

    // --- Analyse AST et résolution des dépendances ---

    /**
     * Découvre et instancie les classes ObjetForum dont cette fonctionnalité dépend en analysant le code.
     * Utilise un cache global pour éviter de répéter l'analyse.
     * @private
     */
    #decouvrirObjetForumsDependants() {
        const nomClasse = this.constructor.name;
        if (dependancesObjetForumsCache.has(nomClasse)) {
            this.objetsDependants = dependancesObjetForumsCache.get(nomClasse);
            return;
        }

        // Concatène le code source de la classe actuelle et de sa classe parente.
        const codeSource = this.constructor.toString() + '\n' + Object.getPrototypeOf(this.constructor).toString();
        const allIdentifiers = new Set();

        try {
            // Utilise acorn pour parser le code et générer un AST (ecmaVersion 2022 pour les champs statiques).
            const ast = acorn.parse(codeSource, { ecmaVersion: 2022, sourceType: 'script' });

            // Parcourt récursivement l'AST pour collecter tous les identifiants référencés
            function collectIdentifiers(node) {
                if (!node) return;
                if (node.type === 'Identifier') {
                    allIdentifiers.add(node.name);
                }
                for (const key in node) {
                    if (Object.prototype.hasOwnProperty.call(node, key)) {
                        const child = node[key];
                        if (typeof child === 'object' && child !== null) {
                            if (Array.isArray(child)) {
                                child.forEach(collectIdentifiers);
                            } else {
                                collectIdentifiers(child);
                            }
                        }
                    }
                }
            }
            collectIdentifiers(ast);
        } catch (e) {
            console.error(`Erreur lors du parsing AST pour ${nomClasse}:`, e);
            throw e;
        }

        const dependancesTrouvees = new Set();
        const registreObjetForums = registreClasses.ObjetForum;

        // Parcourt les identifiants trouvés pour les résoudre en classes ObjetForum.
        for (const nom of allIdentifiers) {
            // Scénario 1 : L'identifiant est directement le nom d'une classe ObjetForum.
            if (registreObjetForums.has(nom)) {
                dependancesTrouvees.add(nom);
            }
            // Scénario 2 : L'identifiant est une variable globale pointant vers une instance
            // d'ObjetForum. On résout par instanceof contre les classes enregistrées :
            // plus fiable qu'une carte des types (pas de fetch, pas de parsing AST, pas de
            // cohérence timing à préserver) et O(n×m) avec n=m≈10, donc négligeable.
            const instance = window[nom];
            if (instance && typeof instance === 'object') {
                for (const [nomClasseEnregistree, Classe] of registreObjetForums) {
                    if (instance instanceof Classe) {
                        dependancesTrouvees.add(nomClasseEnregistree);
                        break;
                    }
                }
            }
        }

        // Instancie chaque classe de dépendance unique (ou réutilise son singleton global s'il existe).
        const instancesDependances = [];
        for (const nomClasseDependance of dependancesTrouvees) {
            const ClasseDependance = registreObjetForums.get(nomClasseDependance);
            if (ClasseDependance) {
                const nomInstance = nomClasseDependance.charAt(0).toLowerCase() + nomClasseDependance.slice(1);
                if (window[nomInstance] && window[nomInstance] instanceof ClasseDependance) {
                    console.log(`[${this.constructor.name}] Utilisation de l'instance globale existante pour ${nomClasseDependance}.`);
                    instancesDependances.push(window[nomInstance]);
                } else {
                    instancesDependances.push(new ClasseDependance(this));
                }
            }
        }

        // Met en cache le résultat pour les futurs appels et peuple la liste de l'instance.
        dependancesObjetForumsCache.set(nomClasse, instancesDependances);
        this.objetsDependants = instancesDependances;
    }

    /**
     * Analyse statiquement le code de la fonctionnalité pour identifier tous les appels à chargerObjetsForum.
     * @returns {Array<Array<Object>>} Liste des signatures d'appels (tableau d'arguments décrits).
     */
    determinerAppelsChargement() {
        const nomClasse = this.constructor.name;
        if (appelsChargementCache.has(nomClasse)) {
            return appelsChargementCache.get(nomClasse);
        }

        // Concatène le code source de la classe actuelle et de sa classe parente
        const codeSource = this.constructor.toString() + '\n' + Object.getPrototypeOf(this.constructor).toString();
        const clesUniques = new Set();
        const appels = [];

        try {
            const ast = acorn.parse(codeSource, { ecmaVersion: 2022, sourceType: 'script' });

            // Parcourt l'AST pour extraire chaque signature unique d'appel à chargerObjetsForum
            const traverse = (node) => {
                if (!node) return;

                if (node.type === 'CallExpression') {
                    const callee = node.callee;
                    const isMethodCall = callee.type === 'MemberExpression' &&
                        callee.object.type === 'ThisExpression' &&
                        callee.property.name === 'chargerObjetsForum';
                    const isDirectCall = callee.type === 'Identifier' && callee.name === 'chargerObjetsForum';

                    if (isMethodCall || isDirectCall) {
                        const args = node.arguments;
                        if (args.length > 0) {
                            const signature = args.map(arg => {
                                if (arg.type === 'Identifier') return { type: 'Identifier', value: arg.name };
                                if (arg.type === 'Literal') return { type: 'Literal', value: arg.value };
                                return { type: 'Other', raw: codeSource.substring(arg.start, arg.end) };
                            });

                            const key = JSON.stringify(signature);
                            if (!clesUniques.has(key)) {
                                clesUniques.add(key);
                                appels.push(signature);
                            }
                        }
                    }
                }

                for (const key in node) {
                    if (Object.prototype.hasOwnProperty.call(node, key)) {
                        const child = node[key];
                        if (typeof child === 'object' && child !== null) {
                            if (Array.isArray(child)) {
                                child.forEach(traverse);
                            } else {
                                traverse(child);
                            }
                        }
                    }
                }
            };

            traverse(ast);
        } catch (e) {
            console.error(`Erreur lors de l'analyse AST des appels de chargement pour ${nomClasse}:`, e);
            throw e;
        }

        appelsChargementCache.set(nomClasse, appels);
        return appels;
    }

    /**
     * Vide les caches d'objets forum utilisés par la fonctionnalité afin de forcer
     * un rechargement frais lors des prochains appels.
     * @async
     * @returns {Promise<void>}
     */
    async rafraichirDonneesFonctionnalite() {
        const signatures = this.determinerAppelsChargement();

        // Identifie les classes d'ObjetForum ciblées pour purger leurs entrées en cache
        const classesUniques = new Set();
        signatures.forEach(sig => {
            if (sig.length > 0 && sig[0].type === 'Identifier') {
                classesUniques.add(sig[0].value);
            }
        });

        for (const nomClasse of classesUniques) {
            console.log(`[${this.constructor.name}] Vidage du cache pour la classe ${nomClasse}.`);
            FonctionnaliteAlliance.#viderCacheClasse(nomClasse);
        }
    }

    /**
     * Vide toutes les entrées du cache (signatures) pour une classe donnée.
     * @param {typeof ObjetForum|String} Classe - La classe ou son nom.
     * @static
     * @private
     */
    static #viderCacheClasse(Classe) {
        const nomClasse = typeof Classe === 'string' ? Classe : Classe.name;
        for (const key of objetForumsCache.keys()) {
            if (key.startsWith(`${nomClasse}_`)) {
                objetForumsCache.delete(key);
            }
        }
    }

    /**
     * Capture l'état actuel de tous les objets forum chargés pour cette fonctionnalité.
     * Utilisé par ActionSecurisee pour détecter toute modification concurrente entre affichage et écriture.
     * @async
     * @protected
     * @param {Array<Array<Object>>} signaturesAppels - Signatures d'appels détectées par determinerAppelsChargement().
     * @returns {Promise<String>} L'empreinte globale sérialisée.
     */
    async _prendreEmpreinteGlobale(signaturesAppels) {
        const empreinteTotale = {};

        for (const sig of signaturesAppels) {
            // Résout dynamiquement chaque argument de la signature AST pour rejouer chargerObjetsForum
            const resolvedArgs = sig.map(arg => {
                if (arg.type === 'Identifier') {
                    if (arg.value === 'true') return true;
                    if (arg.value === 'false') return false;
                    return window[arg.value] || registreClasses.ObjetForum.get(arg.value);
                }
                if (arg.type === 'Literal') return arg.value;
                return undefined;
            });

            if (resolvedArgs[0]) {
                const nomClasse = resolvedArgs[0].name;
                // Inclut la signature complète dans la clé pour différencier plusieurs chargements d'une même classe
                const keySig = JSON.stringify(sig);

                console.log(`[${this.constructor.name}] Prise d'empreinte pour la signature : chargerObjetsForum(${sig.map(a => a.value || a.raw).join(', ')})`);
                let objets;
                await this.executerTransaction(async () => {
                    objets = await this.chargerObjetsForum(...resolvedArgs);
                });
                const empreintes = await Promise.all(objets.map(obj => obj._prendreEmpreinte()));
                empreinteTotale[nomClasse + "_" + keySig] = empreintes.sort();
            }
        }

        return JSON.stringify(empreinteTotale);
    }

    // --- Vérifications de versions, sections, appartenance et droits ---

    /**
     * Vérifie que tous les objets dépendants ont une version compatible et que leurs sections existent.
     * @async
     * @param {Boolean} [forcerRafraichissement=false] - Si true, vide le cache des sections et rafraîchit le gestionnaire de versions.
     * @returns {Promise<Boolean>} True si tout est valide, sinon false.
     */
    async verifierVersionSuffisanteEtPresenceSections(forcerRafraichissement = false) {
        this.#decouvrirObjetForumsDependants();

        // En cas de rafraîchissement forcé, réinitialise le cache de sections et les IDs des objets dépendants
        if (forcerRafraichissement) {
            sectionsEnCache.clear();
            this.objetsDependants.forEach(obj => obj.actualiserIdsSection());
        }

        if (!(await gestionnaireVersions.verifierPresenceSectionVersions())) {
            console.log(`Échec de la vérification de section pour les versions`);
            return false;
        }

        if (!(await gestionnaireVersions.rafraichir())) {
            console.error(`Échec du rafraîchissement des versions`);
            return false;
        }

        // Valide la version logique et l'existence de la section pour chaque ObjetForum utilisé
        for (const objet of this.objetsDependants) {
            if (!(await objet.verifierVersionSuffisante())) {
                console.log(`Échec de la vérification de version pour l'objet ${objet.constructor.name}`);
                return false;
            }
            if (!(await objet.verifierPresenceSection())) {
                console.log(`Échec de la vérification de section pour l'objet ${objet.constructor.name}`);
                return false;
            }
        }
        return true;
    }

    /**
     * Vérifie si le joueur actuel est bien membre de l'alliance en se basant sur la liste des joueurs.
     * @async
     * @param {Boolean} [forcerRafraichissement=false] - Si true, force le rechargement de la liste des joueurs en ignorant le cache.
     * @returns {Promise<Boolean>} True si le joueur est membre, sinon false.
     */
    async verifierPresenceSujetMembre(forcerRafraichissement = false) {
        if (forcerRafraichissement) {
            FonctionnaliteAlliance.#viderCacheClasse(Joueur);
        }

        let joueurs;
        await this.executerTransaction(async () => {
            joueurs = await this.chargerObjetsForum(Joueur, false);
        });
        if (!joueurs || !Array.isArray(joueurs)) {
            console.error(`[${this.constructor.name}] Impossible de charger la liste des joueurs.`);
            return false;
        }

        const pseudoJoueurActuel = await monProfilJoueur.lire('Pseudo');
        if (!pseudoJoueurActuel) {
            console.error(`[${this.constructor.name}] Le pseudo du joueur actuel n'a pas pu être déterminé.`);
            return false;
        }

        // Recherche le pseudo du joueur connecté parmi les sujets Joueur chargés
        const estMembre = await Promise.all(joueurs.map(async joueur => {
            const joueurPseudo = await joueur.lire('Pseudo');
            return joueurPseudo === pseudoJoueurActuel;
        })).then(results => results.some(result => result));

        if (!estMembre) {
            console.log(`[${this.constructor.name}] Le joueur "${pseudoJoueurActuel}" n'est pas trouvé dans la liste des membres de l'alliance.`);
        }

        return estMembre;
    }

    /**
     * Demande au gestionnaire de droits de rafraîchir sa liste de droits.
     * @async
     * @private
     * @returns {Promise<void>}
     */
    async #rafraichirDroits() {
        // On passe 'this' pour que le gestionnaire puisse utiliser les méthodes de la fonctionnalité,
        // comme chargerObjetsForum, pour charger les données nécessaires.
        await this.executerTransaction(async () => {
            await gestionnaireDroits.rafraichir(this);
        });
    }

    /**
     * Vérifie si le joueur actuel a le niveau de droit requis pour cette fonctionnalité.
     * @async
     * @param {String} niveauOutiiilRequis - Le niveau de droit Outiiil à vérifier (ex: 'R', 'N', 'A').
     * @returns {Promise<Boolean>} True si le joueur a le droit suffisant, sinon false.
     */
    async verifierDroit(niveauOutiiilRequis) {
        const abrevHistory = this.constructor.ABREVIATIONS_HISTORY;
        if (!abrevHistory || abrevHistory.length === 0) {
            console.warn(`Aucune abréviation n'est définie pour la fonctionnalité ${this.constructor.name}.`);
            return false;
        }
        const abrev = abrevHistory[abrevHistory.length - 1];
        return await gestionnaireDroits.verifierDroit(abrev, niveauOutiiilRequis, this.constructor.NIVEAU_DROIT_FOURMIZZZ_REQUIS);
    }

    /**
     * Vérifie que le joueur a les droits suffisants pour l'initialisation de la fonctionnalité,
     * en se basant sur les attributs `NIVEAU_DROIT_OUTIIIL_REQUIS` et `NIVEAU_DROIT_FOURMIZZZ_REQUIS`.
     * @async
     * @param {Boolean} [forcerRafraichissement=false] - Si true, rafraîchit le gestionnaire de droits.
     * @returns {Promise<Boolean>} True si le joueur a le droit requis, sinon false.
     */
    async verifierDroits(forcerRafraichissement = false) {
        if (forcerRafraichissement) {
            console.log(`[${this.constructor.name}] Rafraîchissement forcé des droits : vidage du cache.`);
            const classeDroits = gestionnaireDroits.constructor.classeObjetsForumContenus;
            FonctionnaliteAlliance.#viderCacheClasse(classeDroits);
        }
        await this.#rafraichirDroits();
        const aDroitOutiiil = await this.verifierDroit(this.constructor.NIVEAU_DROIT_OUTIIIL_REQUIS);
        return aDroitOutiiil;
    }

    // --- Chargement et gestion du cache des objets forum ---

    /**
     * Charge en masse toutes les instances d'un type d'objet depuis le forum, en utilisant un cache de page.
     * @async
     * @param {new() => ObjetForum} ClasseObjetForum - La classe de l'objet à charger.
     * @param {Boolean} [chargerContenus=true] - Si true, charge aussi les objets contenus.
     * @param {Object} [optionsInstance={}] - Options supplémentaires passées au constructeur de chaque instance créée.
     * @returns {Promise<Array<ObjetForum>>} Une promesse qui résout avec un tableau d'instances de l'objet.
     */
    async chargerObjetsForum(ClasseObjetForum, chargerContenus = true, optionsInstance = {}) {
        const nomClasse = ClasseObjetForum.name;
        const cleDemande = `${nomClasse}_${chargerContenus}`;
        const cleOpposee = `${nomClasse}_${!chargerContenus}`;

        if (objetForumsCache.has(cleDemande)) {
            return objetForumsCache.get(cleDemande);
        }

        const objetsCharges = [];

        // Si l'autre variante (avec/sans contenus) est déjà en cache, réutilise ses IDs pour rafraîchir sans relister les sections
        if (objetForumsCache.has(cleOpposee)) {
            console.log(`[${this.constructor.name}] Utilisation du cache existant (${cleOpposee}) pour charger ${cleDemande} via rafraîchissement.`);
            const objetsEnCacheOppose = objetForumsCache.get(cleOpposee);
            const nouveauxObjets = [];
            for (const obj of objetsEnCacheOppose) {
                const instance = new ClasseObjetForum(this, { ...optionsInstance, idSujet: obj.idSujet, idSection: obj.idSection });
                if (await instance.rafraichir(chargerContenus, false)) {
                    nouveauxObjets.push(instance);
                }
            }
            objetForumsCache.set(cleDemande, nouveauxObjets);
            return nouveauxObjets;
        }

        // Instancie un objet temporaire pour lire la liste des sections configurées sur la classe cible
        const instanceTemporaire = new ClasseObjetForum();
        if (!instanceTemporaire.idsSection || instanceTemporaire.idsSection.length === 0) {
            console.warn(`La classe ${nomClasse} n'a pas d'idsSection configurés.`);
            return [];
        }

        // Récupère les sujets dans l'ensemble des sections historiques de l'objet
        let tousLesSujets = [];
        for (const idSection of instanceTemporaire.idsSection) {
            try {
                const { sujets: sujetsSection } = await AccesForum.recupererSujetsSection(idSection);
                sujetsSection.forEach(sujet => {
                    sujet.idSectionSource = idSection;
                    tousLesSujets.push(sujet);
                });
            } catch (error) {
                console.error(`Impossible de charger les sujets pour la section ${idSection}.`, error);
                throw error;
            }
        }

        // Instancie et rafraîchit chaque objet, puis migre les sujets trouvés dans une ancienne section vers la plus récente
        for (const sujet of tousLesSujets) {
            const instance = new ClasseObjetForum(this, { ...optionsInstance, idSujet: parseInt(sujet.id, 10), idSection: sujet.idSectionSource });
            const chargementReussi = await instance.rafraichir(chargerContenus, false);
            if (chargementReussi) {
                // Transfère automatiquement le sujet s'il provient d'une ancienne section de LOCATION_HISTORY
                const idDerniereSection = instance.idsSection[instance.idsSection.length - 1];
                if (sujet.idSectionSource !== idDerniereSection) {
                    console.log(`[${this.constructor.name}] Transfert du sujet ID ${instance.idSujet} de la section ${sujet.idSectionSource} vers la section ${idDerniereSection}.`);
                    await instance.transferer(idDerniereSection);
                }
                console.log('instance pushing', instance);
                objetsCharges.push(instance);
            } else {
                console.error(`Échec du chargement de l'objet depuis le sujet: "${sujet.titre}" (ID: ${sujet.id})`);
            }
        }

        // Détection et suppression des doublons logiques sur les objets principaux
        const listeSansDoublons = await Utils.eliminerDoublons(objetsCharges);

        objetForumsCache.set(cleDemande, listeSansDoublons);
        return listeSansDoublons;
    }

    /**
     * Met à jour le cache global des objets forum avec une instance donnée.
     * Si l'objet existe déjà (même idSujet), il est remplacé ou supprimé. Sinon, il est ajouté en début de liste.
     * @async
     * @static
     * @param {ObjetForum} objet - L'instance de l'objet à mettre en cache.
     * @param {Boolean} [supprimer=false] - Si true, retire l'objet du cache.
     * @returns {Promise<void>}
     */
    static async mettreAJourCache(objet, supprimer = false) {
        // Seuls les objets principaux stockés en titre de sujet sont indexés dans objetForumsCache
        if (objet.getLastLocation().lieu !== 'titre') {
            return;
        }

        const nomClasse = objet.constructor.name;
        const clesAMettreAJour = Array.from(objetForumsCache.keys()).filter(key => key.startsWith(`${nomClasse}_`));
        const aDesContenus = objet.objetsForumContenus.length > 0;

        for (const key of clesAMettreAJour) {
            const liste = objetForumsCache.get(key);
            const index = liste.findIndex(o => o.idSujet === objet.idSujet);
            const keyFlag = key.split('_')[1] === 'true';

            if (index !== -1) {
                if (supprimer) {
                    console.log(`[FonctionnaliteAlliance] Suppression de l'objet ${nomClasse} (ID: ${objet.idSujet}) du cache ${key}.`);
                    liste.splice(index, 1);
                } else {
                    const objetEnCache = liste[index];
                    if (keyFlag === aDesContenus) {
                        console.log(`[FonctionnaliteAlliance] Mise à jour complète de l'objet ${nomClasse} (ID: ${objet.idSujet}) dans le cache ${key}.`);
                        liste[index] = objet;
                    } else {
                        console.log(`[FonctionnaliteAlliance] Mise à jour partielle (données) de l'objet ${nomClasse} (ID: ${objet.idSujet}) dans le cache ${key}.`);
                        // Transfère les paramètres et attributs de l'objet modifié vers l'objet en cache (qui garde ses flag/contenus propres)
                        const donnees = await objet.lire(['paramètres', 'attributs non calculés']);
                        await objetEnCache.ecrire(donnees);
                    }
                }
            } else if (!supprimer) {
                // Ajout au cache existant : conserve l'instance complète ou crée une copie légère sans contenus selon la clé
                if (!aDesContenus || keyFlag && aDesContenus) {
                    console.log(`[FonctionnaliteAlliance] Ajout de l'objet ${nomClasse} (ID: ${objet.idSujet}) au début du cache ${key}.`);
                    liste.unshift(objet);
                } else {
                    // Liste sans contenus mais objet avec contenus -> ajout d'une version légère
                    console.log(`[FonctionnaliteAlliance] Ajout d'une version légère de l'objet ${nomClasse} (ID: ${objet.idSujet}) dans le cache ${key}.`);
                    const instanceLegere = new objet.constructor(objet.fonctionnaliteCreatrice, { idSujet: objet.idSujet, idSection: objet.idSection });
                    const donnees = await objet.lire(['paramètres', 'attributs non calculés']);
                    await instanceLegere.ecrire(donnees);
                    liste.unshift(instanceLegere);
                }
            }
        }
    }
});
