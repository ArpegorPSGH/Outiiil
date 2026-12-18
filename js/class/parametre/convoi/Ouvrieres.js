/*
 * Ouvrieres.js
 * Paramètre de convoi indiquant le nombre d'ouvrières mobilisées.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant le nombre d'ouvrières affectées au convoi.
 *
 * @class Ouvrieres
 * @extends ParametreObjetForum
 */
Utils.register(class Ouvrieres extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [{ nom: 'Ouvrières', format: '(nom): (valeur) |' }];

    /**
     * Libellé affiché lorsque l'accès à la donnée est restreint.
     *
     * @static
     * @type {string}
     */
    static STRING_RESTRICTION = 'Restreint';

    /**
     * Valeur courante du paramètre (nombre d'ouvrières).
     *
     * @type {number}
     */
    valeur = 0;
});
