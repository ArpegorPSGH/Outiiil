/*
 * EtatCommande.js
 * Paramètre de commande indiquant l'état courant de la commande.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant le code numérique de l'état de la commande.
 *
 * @class EtatCommande
 * @extends ParametreObjetForum
 */
Utils.register(class EtatCommande extends ParametreObjetForum {
    /**
     * Mapping permettant de traduire les codes d'état en libellés lisibles.
     *
     * @static
     * @type {Object<string, number>}
     */
    static ENUM = ETAT_COMMANDE;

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
    static FORMAT_HISTORY = [{ nom: 'État', format: '(nom): (valeur) |' }];

    /**
     * Valeur courante du paramètre (code numérique de ETAT_COMMANDE).
     *
     * @type {number}
     */
    valeur = ETAT_COMMANDE['Nouvelle'];
});
