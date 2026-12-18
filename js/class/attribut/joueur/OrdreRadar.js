/*
 * OrdreRadar.js
 * Attribut du joueur donnant l'ordre Radar.
 **********************************************************************/

/**
 * Attribut du joueur donnant l'ordre Radar.
 *
 * @class OrdreRadar
 * @extends AttributObjet
 */
Utils.register(class OrdreRadar extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Ordre Radar'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
