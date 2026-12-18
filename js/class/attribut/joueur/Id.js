/*
 * Id.js
 * Attribut du joueur donnant l'identifiant du joueur.
 **********************************************************************/

/**
 * Attribut du joueur donnant l'identifiant du joueur.
 *
 * @class Id
 * @extends AttributObjet
 */
Utils.register(class Id extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Id'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
