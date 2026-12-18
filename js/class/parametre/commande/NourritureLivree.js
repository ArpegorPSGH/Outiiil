/*
 * NourritureLivree.js
 * Paramètre de commande indiquant la quantité de nourriture déjà livrée.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la quantité de nourriture livrée pour la commande.
 *
 * @class NourritureLivree
 * @extends ParametreObjetForum
 */
Utils.register(class NourritureLivree extends ParametreObjetForum {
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
    static NOM_APPEL = ['Nourriture Livrée'];

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'NouLiv', format: '(nom): (valeur) |' }];

    /**
     * Libellé affiché lorsque l'accès à la donnée est restreint.
     *
     * @static
     * @type {string}
     */
    static STRING_RESTRICTION = 'Restreint';

    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @static
     * @type {Array<string>}
     */
    static NOM_AFFICHAGE = [`Qté Livrée ${IMG_POMME}`];

    /**
     * Valeur courante du paramètre (quantité de nourriture livrée).
     *
     * @type {number}
     */
    valeur = 0;
});
