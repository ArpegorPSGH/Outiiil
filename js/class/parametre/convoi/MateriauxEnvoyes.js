/*
 * MateriauxEnvoyes.js
 * Paramètre de convoi indiquant la quantité de matériaux transportée.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant la quantité de matériaux envoyée dans le convoi.
 *
 * @class MateriauxEnvoyes
 * @extends ParametreObjetForum
 */
Utils.register(class MateriauxEnvoyes extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [{ nom: 'Matériaux', format: '(nom): (valeur) |' }];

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
    static NOM_AFFICHAGE = [`Qté ${IMG_MAT}`];

    /**
     * Valeur courante du paramètre (quantité de matériaux envoyée).
     *
     * @type {number}
     */
    valeur = 0;
});
