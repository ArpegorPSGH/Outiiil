/*
 * Unites.js
 * Paramètre de recensement stockant les effectifs d'unités du joueur.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum associant chaque type d'unité Fourmizzz à son effectif.
 *
 * @class Unites
 * @extends ParametreObjetForum
 */
Utils.register(class Unites extends ParametreObjetForum {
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
        { nom: 'Unités', format: '(nom): (valeur) |' }
    ];

    /**
     * Valeur courante du paramètre (dictionnaire nom d'unité → effectif).
     *
     * @type {Object<string, number>}
     */
    // Initialisation à 0 pour chaque unité référencée dans la constante NOM_UNITES
    valeur = NOM_UNITES.reduce((acc, nom) => {
        acc[nom] = 0;
        return acc;
    }, {});
});
