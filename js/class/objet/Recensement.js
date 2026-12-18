/**
 * Recensement.js
 * Définition de l'objet forum Recensement stockant un instantané de profil joueur.
 */

/**
 * Classe pour créer et gérer un recensement, conforme au framework ObjetForum.
 * Un recensement est un message sur le forum associé à un sujet de joueur.
 *
 * @class Recensement
 * @extends {ObjetForum}
 */
Utils.register(class Recensement extends ObjetForum {
    /**
     * Version logique métier de la classe Recensement.
     * @static
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Historique des emplacements de stockage forum du recensement (toujours en message).
     * @static
     * @type {Array<{section: string, lieu: string, visibilite: string}>}
     */
    static LOCATION_HISTORY = [{ section: 'Membres Outiiil', lieu: 'message', visibilite: 'caché' }];

    /**
     * Séparateur utilisé entre les paramètres lors de la sérialisation d'un recensement.
     * @static
     * @type {string}
     */
    static SEPARATEUR_PARAMETRES = '\n';

    /**
     * Historique des jeux de classes de paramètres du recensement par version.
     * @static
     * @type {Array<Array<Function>>}
     */
    static PARAMETRES_OBJET = [
        [
            Ressources,
            Constructions,
            Recherches,
            Unites,
            DateRecensement
        ]
    ];
});