/**
 * Page.js
 * Classe mère abstraite représentant une page Fourmizzz et orchestrant ses fonctionnalités.
 */

/**
 * Classe de base des pages Fourmizzz.
 * Gère la détection automatique de la page courante à partir des critères `URIs`
 * et l'exécution séquentielle de ses fonctionnalités locales et d'alliance.
 *
 * @class Page
 */
Utils.register(class Page {
    /**
     * Configuration déclarative. Critères de correspondance pour activer cette page.
     * Peut être une chaîne (sous-chaîne de `href`), un objet `{ href, search }`, ou un tableau de critères.
     * 
     * @static
     * @type {String|Object|Array<String|Object>|null}
     */
    static URIs = null;

    /**
     * Configuration déclarative. Liste unifiée contenant des références de méthodes
     * (fonctionnalités locales) et des classes `FonctionnaliteAlliance`.
     * L'ordre de cette liste dicte l'ordre d'exécution.
     *
     * @static
     * @type {Array<Function|typeof FonctionnaliteAlliance>}
     * @protected
     */
    static FONCTIONNALITES = [];

    /**
     * Construit une page.
     * Agit comme une fabrique polymorphe : lorsqu'il est appelé directement via `new Page()`,
     * il détecte la sous-classe correspondant à l'URL courante et retourne son instance.
     */
    constructor() {
        // Redirige l'instanciation directe vers la sous-classe correspondant à l'URL active
        if (this.constructor === Page) {
            const ClasseAppropriee = Page.detecterClassePage();
            if (ClasseAppropriee) {
                return new ClasseAppropriee();
            }
        }
    }

    /**
     * Parcourt le registre des pages pour trouver celle qui correspond à l'URL actuelle.
     *
     * @static
     * @returns {typeof Page|null} La classe de page correspondante, ou `null` si aucune ne correspond.
     */
    static detecterClassePage() {
        if (!registreClasses || !registreClasses.Page) return null;
        for (const [nom, Classe] of registreClasses.Page) {
            if (Classe.estSurPage()) {
                return Classe;
            }
        }
        return null;
    }

    /**
     * Vérifie si l'utilisateur se trouve sur la page correspondant à la classe.
     * S'appuie sur la propriété statique `URIs`.
     *
     * @static
     * @returns {Boolean} `true` si l'URL courante correspond à au moins un critère d'`URIs`.
     */
    static estSurPage() {
        const uris = this.URIs;
        if (!uris) return false;

        // Évalue un critère unitaire (sous-chaîne d'URL ou couple { href, search })
        const checkMatch = (criterion) => {
            if (typeof criterion === 'string') {
                return location.href.includes(criterion);
            } else if (typeof criterion === 'object' && criterion !== null) {
                const hrefMatch = criterion.href ? location.href.includes(criterion.href) : true;
                const searchMatch = criterion.search !== undefined ? location.search === criterion.search : true;
                return hrefMatch && searchMatch;
            }
            return false;
        };

        // Supporte un tableau de critères alternatifs (OU logique) ou un critère unique
        if (Array.isArray(uris)) {
            return uris.some(checkMatch);
        }
        return checkMatch(uris);
    }

    /**
     * Orchestre l'initialisation séquentielle de toutes les fonctionnalités déclarées
     * dans la liste statique `FONCTIONNALITES`.
     *
     * @async
     * @returns {Promise<void>}
     */
    async init() {
        for (const item of this.constructor.FONCTIONNALITES) {
            // Instancie et initialise les fonctionnalités d'alliance ; invoque directement les méthodes locales
            if (item.prototype instanceof FonctionnaliteAlliance) {
                const instance = new item(this);
                await instance.init();
            } else if (typeof item === 'function') {
                await item.call(this);
            }
        }
    }
});
