/*
 * Coordonnees.js
 * Attribut du joueur calculant les coordonnées (x, y) depuis les attributs X et Y.
 **********************************************************************/

/**
 * Attribut du joueur calculant les coordonnées (x, y) depuis les attributs X et Y.
 *
 * @class Coordonnees
 * @extends AttributObjet
 */
Utils.register(class Coordonnees extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Coordonnées'];

    /**
     * Calcule les coordonnées au format (x, y).
     *
     * @async
     * @override
     * @param {boolean} peutVoirDonneesRestreintes - Indique si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<string>} Les coordonnées formatées.
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        // Lecture groupée des coordonnées X et Y
        const { x, y } = await this.objetParent.lire(['X', 'Y'], peutVoirDonneesRestreintes);
        return `(${x}, ${y})`;
    }
});
