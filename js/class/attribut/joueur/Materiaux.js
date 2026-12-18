/*
 * Materiaux.js
 * Attribut du joueur donnant les matériaux.
 **********************************************************************/

/**
 * Attribut du joueur donnant les matériaux.
 *
 * @class Materiaux
 * @extends AttributObjet
 */
Utils.register(class Materiaux extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Matériaux'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
