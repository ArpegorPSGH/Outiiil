/*
 * Ressources.js
 * Paramètre de recensement stockant les ressources et le terrain de chasse du joueur.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant les stocks de nourriture, de matériaux et le terrain de chasse.
 *
 * @class Ressources
 * @extends ParametreObjetForum
 */
Utils.register(class Ressources extends ParametreObjetForum {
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
        { nom: 'Ressources', format: '(nom): (valeur) |' }
    ];

    /**
     * Valeur courante du paramètre (dictionnaire libellé de ressource → quantité).
     *
     * @type {Object<string, number>}
     */
    valeur = {
        'Nourriture': 0,
        'Matériaux': 0,
        'Terrain de Chasse': 0
    };
});