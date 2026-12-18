/*
 * Expediteur.js
 * Paramètre de convoi indiquant le pseudo du joueur expéditeur.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant le pseudo du joueur expéditeur du convoi.
 *
 * @class Expediteur
 * @extends ParametreObjetForum
 */
Utils.register(class Expediteur extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [{ nom: 'Expéditeur', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (pseudo de l'expéditeur).
     *
     * @type {string}
     */
    valeur = '';
});
