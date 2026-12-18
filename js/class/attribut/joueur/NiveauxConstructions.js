/*
 * NiveauxConstructions.js
 * Attribut du joueur donnant les niveaux de constructions.
 **********************************************************************/

/**
 * Attribut du joueur donnant les niveaux de constructions.
 *
 * @class NiveauxConstructions
 * @extends AttributObjet
 */
Utils.register(class NiveauxConstructions extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Niveaux Constructions'];

    /**
     * Valeur courante de l'attribut (tableau de 13 niveaux, -1 pour non défini).
     *
     * @type {Array}
     */
    valeur = new Array(13).fill(-1);
});
