/*
 * NourritureRestante.js
 * Attribut calculé donnant la quantité de nourriture restante à livrer sur une commande.
 **********************************************************************/

/**
 * Attribut calculé représentant le solde de nourriture restante à livrer
 * pour une commande (Nourriture Demandée - Nourriture Livrée).
 *
 * @class NourritureRestante
 * @extends AttributObjet
 */
Utils.register(class NourritureRestante extends AttributObjet {
    /**
     * Historique des noms d'appel utilisés via lire().
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_APPEL = ['Nourriture Restante'];

    /**
     * Type d'affichage DataTables pour le tri et le formatage numérique avec grade.
     *
     * @type {string}
     * @static
     */
    static TYPE_AFFICHAGE = 'quantite-grade';

    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = [`Qté à livrer ${IMG_POMME}`];

    /**
     * Calcule la quantité de nourriture restante à livrer.
     *
     * @async
     * @override
     * @param {boolean} peutVoirDonneesRestreintes - Indique si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<number>} Quantité de nourriture restante.
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        // Lecture groupée des quantités demandée et déjà livrée pour calculer le reste à livrer
        const params = await this.objetParent.lire(['Nourriture Demandée', 'Nourriture Livrée'], peutVoirDonneesRestreintes);
        return params['Nourriture Demandée'] - params['Nourriture Livrée'];
    }
});
