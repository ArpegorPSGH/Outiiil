/*
 * NiveauxRecherches.js
 * Attribut du joueur donnant les niveaux de recherches.
 **********************************************************************/

/**
 * Attribut du joueur donnant les niveaux de recherches.
 *
 * @class NiveauxRecherches
 * @extends AttributObjet
 */
Utils.register(class NiveauxRecherches extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Niveaux Recherches'];

    /**
     * Valeur courante de l'attribut (tableau de 10 niveaux, -1 pour non défini).
     *
     * @type {Array}
     */
    valeur = new Array(10).fill(-1);
});
