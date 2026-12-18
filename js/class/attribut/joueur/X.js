/*
 * X.js
 * Attribut du joueur donnant la coordonnée X.
 **********************************************************************/

/**
 * Attribut du joueur donnant la coordonnée X.
 *
 * @class X
 * @extends AttributObjet
 */
Utils.register(class X extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['X'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
