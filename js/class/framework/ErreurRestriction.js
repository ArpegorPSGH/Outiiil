/**
 * ErreurRestriction.js
 * Définit l'exception métier levée lorsqu'une lecture ou un calcul accède à une donnée restreinte.
 */

/**
 * Erreur personnalisée pour signaler un accès restreint à une ou plusieurs données.
 * Elle transporte les données qui ont pu être lues avant la restriction.
 * @class ErreurRestriction
 * @extends Error
 */
Utils.register(class ErreurRestriction extends Error {
    /**
     * Données déjà lues ou masquées transportées par l'erreur de restriction.
     * @type {*}
     */
    donnees = {};

    /**
     * Initialise une nouvelle erreur de restriction avec son message et ses données associées.
     * @param {string} message - Message décrivant la restriction rencontrée.
     * @param {*} [donnees={}] - Données déjà lues ou masquées avant l'interruption.
     */
    constructor(message, donnees = {}) {
        super(message);
        // Identifie explicitement le type d'erreur pour les diagnostics et le débogage
        this.name = 'ErreurRestriction';
        this.donnees = donnees;
    }
});