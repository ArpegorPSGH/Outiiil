/*
 * TerrainDeChasse.js
 * Attribut du joueur donnant la surface de son terrain de chasse.
 **********************************************************************/

/**
 * Attribut du joueur donnant la surface de son terrain de chasse.
 *
 * @class TerrainDeChasse
 * @extends AttributObjet
 */
Utils.register(class TerrainDeChasse extends AttributObjet {
    /**
     * Type de données DataTables utilisé pour le tri et le formatage.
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
    static NOM_AFFICHAGE = ['Terrain de Chasse'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
