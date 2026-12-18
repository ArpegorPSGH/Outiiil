/*
 * IdConvoi.js
 * Paramètre de convoi identifiant le convoi de façon unique.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant l'identifiant numérique unique du convoi.
 *
 * @class IdConvoi
 * @extends ParametreObjetForum
 */
Utils.register(class IdConvoi extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [{ nom: 'Id Convoi', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (identifiant numérique du convoi).
     *
     * @type {number}
     */
    valeur = 0;
});
