/**
 * TestRestreint.js
 * Objet forum factice dédié aux tests de section restreinte.
 */

/**
 * Objet forum de test associé à une section restreinte du forum.
 *
 * @class TestRestreint
 * @extends {ObjetForum}
 */
Utils.register(class TestRestreint extends ObjetForum {
    /**
     * Version logique métier de la classe TestRestreint.
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Historique des emplacements de stockage forum pour le test de visibilité restreinte.
     * @type {Array<{section: string, lieu: string, visibilite: string}>}
     */
    static LOCATION_HISTORY = [{ section: 'Test Restreint', lieu: 'titre', visibilite: 'restreint' }];
});