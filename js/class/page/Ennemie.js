/*
 * Ennemie.js
 * Page d'extension pour /ennemie.php (ajout des temps de trajet vers les ennemis).
 **********************************************************************/

/**
 * Classe de page pour `/ennemie.php`.
 * Ajoute une colonne affichant le temps de trajet estimé vers chaque ennemi selon la vitesse d'attaque.
 *
 * @class Ennemie
 * @extends Page
 */
Utils.register(class Ennemie extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {{href: string, search: string}}
     */
    static URIs = { href: "/ennemie.php", search: "" };

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.ajouterTemps
    ];

    /**
     * Insère la colonne des temps de trajet dans le tableau des ennemis.
     *
     * @async
     * @returns {Promise<void>}
     */
    async ajouterTemps() {
        // Ajout de l'en-tête et calcul du trajet pour chaque ligne à partir de la distance et de la VA (indice 6)
        $j("#tabEnnemie tr:eq(0) th:eq(5)").after("<th class='centre'>Temps</th>");
        $j("#tabEnnemie tr:gt(0)").each(async (i, elt) => {
            let distance = parseInt($j(elt).find("td:eq(5)").text());
            let recherches = await monProfilJoueur.lire('Niveaux Recherches');
            $j(elt).find("td:eq(5)").after(`<td class='centre'>${Utils.intToTime(Math.ceil(Math.pow(0.9, recherches[6]) * 637200 * (1 - Math.exp(-(distance / 350)))))}</td>`);
        });
    }
})
