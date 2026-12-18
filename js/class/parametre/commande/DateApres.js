/*
 * DateApres.js
 * Paramètre de commande indiquant la date minimale souhaitée pour la livraison.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la date après laquelle une commande doit être livrée.
 *
 * @class DateApres
 * @extends ParametreObjetForum
 */
Utils.register(class DateApres extends ParametreObjetForum {
    /**
     * Type d'affichage DataTables pour le tri et le rendu de la date.
     *
     * @static
     * @type {string}
     */
    static TYPE_AFFICHAGE = 'moment-D MMM YYYY';

    /**
     * Format d'affichage de la date.
     *
     * @static
     * @type {string}
     */
    static FORMAT_AFFICHAGE = 'D MMM YYYY';

    /**
     * Format de sérialisation de la date sur le forum.
     *
     * @static
     * @type {string}
     */
    static FORMAT_ENREGISTREMENT = 'YYYY-MM-DD';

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
    static NOM_APPEL = ['Date Après'];

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'DateApr', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (date au format moment).
     *
     * @type {moment.Moment}
     */
    valeur = moment();
});
