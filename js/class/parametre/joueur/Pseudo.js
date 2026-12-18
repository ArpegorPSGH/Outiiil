/*
 * Pseudo.js
 * Paramètre de joueur indiquant son pseudo Fourmizzz.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant le pseudo du joueur.
 *
 * @class Pseudo
 * @extends ParametreObjetForum
 */
Utils.register(class Pseudo extends ParametreObjetForum {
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
    static TYPE_LIEN = 'joueur';

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'Pseudo', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (pseudo du joueur).
     *
     * @type {string}
     */
    valeur = '';
});
