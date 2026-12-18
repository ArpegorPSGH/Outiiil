/**
 * ParametreObjetForum.js
 * Classe mère abstraite des paramètres persistés sur le forum au sein d'un ObjetForum.
 */

/**
 * Représente un paramètre individuel sérialisé dans un sujet ou message du forum.
 * Gère le verrouillage concurrent lecture/chargement/écriture, la désérialisation multi-format
 * basée sur `FORMAT_HISTORY`, la migration de valeur et le contrôle d'accès restreint.
 *
 * @class ParametreObjetForum
 * @extends DonneeValidable
 */
Utils.register(class ParametreObjetForum extends DonneeValidable {
    /**
     * Configuration déclarative. Format d'enregistrement personnalisé (ex: 'YYYY-MM-DD').
     * Si `null`, pour les objets `moment`, la méthode `toISOString()` est utilisée.
     *
     * @static
     * @type {String|null}
     */
    static FORMAT_ENREGISTREMENT = null;

    /**
     * Configuration déclarative. Version de la logique de fonctionnement du paramètre.
     * Ex: `'1.0'`. Doit être surchargée dans chaque classe fille si le paramètre est versionné.
     *
     * @static
     * @type {String|null}
     */
    static VERSION_LOGIQUE = null;

    /**
     * Passe à `true` uniquement lorsque le paramètre a réussi à charger une valeur depuis le forum.
     *
     * @type {Boolean}
     */
    estCharge = false;

    /**
     * Passe à `true` si le paramètre a été modifié depuis le dernier chargement ou la dernière initialisation.
     *
     * @type {Boolean}
     */
    estModifie = true;

    // --- Mécanisme de verrouillage concurrent (lecteurs / chargeurs / écrivain exclusif) ---

    /**
     * Nombre de verrous de lecture actuellement actifs.
     *
     * @type {Number}
     * @private
     */
    #readLockCount = 0;

    /**
     * Nombre de verrous de chargement (`chargerDepuisString`) actuellement actifs.
     *
     * @type {Number}
     * @private
     */
    #loadLockCount = 0;

    /**
     * Indique si un verrou exclusif (`ecrire`) est actuellement actif.
     *
     * @type {Boolean}
     * @private
     */
    #exclusiveLockActive = false;

    /**
     * File d'attente des promesses de lecture (`lire`, `genererStringPourEnregistrement`).
     *
     * @type {Array<Function>}
     * @private
     */
    #waitingReaders = [];

    /**
     * File d'attente des promesses de chargement (`chargerDepuisString`).
     *
     * @type {Array<Function>}
     * @private
     */
    #waitingLoaders = [];

    /**
     * File d'attente des promesses d'écriture exclusive (`ecrire`).
     *
     * @type {Array<Function>}
     * @private
     */
    #waitingExclusives = [];

    /**
     * Acquiert un verrou de lecture sur l'instance du paramètre.
     * Autorise plusieurs lectures simultanées mais attend si un chargement ou une écriture
     * exclusive est actif ou en attente (évite la famine).
     *
     * @async
     * @returns {Promise<void>}
     * @private
     */
    async #acquireReadLock() {
        // Bloque si un écrivain ou un chargeur est actif ou déjà en file d'attente pour éviter leur famine
        if (this.#exclusiveLockActive || this.#loadLockCount > 0 || this.#waitingExclusives.length > 0 || this.#waitingLoaders.length > 0) {
            await new Promise(resolve => this.#waitingReaders.push(resolve));
        }
        this.#readLockCount++;
    }

    /**
     * Libère un verrou de lecture et réveille les opérations éligibles en attente.
     *
     * @private
     */
    #releaseReadLock() {
        this.#readLockCount--;
        this.#releaseWaitingOperations();
    }

    /**
     * Acquiert un verrou de chargement sur l'instance du paramètre.
     * Attend si une écriture exclusive ou des lectures sont actives ou en attente.
     *
     * @async
     * @returns {Promise<void>}
     * @private
     */
    async #acquireLoadLock() {
        // Bloque si un écrivain exclusif ou des lecteurs sont actifs ou en attente pour éviter la famine
        if (this.#exclusiveLockActive || this.#readLockCount > 0 || this.#waitingExclusives.length > 0 || this.#waitingReaders.length > 0) {
            await new Promise(resolve => this.#waitingLoaders.push(resolve));
        }
        this.#loadLockCount++;
    }

    /**
     * Libère un verrou de chargement et réveille les opérations éligibles en attente.
     *
     * @private
     */
    #releaseLoadLock() {
        this.#loadLockCount--;
        this.#releaseWaitingOperations();
    }

    /**
     * Acquiert un verrou exclusif (`ecrire`) sur l'instance du paramètre.
     * Attend la libération de tout verrou actif (lecture, chargement ou écriture).
     *
     * @async
     * @returns {Promise<void>}
     * @private
     */
    async #acquireExclusiveLock() {
        // Une écriture exclusive exige l'absence totale d'autres verrous actifs
        if (this.#exclusiveLockActive || this.#readLockCount > 0 || this.#loadLockCount > 0) {
            await new Promise(resolve => this.#waitingExclusives.push(resolve));
        }
        this.#exclusiveLockActive = true;
    }

    /**
     * Libère un verrou exclusif et réveille les opérations éligibles en attente.
     *
     * @private
     */
    #releaseExclusiveLock() {
        this.#exclusiveLockActive = false;
        this.#releaseWaitingOperations();
    }

    /**
     * Ordonnance la reprise des opérations en attente selon la priorité :
     * écriture exclusive > chargements > lectures.
     *
     * @private
     */
    #releaseWaitingOperations() {
        // Priorité absolue aux verrous exclusifs
        if (this.#waitingExclusives.length > 0 && !this.#exclusiveLockActive && this.#readLockCount === 0 && this.#loadLockCount === 0) {
            this.#waitingExclusives.shift()();
            return;
        }

        // À défaut d'écriture exclusive, réveille tous les chargeurs en attente s'il n'y a plus de lecteurs
        if (this.#waitingLoaders.length > 0 && !this.#exclusiveLockActive && this.#readLockCount === 0) {
            while (this.#waitingLoaders.length > 0 && !this.#exclusiveLockActive && this.#readLockCount === 0) {
                this.#waitingLoaders.shift()();
            }
            return;
        }

        // En dernier lieu, réveille tous les lecteurs en attente s'il n'y a plus de chargeurs
        if (this.#waitingReaders.length > 0 && !this.#exclusiveLockActive && this.#loadLockCount === 0) {
            while (this.#waitingReaders.length > 0 && !this.#exclusiveLockActive && this.#loadLockCount === 0) {
                this.#waitingReaders.shift()();
            }
            return;
        }
    }

    // --- Versionnement, chargement, sérialisation et accès aux données ---

    /**
     * Délègue la vérification de compatibilité de version au `GestionnaireVersions`.
     *
     * @async
     * @returns {Promise<Boolean>} Le verdict de la vérification de compatibilité.
     */
    async verifierVersionSuffisante() {
        return await gestionnaireVersions.verifierCompatibiliteParametre(this);
    }

    /**
     * Peuple la valeur du paramètre en parsant une chaîne de caractères issue du forum.
     * Teste chaque entrée de `FORMAT_HISTORY` pour retenir la correspondance la plus courte,
     * tente un parsing JSON, applique `_migrerValeur()`, puis valide avec `checkValeur()`.
     *
     * @async
     * @param {String} contenu - La chaîne brute à parser.
     * @param {Boolean} [respecterInitiales=false] - Si `true`, ne remplace pas une valeur fournie à la création de l'objet parent.
     * @returns {Promise<Boolean>} `true` si le chargement et la validation ont réussi, `false` sinon.
     */
    async chargerDepuisString(contenu, respecterInitiales = false) {
        await this.#acquireLoadLock();
        try {
            let meilleureValeurExtraite = null;

            // Recherche de la correspondance la plus courte parmi tous les formats historiques
            // afin d'éviter qu'un motif trop permissif n'absorbe les paramètres voisins
            for (const formatInfo of this.constructor.FORMAT_HISTORY) {
                console.log(`[${this.constructor.name}] Tentative d'extraction avec le format:`, formatInfo);
                const formatTrime = formatInfo.format.trim();
                const nomTrime = formatInfo.nom.trim();

                const formatAvecNom = formatTrime.replace('(nom)', nomTrime.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
                let [prefix, suffix] = formatAvecNom.split('(valeur)');
                if (prefix === undefined || suffix === undefined) {
                    console.log(`[${this.constructor.name}] Format invalide (manque '(valeur)'): "${formatInfo.format}"`);
                    continue;
                }

                prefix = prefix.trim();
                suffix = suffix.trim();

                const regex = new RegExp(`${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(.*?)${suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 's');
                const match = contenu.match(regex);

                if (match && match[1] !== undefined) {
                    const valeurExtraite = match[1];
                    console.log(`[${this.constructor.name}] Valeur extraite: "${valeurExtraite}"`);
                    if (meilleureValeurExtraite === null || valeurExtraite.length < meilleureValeurExtraite.length) {
                        meilleureValeurExtraite = valeurExtraite;
                        console.log(`[${this.constructor.name}] Nouvelle meilleure valeur extraite: "${meilleureValeurExtraite}"`);
                    }
                }
            }

            if (meilleureValeurExtraite === null) {
                console.warn(`[${this.constructor.name}] Aucun format n'a pu extraire de valeur.`);
                return false;
            }

            // Parsing JSON avec repli en chaîne brute si la valeur n'est pas sérialisée en JSON
            let valeurAParser;
            try {
                valeurAParser = JSON.parse(meilleureValeurExtraite.trim());
            } catch (e) {
                valeurAParser = meilleureValeurExtraite.trim();
                const strTrimee = valeurAParser;
                if (strTrimee.startsWith('{') || strTrimee.startsWith('[')) {
                    console.log(`[${this.constructor.name}] Le parsing JSON a échoué pour la valeur extraite qui semble être un objet/tableau: "${strTrimee}". La valeur sera traitée comme une chaîne brute.`);
                } else {
                    console.log(`[${this.constructor.name}] Valeur lue comme chaîne brute: "${strTrimee}"`);
                }
            }

            // Étape de migration : convertit l'ancienne valeur parsée vers le format actuel si nécessaire
            const valeurMigree = await this._migrerValeur(valeurAParser);

            if (valeurMigree === null || typeof valeurMigree === 'undefined') {
                console.error(`[${this.constructor.name}] La migration a retourné une valeur nulle ou indéfinie, chargement annulé.`);
                return false;
            }

            const aEteMigre = JSON.stringify(valeurAParser) !== JSON.stringify(valeurMigree);

            if (aEteMigre) {
                console.log(`[${this.constructor.name}] La valeur a été migrée, estModifie sera à true.`);
            }

            // Validation et mise à jour de l'état en respectant éventuellement les données initiales
            const checkResult = this.checkValeur(valeurMigree);
            if (checkResult.success) {
                this.estCharge = true;
                if (respecterInitiales && this.objetParent.donneesInitiales.has(this)) {
                    return true;
                }
                if (JSON.stringify(this.valeur) !== JSON.stringify(checkResult.value)) {
                    console.log(`[${this.constructor.name}] La valeur a été modifiée. Valeur avant : ${this.valeur}. Valeur après : ${checkResult.value}.`);
                    this.estModifie = true;
                }
                this.valeur = checkResult.value;
                console.log('valeur enregistrée: ', checkResult.value);
                return true;
            } else {
                // Le format correspondait mais la validation a échoué : ne pas écraser la valeur existante
                return false;
            }
        } finally {
            this.#releaseLoadLock();
        }
    }

    /**
     * Méthode protégée à surcharger dans les classes filles pour migrer une valeur chargée
     * d'un ancien format vers le format actuel du paramètre.
     *
     * @async
     * @protected
     * @param {*} valeurChargee - La valeur parsée depuis le forum.
     * @returns {Promise<*>} La valeur migrée vers le format actuel.
     */
    async _migrerValeur(valeurChargee) {
        // Par défaut, aucune migration n'est effectuée : la valeur est retournée telle quelle
        return valeurChargee;
    }

    /**
     * Retourne la chaîne de caractères formatée pour ce paramètre selon la dernière entrée
     * de `FORMAT_HISTORY`.
     *
     * @async
     * @returns {Promise<String>} La chaîne formatée prête à être enregistrée sur le forum.
     */
    async genererStringPourEnregistrement() {
        await this.#acquireReadLock();
        try {
            const dernierFormatInfo = this.constructor.FORMAT_HISTORY[this.constructor.FORMAT_HISTORY.length - 1];
            let valeurStringifiee;

            // Gère la sérialisation spécifique des dates moment, objets/tableaux JSON et primitives
            if (moment.isMoment(this.valeur)) {
                valeurStringifiee = this.constructor.FORMAT_ENREGISTREMENT
                    ? this.valeur.format(this.constructor.FORMAT_ENREGISTREMENT)
                    : this.valeur.toISOString();
            } else if (typeof this.valeur === 'object' && this.valeur !== null) {
                valeurStringifiee = JSON.stringify(this.valeur);
            } else {
                valeurStringifiee = String(this.valeur);
            }
            let str = dernierFormatInfo.format.replace('(nom)', dernierFormatInfo.nom);
            str = str.replace('(valeur)', valeurStringifiee);
            return str;
        } finally {
            this.#releaseReadLock();
        }
    }

    /**
     * Met à jour la valeur interne du paramètre après validation par `checkValeur()`.
     *
     * @async
     * @param {*} nouvelleValeur - La nouvelle valeur à enregistrer.
     * @returns {Promise<Boolean>} `true` si la valeur est valide et a été écrite, `false` sinon.
     */
    async ecrire(nouvelleValeur) {
        await this.#acquireExclusiveLock();
        try {
            const checkResult = this.checkValeur(nouvelleValeur);
            if (checkResult.success) {
                if (this.valeur !== checkResult.value) {
                    this.valeur = checkResult.value;
                    this.estModifie = true;
                }
                return true;
            }
            console.warn(`[${this.constructor.name}] La nouvelle valeur fournie pour ecrire n'est pas valide.`);
            return false;
        } finally {
            this.#releaseExclusiveLock();
        }
    }

    /**
     * Fournit un accès en lecture à la valeur du paramètre en respectant les restrictions d'accès.
     * Si la donnée est restreinte et que l'utilisateur n'a pas les droits, lève une `ErreurRestriction`.
     *
     * @async
     * @param {Boolean} [peutVoirDonneesRestreintes=true] - Indique si l'utilisateur possède les droits requis.
     * @returns {Promise<*>} La valeur actuelle du paramètre.
     * @throws {ErreurRestriction} Si le paramètre est restreint et que l'utilisateur n'a pas les droits.
     */
    async lire(peutVoirDonneesRestreintes = true) {
        await this.#acquireReadLock();
        try {
            // Vérifie le droit de consultation avant d'exposer une valeur marquée comme restreinte
            if (this.constructor.STRING_RESTRICTION !== null && !peutVoirDonneesRestreintes) {
                const valeurRestreinte = this._appliquerRestriction(this.valeur);
                const err = new ErreurRestriction(`Accès restreint au paramètre ${this.constructor.getDernierNom()}`);
                err.donnees = valeurRestreinte;
                throw err;
            }
            return this.valeur;
        } finally {
            this.#releaseReadLock();
        }
    }
});
