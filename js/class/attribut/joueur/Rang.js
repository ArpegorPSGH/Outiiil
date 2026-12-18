/*
 * Rang.js
 * Attribut du joueur donnant le rang du joueur.
 **********************************************************************/

/**
 * Attribut du joueur donnant le rang du joueur.
 *
 * @class Rang
 * @extends AttributObjet
 */
Utils.register(class Rang extends AttributObjet {
    /**
     * Désactive le tri sur cette colonne dans les tableaux DataTables.
     *
     * @type {boolean}
     * @static
     */
    static SORTABLE_PAR_DEFAUT = false;

    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Rang'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {string}
     */
    valeur = '';
});
