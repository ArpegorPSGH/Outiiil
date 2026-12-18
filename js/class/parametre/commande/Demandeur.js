/*
 * Demandeur.js
 * Paramètre de commande indiquant le pseudo du joueur demandeur.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant le pseudo du joueur ayant émis la commande.
 *
 * @class Demandeur
 * @extends ParametreObjetForum
 */
Utils.register(class Demandeur extends ParametreObjetForum {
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
     * Historique des noms d'appel utilisés via lire() / ecrire().
     *
     * @static
     * @type {Array<string>}
     */
    static NOM_APPEL = ['Demandeur'];

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'Dem', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (pseudo du demandeur).
     *
     * @type {string}
     */
    valeur = '';
});
