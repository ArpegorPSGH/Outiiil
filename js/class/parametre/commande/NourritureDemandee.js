/*
 * NourritureDemandee.js
 * Paramètre de commande indiquant la quantité de nourriture demandée.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la quantité de nourriture demandée pour la commande.
 *
 * @class NourritureDemandee
 * @extends ParametreObjetForum
 */
Utils.register(class NourritureDemandee extends ParametreObjetForum {
    /**
     * Indique si la colonne est visible par défaut dans les tableaux DataTables.
     *
     * @static
     * @type {boolean}
     */
    static VISIBLE_PAR_DEFAUT = false;

    /**
     * Type d'affichage DataTables pour le tri et le formatage numérique avec grade.
     *
     * @static
     * @type {string}
     */
    static TYPE_AFFICHAGE = 'quantite-grade';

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
    static NOM_APPEL = ['Nourriture Demandée'];

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'NouDem', format: '(nom): (valeur) |' }];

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
    static NOM_AFFICHAGE = [`Qté Demandée ${IMG_POMME}`];

    /**
     * Valeur courante du paramètre (quantité de nourriture demandée).
     *
     * @type {number}
     */
    valeur = 0;
});
