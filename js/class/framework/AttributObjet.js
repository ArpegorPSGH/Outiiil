// AttributObjet.js - Classe mère des attributs (statiques ou calculés) d'un ObjetForum.

/**
 * Classe mère pour les attributs d'un ObjetForum.
 * Encapsule le nom affiché, la valeur courante et la méthode de calcul éventuelle.
 *
 * @class AttributObjet
 * @extends DonneeValidable
 */
Utils.register(class AttributObjet extends DonneeValidable {

    // --- Configuration statique ---

    /**
     * Chaîne à afficher si l'accès est restreint (ou null si aucune restriction).
     * Peut être surchargée dans les classes filles si nécessaire.
     *
     * @static
     * @type {string|null}
     */
    static STRING_RESTRICTION = 'Restreint';

    /**
     * Définit si l'attribut doit être pris en compte lors de la prise d'empreinte (onActionSecurisee).
     *
     * @static
     * @type {boolean}
     */
    static EST_INCLUS_DANS_EMPREINTE = true;

    // --- Lecture et écriture ---

    /**
     * Obtient la valeur de l'attribut.
     * Si l'attribut est calculé (calculerValeur surchargé), appelle la méthode de calcul sécurisé.
     * Sinon, retourne directement la valeur stockée.
     *
     * @async
     * @param {boolean} [peutVoirDonneesRestreintes=true] - Si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<*>} La valeur de l'attribut.
     * @throws {Error} Propage toute erreur technique autre qu'ErreurRestriction lors d'un calcul.
     */
    async lire(peutVoirDonneesRestreintes = true) {
        // Délégation vers le calcul sécurisé si la classe fille surcharge calculerValeur
        if (this.estCalcule()) {
            return await this.#invoquerCalculSecurise(peutVoirDonneesRestreintes);
        }
        return this.valeur;
    }

    /**
     * Vérifie si l'attribut est calculé en détectant si calculerValeur a été surchargé.
     *
     * @returns {boolean} True si calculerValeur a été surchargé par une classe fille.
     */
    estCalcule() {
        // Compare la référence de méthode à celle du prototype mère pour éviter un drapeau statique dédié
        return this.calculerValeur !== AttributObjet.prototype.calculerValeur;
    }

    /**
     * Méthode de calcul de la valeur de l'attribut.
     * À surcharger dans les classes filles pour les attributs calculés.
     *
     * @async
     * @param {boolean} peutVoirDonneesRestreintes - Si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<*>} La valeur calculée.
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        return this.valeur;
    }

    /**
     * Modifie la valeur de l'attribut après validation du type.
     * Bloque la modification si l'attribut est calculé.
     *
     * @async
     * @param {*} nouvelleValeur - La nouvelle valeur à assigner.
     * @returns {Promise<boolean>} True si la modification a réussi, false sinon.
     */
    async ecrire(nouvelleValeur) {
        // Un attribut calculé est en lecture seule car sa valeur dérive d'autres données
        if (this.estCalcule()) {
            console.warn(`[${this.constructor.name}] Impossible de modifier un attribut calculé.`);
            return false;
        }
        // Vérification de la conformité de type par rapport au schéma de valeur par défaut
        const checkResult = this.checkValeur(nouvelleValeur);
        if (!checkResult.success) {
            console.warn(`[${this.constructor.name}] La nouvelle valeur n'est pas valide.`);
            return false;
        }
        this.valeur = checkResult.value;
        return true;
    }

    // --- Calcul sécurisé ---

    /**
     * Invoque de manière sécurisée la méthode de calcul d'un attribut.
     * Gère les erreurs de restriction (dues à des dépendances restreintes) et les valeurs incalculables.
     *
     * @async
     * @param {boolean} peutVoirDonneesRestreintes - Si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<*>} La valeur calculée, ou une chaîne indiquant une restriction ou une valeur incalculable.
     * @throws {Error} Propage toute erreur technique autre qu'ErreurRestriction.
     * @private
     */
    async #invoquerCalculSecurise(peutVoirDonneesRestreintes) {
        try {
            const resultat = await this.calculerValeur(peutVoirDonneesRestreintes);
            // Sécurité supplémentaire : si le calcul produit NaN, null ou undefined sans lever d'exception, retourner un libellé lisible
            if (Number.isNaN(resultat) || resultat === null || typeof resultat === 'undefined') {
                return '<i>Incalculable</i>';
            }
            return resultat;
        } catch (error) {
            // Ne capturer que les erreurs de restriction ; toute autre erreur technique doit remonter
            if (error instanceof ErreurRestriction) {
                // Les dépendances sous-jacentes sont restreintes : appliquer récursivement la restriction sur la structure par défaut
                console.log(`[${this.constructor.name}] Le calcul a échoué à cause de données restreintes : ${error.message}`);
                return this._appliquerRestriction(this.valeur);
            }
            throw error;
        }
    }
});
