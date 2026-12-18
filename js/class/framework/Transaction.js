/**
 * Transaction.js
 * Gestionnaire de transactions forum avec détection de collisions et annulation (rollback).
 */

/**
 * Encapsule un ensemble d'opérations sur le forum (créations, modifications, transferts, suppressions)
 * afin d'offrir une atomicité applicative, la protection contre la navigation pendant l'écriture,
 * la détection des collisions concurrentes et l'annulation en cas d'erreur.
 *
 * @class Transaction
 */
Utils.register(class Transaction {
    /**
     * Nombre de transactions actuellement en cours (toutes instances confondues).
     *
     * @type {Number}
     * @private
     * @static
     */
    static #nbEnCours = 0;

    /**
     * Propage l'état de transaction à l'extérieur, pour le coordinateur de mise à
     * jour (`runtime_init.js`) : publie `window.__outiiilTransactionActive` et émet
     * `outiiil:transaction:end` quand plus aucune transaction n'est active. Le canal
     * reste volontairement sur `window`/`CustomEvent` car `runtime_init.js` est chargé
     * AVANT cette classe dans le bundle : il doit pouvoir s'abonner avant que
     * `Transaction` existe (un membre statique ne serait pas encore accessible à ce moment-là).
     *
     * @private
     * @static
     */
    static #publierEtat() {
        const actif = Transaction.#nbEnCours > 0;
        window.__outiiilTransactionActive = actif;
        if (!actif) {
            // Point sûr : aucune transaction active, un rechargement différé peut partir
            window.dispatchEvent(new CustomEvent('outiiil:transaction:end'));
        }
    }

    /**
     * Liste des objets créés durant la transaction.
     *
     * @type {Array<ObjetForum>}
     */
    creations = [];

    /**
     * Liste des objets modifiés durant la transaction avec leur état initial sérialisé.
     *
     * @type {Array<{ objetForum: ObjetForum, stringInitial: String }>}
     */
    modifications = [];

    /**
     * Liste des objets transférés durant la transaction avec leur section d'origine.
     *
     * @type {Array<{ objetForum: ObjetForum, idSectionSource: String|Number }>}
     */
    transferts = [];

    /**
     * Liste des objets supprimés durant la transaction avec leurs identifiants d'origine.
     *
     * @type {Array<{ objet: ObjetForum, idSujet: String|Number, idMessage: String|Number|null }>}
     */
    suppressions = [];

    /**
     * Indique si la transaction est en cours d'annulation (empêche l'enregistrement de nouvelles opérations).
     *
     * @type {Boolean}
     */
    rollbacking = false;

    /**
     * Référence vers la fonctionnalité d'alliance ayant lancé la transaction.
     *
     * @type {FonctionnaliteAlliance}
     */
    fonctionnalite = null;

    /**
     * Handler lié pour bloquer la fermeture ou le rafraîchissement d'onglet.
     *
     * @type {Function}
     */
    bloquerFermetureEtRafraichissement;

    /**
     * Handler lié pour intercepter les clics de navigation destructeurs.
     *
     * @type {Function}
     */
    intercepterClicsDestructeurs;

    /**
     * Handler lié pour intercepter les soumissions de formulaire.
     *
     * @type {Function}
     */
    intercepterSoumissionsFormulaire;

    /**
     * Crée une transaction associée à une fonctionnalité d'alliance.
     *
     * @param {FonctionnaliteAlliance} fonctionnalite - Fonctionnalité à l'origine de la transaction.
     */
    constructor(fonctionnalite) {
        this.bloquerFermetureEtRafraichissement = this.#bloquerFermetureEtRafraichissement.bind(this);
        this.intercepterClicsDestructeurs = this.#intercepterClicsDestructeurs.bind(this);
        this.intercepterSoumissionsFormulaire = this.#intercepterSoumissionsFormulaire.bind(this);
        this.fonctionnalite = fonctionnalite;
    }

    // --- Protection de l'interface utilisateur pendant la transaction ---

    /**
     * Vérifie si l'événement en cours est déclenché depuis l'intérieur de la transaction
     * afin de ne pas bloquer ses propres actions.
     *
     * @private
     * @returns {Boolean} `true` si la pile d'appels indique une provenance interne à la transaction.
     */
    #vientDeLaTransaction() {
        const stack = new Error().stack || "";
        return stack.includes("Transaction.run") || (stack.match(/executerTransaction/g) || []).length >= 2;
    }

    /**
     * Bloque les clics sur les liens menant à une autre page dans le même onglet.
     *
     * @private
     * @param {Event} e - Événement de clic intercepté en phase de capture.
     */
    #intercepterClicsDestructeurs(e) {
        if (this.#vientDeLaTransaction()) return;
        const lien = e.target.closest('a');
        if (lien) {
            const href = lien.getAttribute('href');
            const target = lien.getAttribute('target');

            // Ne bloque que si le lien navigue réellement dans l'onglet courant
            const estLienInterneVide = !href || href.startsWith('#') || href.startsWith('javascript:');
            const ouvreDansNouvelOnglet = target === '_blank';

            if (!estLienInterneVide && !ouvreDansNouvelOnglet) {
                e.preventDefault();
                e.stopPropagation();
                $j.toast({
                    ...TOAST_WARNING,
                    text: "Navigation bloquée : une transaction est en cours."
                });
            }
        }
    }

    /**
     * Bloque la soumission de formulaires standards qui provoqueraient un rechargement de page.
     *
     * @private
     * @param {Event} e - Événement de soumission intercepté en phase de capture.
     */
    #intercepterSoumissionsFormulaire(e) {
        if (this.#vientDeLaTransaction()) return;
        e.preventDefault();
        e.stopPropagation();
        $j.toast({
            ...TOAST_WARNING,
            text: "Action bloquée : attendez la fin de la transaction pour soumettre des formulaires."
        });
    }

    /**
     * Bloque le rafraîchissement (F5 / bouton actualiser), la fermeture d'onglet et la navigation externe.
     *
     * @private
     * @param {BeforeUnloadEvent} e - Événement `beforeunload`.
     * @returns {String|undefined} Le message de confirmation le cas échéant.
     */
    #bloquerFermetureEtRafraichissement(e) {
        if (this.#vientDeLaTransaction()) return;
        e.preventDefault();
        e.returnValue = "Une transaction est en cours. Vos modifications risquent d'être perdues.";
        return e.returnValue;
    }

    // --- Cycle de vie d'exécution ---

    /**
     * Exécute la transaction en activant les protections UI, en vérifiant les collisions
     * post-écriture et en déclenchant un rollback en cas d'échec ou d'incohérence.
     *
     * @async
     * @param {Function} callback - Fonction asynchrone contenant les opérations à effectuer.
     * @returns {Promise<*>} Résultat retourné par `callback`, ou `undefined` en cas de collision gérée.
     */
    async run(callback) {
        Transaction.#nbEnCours++;
        Transaction.#publierEtat();
        try {
            // Active les bloqueurs de navigation et de soumission pour cette transaction
            window.addEventListener('beforeunload', this.bloquerFermetureEtRafraichissement);
            /** @sequence Intercepter les clics destructeurs pendant une transaction */
            document.addEventListener('click', this.intercepterClicsDestructeurs, true);
            /** @sequence Intercepter les soumissions de formulaire pendant une transaction */
            document.addEventListener('submit', this.intercepterSoumissionsFormulaire, true);

            const resultat = await callback();

            // Après exécution, laisse un délai de propagation puis contrôle l'absence de collision tierce
            if (this.#contientDesOperationsActives()) {
                await Utils.sleep(TRANSACTION_COLLISION_WAIT_MS);
                const etatCollision = await this.verifierEtatForum();
                if (etatCollision === 'COLLISION_TOTAL') {
                    $j.toast({
                        ...TOAST_ERROR,
                        heading: "Collision totale détectée",
                        text: "Les modifications forum ont été entièrement altérées ou supprimées par un tiers, invalidant l'opération. La page va être rechargée.",
                        hideAfter: 5000
                    });
                    const debutAnnulation = moment();
                    await logger.attendreFinPosteLogs();
                    const dureeAnnulation = moment().diff(debutAnnulation);
                    const tempsRestant = Math.max(0, 5000 - dureeAnnulation);
                    setTimeout(() => location.href = location.href, tempsRestant);
                    return;
                } else if (etatCollision === 'COLLISION_INCOHERENT') {
                    $j.toast({
                        ...TOAST_ERROR,
                        heading: "Collision partielle détectée",
                        text: "Une collision partielle a été détectée, invalidant l'opération. Annulation des opérations effectuées et rechargement de la page.",
                        hideAfter: 5000
                    });
                    const debutAnnulation = moment();
                    try {
                        await this.annuler();
                    } catch (rollbackError) {
                        console.error("[executerTransaction] Échec du rollback après collision incohérente:", rollbackError);
                    }
                    await this.executerActionsApresAnnuler();
                    await logger.attendreFinPosteLogs();
                    const dureeAnnulation = moment().diff(debutAnnulation);
                    const tempsRestant = Math.max(0, 5000 - dureeAnnulation);
                    setTimeout(() => location.href = location.href, tempsRestant);
                    return;
                }
            }

            return resultat;
        } catch (error) {
            // En cas d'erreur, tente un rollback complet puis recharge la page après envoi des logs
            console.error(`[${this.constructor.name}][executerTransaction] Erreur lors de l'exécution de la transaction. Lancement du rollback.`, error);
            const debutGestionErreur = moment();
            try {
                await this.annuler();
            } catch (rollbackError) {
                console.error(`[${this.constructor.name}][executerTransaction] Échec critique lors du rollback de la transaction:`, rollbackError);
            }
            await this.executerActionsApresAnnuler();
            $j.toast({
                ...TOAST_ERROR,
                text: "Une erreur est survenue lors de l'opération. Les modifications ont été annulées. La page va être rechargée.",
                hideAfter: 3000
            });
            await logger.attendreFinPosteLogs();
            const dureeGestionErreur = moment().diff(debutGestionErreur);
            const tempsRestant = Math.max(0, 3000 - dureeGestionErreur);
            setTimeout(() => location.href = location.href, tempsRestant);
            throw error;
        } finally {
            // Retire systématiquement les écouteurs UI et met à jour le compteur global
            window.removeEventListener('beforeunload', this.bloquerFermetureEtRafraichissement);
            document.removeEventListener('click', this.intercepterClicsDestructeurs, true);
            document.removeEventListener('submit', this.intercepterSoumissionsFormulaire, true);
            Transaction.#nbEnCours = Math.max(0, Transaction.#nbEnCours - 1);
            Transaction.#publierEtat();
        }
    }

    /**
     * Retourne `true` s'il y a au moins une opération active (hors suppressions) enregistrée.
     *
     * @returns {Boolean}
     * @private
     */
    #contientDesOperationsActives() {
        return this.creations.length > 0 ||
            this.modifications.length > 0 ||
            this.transferts.length > 0;
    }

    // --- Journalisation des opérations ---

    /**
     * Enregistre la création d'un `ObjetForum`.
     *
     * @param {ObjetForum} objetForum - L'instance de l'objet créé.
     */
    enregistrerCreation(objetForum) {
        if (this.rollbacking) {
            return;
        }

        this.creations.push(objetForum);
    }

    /**
     * Enregistre la modification d'un `ObjetForum` en conservant sa première version sérialisée.
     *
     * @param {ObjetForum} objetForum - L'instance de l'objet modifié.
     */
    enregistrerModification(objetForum) {
        if (this.rollbacking) {
            return;
        }

        // Un objet créé durant cette même transaction sera simplement supprimé au rollback
        if (this.creations.includes(objetForum)) {
            return;
        }

        const existe = this.modifications.some(m => m.objetForum === objetForum);
        if (!existe) {
            const stringInitial = objetForum.stringInitial;
            if (!stringInitial) {
                console.error(`[Transaction] Erreur lors de l'enregistrement de modification: L'état original de l'objet n'a pas été défini.`);
                return;
            }

            this.modifications.push({ objetForum, stringInitial });
        }
    }

    /**
     * Enregistre le transfert d'un `ObjetForum` en mémorisant sa section d'origine.
     *
     * @param {ObjetForum} objetForum - L'instance du sujet transféré.
     */
    enregistrerTransfert(objetForum) {
        if (this.rollbacking) {
            return;
        }

        if (this.creations.includes(objetForum)) {
            return;
        }

        const existe = this.transferts.some(t => t.objetForum === objetForum);
        if (!existe) {
            const idSectionSource = objetForum.idSection;
            this.transferts.push({ objetForum, idSectionSource });
        }
    }

    /**
     * Enregistre la suppression d'un `ObjetForum` afin de pouvoir le recréer en cas de rollback.
     * Si l'objet a été créé dans la même transaction, il est simplement retiré de `creations`.
     *
     * @param {ObjetForum} objetForum - L'instance de l'objet supprimé.
     */
    enregistrerSuppression(objetForum) {
        if (this.rollbacking) {
            return;
        }
        const indexCreation = this.creations.indexOf(objetForum);
        if (indexCreation !== -1) {
            this.creations.splice(indexCreation, 1);
            return;
        }

        const existe = this.suppressions.some(s => s.objet === objetForum);
        if (!existe) {
            const formatLieu = objetForum.getLastLocation();
            let entry = null;
            if (formatLieu.lieu === 'titre') {
                entry = {
                    objet: objetForum,
                    idSujet: objetForum.idSujet,
                    idMessage: null
                };
            } else if (formatLieu.lieu === 'message') {
                entry = {
                    objet: objetForum,
                    idSujet: objetForum.objetParent.idSujet,
                    idMessage: objetForum.idMessage
                };
            }
            if (entry) {
                this.suppressions.push(entry);
            }
        }
    }

    // --- Annulation et vérification d'intégrité ---

    /**
     * Annule toutes les modifications enregistrées en ordre inverse de dépendance :
     * recréation des suppressions, retour des transferts, restauration des modifications,
     * puis suppression des créations.
     *
     * @async
     * @returns {Promise<void>}
     */
    async annuler() {
        this.rollbacking = true;

        // 1. Suppressions (recréations) dans l'ordre inverse
        const suppressionsInverse = [...this.suppressions].reverse();
        for (const entry of suppressionsInverse) {
            try {
                const objet = entry.objet;
                const formatLieu = objet.getLastLocation();
                if (formatLieu.lieu === 'titre') {
                    await objet.enregistrerSurForum();
                } else if (formatLieu.lieu === 'message') {
                    if (objet.objetParent) {
                        const existeDeja = objet.objetParent.objetsForumContenus.some(m => m === objet);
                        if (!existeDeja) {
                            objet.objetParent.objetsForumContenus.push(objet);
                        }
                    }
                    await objet.enregistrerSurForum();
                }
            } catch (e) {
                console.error(`[Transaction] Erreur lors de la recréation de l'objet supprimé:`, e);
            }
        }

        // 2. Transferts : replace chaque sujet dans sa section source
        for (const { objetForum, idSectionSource } of this.transferts) {
            try {
                await objetForum.transferer(idSectionSource);
            } catch (e) {
                console.error(`[Transaction] Erreur lors du rollback de transfert:`, e);
            }
        }

        // 3. Modifications : recharge et réenregistre l'état initial sérialisé
        for (const { objetForum, stringInitial } of this.modifications) {
            try {
                await objetForum.chargerDepuisString(stringInitial);
                await objetForum.enregistrerSurForum();
            } catch (e) {
                console.error(`[Transaction] Erreur lors du rollback de modification:`, e);
            }
        }

        // 4. Créations dans l'ordre inverse (enfants avant parents)
        const creationsInverse = [...this.creations].reverse();
        for (const objet of creationsInverse) {
            try {
                await objet.supprimerSurForum();
            } catch (e) {
                console.error(`[Transaction] Erreur lors du rollback de création:`, e);
            }
        }
    }

    /**
     * Exécute les actions compensatoires côté Fourmizzz après l'annulation de la transaction
     * (annulation des convois créés pendant la transaction s'ils sont encore présents sur la page).
     *
     * @async
     * @returns {Promise<void>}
     */
    async executerActionsApresAnnuler() {
        const convoisCrees = this.creations.filter(obj => obj.constructor.name === 'Convoi');
        if (convoisCrees.length > 0) {
            console.log(`[Transaction] Annulation de convois détectée.`, convoisCrees);
            const convoisPage = this.fonctionnalite.getConvoisEnCoursDePage();
            const convoisPageIds = convoisPage.map(cp => cp.idAnnulation);
            for (const convoi of convoisCrees) {
                const idConvoi = await convoi.lire('Id Convoi');
                if (convoisPageIds.includes(idConvoi)) {
                    const $link = $j(`a[href*="commerce.php?annuler=${idConvoi}"]`);
                    console.log(`[Transaction] Clic sur le lien d'annulation pour le convoi ID ${idConvoi}`);
                    $link.get(0).click();
                }
            }
        }
    }

    /**
     * Vérifie l'état actuel sur le forum après une transaction pour détecter d'éventuelles
     * collisions avec un autre utilisateur. Les objets déjà altérés sont retirés des listes
     * de rollback afin de ne pas écraser une modification tierce.
     *
     * @async
     * @returns {Promise<String>} Le statut global : `'OK'`, `'COLLISION_TOTAL'` ou `'COLLISION_INCOHERENT'`.
     */
    async verifierEtatForum() {
        // Tableau de booléens (true = succès unitaire, false = échec unitaire)
        const resultatsUnitaires = [];

        // Détermine la liste unique des objets actifs (non supprimés et sans parent supprimé)
        const idSuppressions = new Set(this.suppressions.map(s => s.objet));
        const estExclu = (o) => idSuppressions.has(o) || (o.objetParent && idSuppressions.has(o.objetParent));
        const actifs = new Set();
        this.creations.forEach(o => { if (!estExclu(o)) actifs.add(o); });
        this.modifications.forEach(m => { if (!estExclu(m.objetForum)) actifs.add(m.objetForum); });
        this.transferts.forEach(t => { if (!estExclu(t.objetForum)) actifs.add(t.objetForum); });

        // Contrôle chaque objet actif selon les opérations qui lui ont été appliquées
        for (const objet of actifs) {
            const formatLieu = objet.getLastLocation();
            const estSujet = (formatLieu.lieu === 'titre');

            const inCreations = this.creations.includes(objet);
            const inModifications = this.modifications.some(m => m.objetForum === objet);
            const inTransferts = this.transferts.some(t => t.objetForum === objet);

            const tests = new Set();
            if (inCreations) {
                if (estSujet) {
                    tests.add('section');
                }
                tests.add('valeur');
            }
            if (inModifications) {
                tests.add('valeur');
            }
            if (inTransferts) {
                tests.add('section');
            }

            const stringForumInitial = await objet.genererStringParametres();

            let rafraichissementOk;
            try {
                rafraichissementOk = await objet.rafraichir(false, false);
            } catch (err) {
                rafraichissementOk = false;
            }

            let resValeur = true;
            let resSection = true;

            if (!rafraichissementOk) {
                if (tests.has('valeur')) {
                    resValeur = false;
                    resultatsUnitaires.push(false);
                }
                if (tests.has('section')) {
                    resSection = false;
                    resultatsUnitaires.push(false);
                }
            } else {
                const executerTest = async (nomTest) => {
                    if (nomTest === 'valeur') {
                        return await objet.genererStringParametres() === stringForumInitial;
                    }
                    if (nomTest === 'section') {
                        try {
                            const { sujets: sujetsSection } = await AccesForum.recupererSujetsSection(objet.idSection);
                            return sujetsSection.some(s => s.id === objet.idSujet);
                        } catch (err) {
                            return false;
                        }
                    }
                    return false;
                };

                for (const test of tests) {
                    const res = await executerTest(test);
                    if (test === 'valeur') {
                        resValeur = res;
                    } else if (test === 'section') {
                        resSection = res;
                    }
                    resultatsUnitaires.push(res);
                }
            }

            // Retire les opérations en collision des files de rollback pour préserver l'état tiers
            if (!resValeur) {
                if (inCreations) {
                    this.creations = this.creations.filter(o => o !== objet);
                }
                if (inModifications) {
                    this.modifications = this.modifications.filter(m => m.objetForum !== objet);
                }
            }
            if (!resSection) {
                if (inCreations) {
                    this.creations = this.creations.filter(o => o !== objet);
                }
                if (inTransferts) {
                    this.transferts = this.transferts.filter(t => t.objetForum !== objet);
                }
            }
        }

        if (resultatsUnitaires.length === 0) {
            return 'OK';
        }

        const nbSucces = resultatsUnitaires.filter(x => x === true).length;
        const nbEchecs = resultatsUnitaires.filter(x => x === false).length;

        if (nbEchecs === 0) {
            return 'OK';
        } else if (nbSucces === 0) {
            return 'COLLISION_TOTAL';
        } else {
            return 'COLLISION_INCOHERENT';
        }
    }
});
