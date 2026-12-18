/*
 * MateriauxRestants.js
 * Attribut calculé donnant la quantité de matériaux restants à livrer sur une commande.
 **********************************************************************/

/**
 * Attribut calculé représentant le solde de matériaux restants à livrer
 * pour une commande (Matériaux Demandés - Matériaux Livrés).
 *
 * @class MateriauxRestants
 * @extends AttributObjet
 */
Utils.register(class MateriauxRestants extends AttributObjet {
    /**
     * Historique des noms d'appel utilisés via lire().
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_APPEL = ['Matériaux Restants'];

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
    static NOM_AFFICHAGE = [`Qté à livrer ${IMG_MAT}`];

    /**
     * Calcule la quantité de matériaux restants à livrer.
     *
     * @async
     * @override
     * @param {boolean} peutVoirDonneesRestreintes - Indique si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<number>} Quantité de matériaux restants.
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        // Lecture groupée des quantités demandée et déjà livrée pour calculer le reste à livrer
        const params = await this.objetParent.lire(['Matériaux Demandés', 'Matériaux Livrés'], peutVoirDonneesRestreintes);
        return params['Matériaux Demandés'] - params['Matériaux Livrés'];
    }
});
