/*
 * NourritureEnvoyee.js
 * Paramètre de convoi indiquant la quantité de nourriture transportée.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la quantité de nourriture envoyée dans le convoi.
 *
 * @class NourritureEnvoyee
 * @extends ParametreObjetForum
 */
Utils.register(class NourritureEnvoyee extends ParametreObjetForum {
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
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'Nourriture', format: '(nom): (valeur) |' }];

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
    static NOM_AFFICHAGE = [`Qté ${IMG_POMME}`];

    /**
     * Valeur courante du paramètre (quantité de nourriture envoyée).
     *
     * @type {number}
     */
    valeur = 0;
});
