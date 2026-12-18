/*
 * DateRecensement.js
 * Paramètre de recensement indiquant la date de prise du recensement.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la date et l'heure du recensement.
 *
 * @class DateRecensement
 * @extends ParametreObjetForum
 */
Utils.register(class DateRecensement extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [{ nom: 'Date Recensement', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (date du recensement au format moment).
     *
     * @type {moment.Moment}
     */
    valeur = moment();
});
