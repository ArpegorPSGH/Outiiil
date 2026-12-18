/*
 * AllianceRattachement.js
 * Paramètre de joueur indiquant son alliance de rattachement.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant le tag de l'alliance de rattachement du joueur.
 *
 * @class AllianceRattachement
 * @extends ParametreObjetForum
 */
Utils.register(class AllianceRattachement extends ParametreObjetForum {
    /**
     * Version de la logique métier du paramètre.
     *
     * @static
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Type de lien automatique appliqué lors de l'affichage.
     *
     * @static
     * @type {string}
     */
    static TYPE_LIEN = 'alliance';

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'Alliance Rattachement', format: '(nom): (valeur) |' }];

    /**
     * Libellé affiché lorsque l'accès à la donnée est restreint.
     *
     * @static
     * @type {string}
     */
    static STRING_RESTRICTION = 'Restreint';

    /**
     * Valeur courante du paramètre (tag de l'alliance de rattachement).
     *
     * @type {string}
     */
    valeur = '';
});