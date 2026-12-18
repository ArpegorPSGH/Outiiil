/*
 * TagAlliance.js
 * Attribut du joueur donnant le tag de l'alliance.
 **********************************************************************/

/**
 * Attribut du joueur donnant le tag de l'alliance.
 *
 * @class TagAlliance
 * @extends AttributObjet
 */
Utils.register(class TagAlliance extends AttributObjet {
    /**
     * Indique si la colonne est visible par défaut dans les tableaux DataTables.
     *
     * @type {boolean}
     * @static
     */
    static VISIBLE_PAR_DEFAUT = true;

    /**
     * Indique si la colonne est triable par défaut dans les tableaux DataTables.
     *
     * @type {boolean}
     * @static
     */
    static SORTABLE_PAR_DEFAUT = true;

    /**
     * Type de lien automatique appliqué lors de l'affichage.
     *
     * @type {string}
     * @static
     */
    static TYPE_LIEN = 'alliance';

    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Tag Alliance'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {string}
     */
    valeur = '';
});
