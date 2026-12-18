/*
 * Technologie.js
 * Attribut du joueur donnant la technologie.
 **********************************************************************/

/**
 * Attribut du joueur donnant la technologie.
 *
 * @class Technologie
 * @extends AttributObjet
 */
Utils.register(class Technologie extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Technologie'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
