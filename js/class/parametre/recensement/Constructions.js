/*
 * Constructions.js
 * Paramètre de recensement stockant les niveaux de constructions du joueur.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum associant chaque construction Fourmizzz à son niveau.
 *
 * @class Constructions
 * @extends ParametreObjetForum
 */
Utils.register(class Constructions extends ParametreObjetForum {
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
        { nom: 'Constructions', format: '(nom): (valeur) |' }
    ];

    /**
     * Valeur courante du paramètre (dictionnaire nom de construction → niveau).
     *
     * @type {Object<string, number>}
     */
    // Initialisation à 0 pour chaque construction référencée dans la constante CONSTRUCTION
    valeur = CONSTRUCTION.reduce((acc, nom) => {
        acc[nom] = 0;
        return acc;
    }, {});
});