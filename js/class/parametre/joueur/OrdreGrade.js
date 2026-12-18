/*
 * OrdreGrade.js
 * Paramètre de joueur indiquant l'ordre hiérarchique du grade.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant l'indice d'ordre numérique du grade du joueur.
 *
 * @class OrdreGrade
 * @extends ParametreObjetForum
 */
Utils.register(class OrdreGrade extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [{ nom: 'Ordre Grade', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (ordre hiérarchique du grade).
     *
     * @type {number}
     */
    valeur = 0;
});
