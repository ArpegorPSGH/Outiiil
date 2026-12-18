/**
 * TestVisible.js
 * Objet forum factice dédié aux tests de section visible et de migration d'emplacement.
 */

/**
 * Objet forum de test associé à une section visible du forum (avec historique multi-emplacements).
 *
 * @class TestVisible
 * @extends {ObjetForum}
 */
Utils.register(class TestVisible extends ObjetForum {
    /**
     * Version logique métier de la classe TestVisible.
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Historique des emplacements de stockage forum pour le test de visibilité et de déplacement.
     * @type {Array<{section: string, lieu: string, visibilite: string}>}
     */
    static LOCATION_HISTORY = [
        { section: 'Test Visible', lieu: 'titre', visibilite: 'visible' },
        { section: 'Test Visible', lieu: 'titre', visibilite: 'restreint' },
        { section: 'Test Visible 2', lieu: 'titre', visibilite: 'visible' }
    ];
});