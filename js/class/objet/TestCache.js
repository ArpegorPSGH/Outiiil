/**
 * TestCache.js
 * Objet forum factice dédié aux tests de section cachée.
 */

/**
 * Objet forum de test associé à une section cachée du forum.
 *
 * @class TestCache
 * @extends {ObjetForum}
 */
Utils.register(class TestCache extends ObjetForum {
    /**
     * Version logique métier de la classe TestCache.
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Historique des emplacements de stockage forum pour le test de visibilité cachée.
     * @type {Array<{section: string, lieu: string, visibilite: string}>}
     */
    static LOCATION_HISTORY = [{ section: 'Test Caché', lieu: 'titre', visibilite: 'caché' }];
});