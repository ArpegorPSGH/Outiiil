/*
 * Grade.js
 * Paramètre de joueur indiquant son grade dans l'alliance.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant le libellé du grade du joueur au sein de l'alliance.
 *
 * @class Grade
 * @extends ParametreObjetForum
 */
Utils.register(class Grade extends ParametreObjetForum {
    /**
     * Indique si la colonne est triable par défaut dans les tableaux DataTables.
     *
     * @static
     * @type {boolean}
     */
    static SORTABLE_PAR_DEFAUT = false;

    /**
     * Version de la logique métier du paramètre.
     *
     * @static
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'Grade', format: '(nom): (valeur) |' }];

    /**
     * Libellé affiché lorsque l'accès à la donnée est restreint.
     *
     * @static
     * @type {string}
     */
    static STRING_RESTRICTION = 'Restreint';

    /**
     * Valeur courante du paramètre (libellé du grade).
     *
     * @type {string}
     */
    valeur = '';
});
