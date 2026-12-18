/*
 * Colonise.js
 * Attribut du joueur indiquant si le joueur a colonisé.
 **********************************************************************/

/**
 * Attribut du joueur indiquant si le joueur a colonisé.
 *
 * @class Colonise
 * @extends AttributObjet
 */
Utils.register(class Colonise extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Colonisé'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {boolean}
     */
    valeur = false;
});
