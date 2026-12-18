/*
 * DateCommande.js
 * Paramètre de commande indiquant la date de création de la commande.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la date à laquelle la commande a été passée.
 *
 * @class DateCommande
 * @extends ParametreObjetForum
 */
Utils.register(class DateCommande extends ParametreObjetForum {
    /**
     * Indique si la colonne est visible par défaut dans les tableaux DataTables.
     *
     * @static
     * @type {boolean}
     */
    static VISIBLE_PAR_DEFAUT = false;

    /**
     * Type d'affichage DataTables pour le tri et le rendu de la date.
     *
     * @static
     * @type {string}
     */
    static TYPE_AFFICHAGE = 'moment-D MMM YYYY';

    /**
     * Version de la logique métier du paramètre.
     *
     * @static
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Historique des noms d'appel utilisés via lire() / ecrire().
     *
     * @static
     * @type {Array<string>}
     */
    static NOM_APPEL = ['Date Commande'];

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'DateCmd', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (date au format moment).
     *
     * @type {moment.Moment}
     */
    valeur = moment();
});
