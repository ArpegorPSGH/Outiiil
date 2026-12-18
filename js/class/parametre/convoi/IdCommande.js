/*
 * IdCommande.js
 * Paramètre de convoi référençant l'identifiant de la commande associée.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant l'identifiant de la commande liée au convoi.
 *
 * @class IdCommande
 * @extends ParametreObjetForum
 */
Utils.register(class IdCommande extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [{ nom: 'Id Commande', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (identifiant numérique de la commande).
     *
     * @type {number}
     */
    valeur = 0;
});
