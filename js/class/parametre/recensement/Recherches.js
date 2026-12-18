/*
 * Recherches.js
 * Paramètre de recensement stockant les niveaux de recherches du joueur.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum associant chaque recherche Fourmizzz à son niveau.
 *
 * @class Recherches
 * @extends ParametreObjetForum
 */
Utils.register(class Recherches extends ParametreObjetForum {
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
    static FORMAT_HISTORY = [
        { nom: 'Recherches', format: '(nom): (valeur) |' }
    ];

    /**
     * Valeur courante du paramètre (dictionnaire nom de recherche → niveau).
     *
     * @type {Object<string, number>}
     */
    // Initialisation à 0 pour chaque recherche référencée dans la constante RECHERCHE
    valeur = RECHERCHE.reduce((acc, nom) => {
        acc[nom] = 0;
        return acc;
    }, {});
});