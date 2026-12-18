/*
 * Forum.js
 * Page d'extension pour /alliance.php?forum_menu (réexécution lors des rechargements Ajax du forum).
 **********************************************************************/

/**
 * Classe de page pour `/alliance.php?forum_menu`.
 * Exécute les fonctionnalités de forum et les réapplique après chaque navigation Ajax dans `#alliance`.
 *
 * @class Forum
 * @extends Page
 */
Utils.register(class Forum extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {{href: string}}
     */
    static URIs = { href: "/alliance.php?forum_menu" };

    /**
     * Liste unifiée des fonctionnalités exécutées sur la page Forum.
     *
     * @static
     * @type {Array<Function|typeof FonctionnaliteAlliance>}
     */
    static FONCTIONNALITES = [
        AdministrerForum,
        AdministrerCommandes,
        CopierLogs
    ];

    /**
     * Initialise la page Forum et installe un MutationObserver pour relancer
     * les fonctionnalités après chaque rechargement Ajax de la zone `#alliance`.
     *
     * @override
     * @async
     * @returns {Promise<void>}
     */
    async init() {
        // Exécution initiale des fonctionnalités de la page
        await super.init();

        // La navigation dans le forum remplace le contenu de #alliance via Ajax :
        // on observe ses mutations pour réexécuter les fonctionnalités à chaque changement
        const observer = new MutationObserver(async () => {
            // Déconnexion temporaire pour éviter une boucle infinie lors des modifications DOM du framework
            observer.disconnect();
            await super.init();
            const alliance = $j("#alliance");
            if (alliance.length) {
                observer.observe(alliance[0], { childList: true });
            }
        });

        // Démarrage de l'observation si le conteneur du forum est présent dans le DOM
        const alliance = $j("#alliance");
        if (alliance.length) {
            observer.observe(alliance[0], { childList: true });
        }
    }
});
