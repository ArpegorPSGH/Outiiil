/*
 * Nourriture.js
 * Attribut du joueur donnant la nourriture.
 **********************************************************************/

/**
 * Attribut du joueur donnant la nourriture.
 *
 * @class Nourriture
 * @extends AttributObjet
 */
Utils.register(class Nourriture extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Nourriture'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {number}
     */
    valeur = -1;
});
