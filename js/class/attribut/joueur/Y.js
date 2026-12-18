/*
 * Y.js
 * Attribut du joueur donnant la coordonnée Y.
 **********************************************************************/

/**
 * Attribut du joueur donnant la coordonnée Y.
 *
 * @class Y
 * @extends AttributObjet
 */
Utils.register(class Y extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Y'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
