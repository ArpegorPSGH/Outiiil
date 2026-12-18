/*
 * DroitsFourmizzz.js
 * Attribut du joueur donnant les droits Fourmizzz.
 **********************************************************************/

/**
 * Attribut du joueur donnant les droits Fourmizzz.
 *
 * @class DroitsFourmizzz
 * @extends AttributObjet
 */
Utils.register(class DroitsFourmizzz extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Droits Fourmizzz'];

    /**
     * Valeur courante de l'attribut (dictionnaire des droits et de leur état).
     *
     * @type {Object}
     */
    valeur = {
        'Voir les candidatures': false,
        'Gérer les candidatures': false,
        'Envoyer des messages collectif': false,
        'Gérer la diplomatie': false,
        'Voir les forums cachés': false,
        'Voir les forums restreints': false,
        'Administrer le forum': false,
        "Administrer l'alliance": false
    };
});
