/*
 * DateArrivee.js
 * Paramètre de convoi indiquant la date et l'heure d'arrivée du convoi.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la date d'arrivée prévue d'un convoi.
 *
 * @class DateArrivee
 * @extends ParametreObjetForum
 */
Utils.register(class DateArrivee extends ParametreObjetForum {
    /**
     * Type d'affichage DataTables pour le tri et le rendu de la date et de l'heure.
     *
     * @static
     * @type {string}
     */
    static TYPE_AFFICHAGE = 'moment-D MMM [à] HH[h]mm';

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
    static FORMAT_HISTORY = [{ nom: 'Date Arrivée', format: '(nom): (valeur) |' }];

    /**
     * Libellé affiché lorsque l'accès à la donnée est restreint.
     *
     * @static
     * @type {string}
     */
    static STRING_RESTRICTION = 'Restreint';

    /**
     * Valeur courante du paramètre (date d'arrivée au format moment).
     *
     * @type {moment.Moment}
     */
    valeur = moment();
});
