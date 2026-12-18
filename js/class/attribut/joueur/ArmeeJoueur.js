/*
 * ArmeeJoueur.js
 * Attribut du joueur donnant l'armée du joueur.
 **********************************************************************/

/**
 * Attribut du joueur donnant l'armée du joueur.
 *
 * @class ArmeeJoueur
 * @extends AttributObjet
 */
Utils.register(class ArmeeJoueur extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Armée'];

    /**
     * Indique si l'attribut participe à la prise d'empreinte (onActionSecurisee).
     *
     * @type {boolean}
     * @static
     */
    static EST_INCLUS_DANS_EMPREINTE = false;

    /**
     * Valeur courante de l'attribut.
     *
     * @type {Armee}
     */
    valeur = new Armee();
});
