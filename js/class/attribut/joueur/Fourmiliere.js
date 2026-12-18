/*
 * Fourmiliere.js
 * Attribut du joueur donnant la fourmilière.
 **********************************************************************/

/**
 * Attribut du joueur donnant la fourmilière.
 *
 * @class Fourmiliere
 * @extends AttributObjet
 */
Utils.register(class Fourmiliere extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Fourmilière'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
