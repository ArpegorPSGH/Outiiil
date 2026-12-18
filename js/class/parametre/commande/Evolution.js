/*
 * Evolution.js
 * Paramètre de commande indiquant l'évolution ciblée par la commande.
 **********************************************************************/

/**
 * Paramètre d'ObjetForum stockant l'évolution (construction, recherche ou ressource) liée à la commande.
 *
 * @class Evolution
 * @extends ParametreObjetForum
 */
Utils.register(class Evolution extends ParametreObjetForum {
    /**
     * Liste des libellés d'évolution possibles pour l'affichage.
     *
     * @static
     * @type {Array<string>}
     */
    static ENUM = EVOLUTION;

    /**
     * Indique si la colonne est visible par défaut dans les tableaux DataTables.
     *
     * @static
     * @type {boolean}
     */
    static VISIBLE_PAR_DEFAUT = false;

    /**
     * Version de la logique métier du paramètre.
     *
     * @static
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Historique des noms d'appel utilisés via lire() / ecrire().
     *
     * @static
     * @type {Array<string>}
     */
    static NOM_APPEL = ['Évolution'];

    /**
     * Historique des formats de sérialisation sur le forum.
     *
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom: 'Évo', format: '(nom): (valeur) |' }];

    /**
     * Libellé affiché lorsque l'accès à la donnée est restreint.
     *
     * @static
     * @type {string}
     */
    static STRING_RESTRICTION = 'Restreint';

    /**
     * Valeur courante du paramètre (nom ou identifiant de l'évolution).
     *
     * @type {string}
     */
    valeur = '';
});
