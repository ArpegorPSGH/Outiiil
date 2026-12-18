/*
 * MateriauxLivres.js
 * Paramètre de commande indiquant la quantité de matériaux déjà livrée.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la quantité de matériaux livrée pour la commande.
 *
 * @class MateriauxLivres
 * @extends ParametreObjetForum
 */
Utils.register(class MateriauxLivres extends ParametreObjetForum {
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
    static NOM_APPEL = ['Matériaux Livrés'];

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'MatLiv', format: '(nom): (valeur) |' }];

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
    static NOM_AFFICHAGE = [`Qté Livrée ${IMG_MAT}`];

    /**
     * Valeur courante du paramètre (quantité de matériaux livrée).
     *
     * @type {number}
     */
    valeur = 0;
});
