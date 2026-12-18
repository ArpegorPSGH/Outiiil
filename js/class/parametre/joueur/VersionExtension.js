/*
 * VersionExtension.js
 * Paramètre de joueur indiquant la version d'Outiiil utilisée.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la version de l'extension installée chez le joueur.
 *
 * @class VersionExtension
 * @extends ParametreObjetForum
 */
Utils.register(class VersionExtension extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [{ nom: 'Version Extension', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (numéro de version de l'extension).
     *
     * @type {string}
     */
    valeur = '';
});
