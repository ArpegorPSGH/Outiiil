/*
 * Map.js
 * Boîte affichant la carte interactive du serveur (positions des joueurs).
 * Hraesvelg
 **********************************************************************/

/**
 * Classe pour créer la map du serveur (position des joueurs sur un graphique Highcharts).
 *
 * @class BoiteMap
 * @extends Boite
 */
Utils.register(class BoiteMap extends Boite {
    /**
     * Initialise la boîte contenant le conteneur de la carte du serveur.
     */
    constructor() {
        super("o_boiteMap", "Carte du serveur " + Utils.serveur, `<div id='o_mapContent'></div>`);
    }

    // --- Cycle de vie et affichage ---

    /**
     * Affiche la boîte et charge la carte du serveur à la première ouverture.
     *
     * @override
     * @async
     * @returns {Promise<BoiteMap>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (await super.afficher()) {
            try {
                const data = await this.#getMap();
                const donnees = JSON.parse(data);
                if (donnees.error == "0") {
                    await this.#afficherMap(donnees.message);
                }
            } catch (e) {
                $j.toast({ ...TOAST_ERROR, text: "Une erreur réseau a été rencontrée lors de la récupération de la map." });
            }
            this.css().event();
        }
        return this;
    }

    // --- Récupération et rendu de la carte ---

    /**
     * Récupère la liste brute des coordonnées des joueurs du serveur via l'API Outiiil.
     *
     * @private
     * @returns {Promise<string>} Réponse JSON brute contenant les coordonnées CSV.
     */
    #getMap() {
        return $j.get("http://outiiil.fr/fzzz/" + Utils.serveur + "/map");
    }

    /**
     * Parse les coordonnées CSV des joueurs et génère le nuage de points Highcharts.
     *
     * @private
     * @async
     * @param {string} data - Chaîne CSV des joueurs (`id;pseudo;y;x` par ligne).
     * @returns {Promise<void>}
     */
    async #afficherMap(data) {
        const pseudoJoueur = await monProfilJoueur.lire('Pseudo');
        const yJoueur = await monProfilJoueur.lire('Y');
        const couleurTexte = monProfilUtilisateur.parametre["couleurTexte"].valeur;

        // Transformation des lignes CSV en points Highcharts (mise en évidence du joueur courant)
        const mesDatas = [];
        for (let i = 0, l = data.split("\n"); i < l.length; i++) {
            const tmp = l[i].split(";");
            if (tmp[1] == pseudoJoueur) {
                mesDatas.push({ x: parseInt(tmp[3]), y: parseInt(tmp[2]), id: tmp[0], name: tmp[1], color: "#00FF00", marker: { radius: 4 } });
            } else {
                mesDatas.push({ x: parseInt(tmp[3]), y: parseInt(tmp[2]), id: tmp[0], name: tmp[1] });
            }
        }

        // Rendu du graphique Highcharts centré horizontalement autour de la position Y du joueur
        new Highcharts.Chart({
            chart: {
                renderTo: "o_mapContent",
                height: "45%",
                backgroundColor: null
            },
            title: { text: '' },
            credits: { enabled: false },
            xAxis: {
                lineColor: "#333333",
                gridLineColor: "#333333",
                gridLineWidth: 0,
                tickInterval: 1,
                minorGridLineColor: "#333333",
                minorTickInterval: 4,
                labels: { style: { color: couleurTexte } },
                min: Math.max(0, yJoueur - 10),
                max: yJoueur + 10 + (yJoueur - 10 < 10 ? Math.abs(yJoueur - 10) : 0),
                scrollbar: {
                    enabled: true
                }
            },
            yAxis: {
                lineColor: "#333333",
                gridLineColor: "#333333",
                labels: { align: "left", x: 0, y: -2, style: { color: couleurTexte } },
                min: 0,
                max: 50
            },
            tooltip: {
                crosshairs: true,
                formatter: async function () {
                    return `<b>${this.point.name}</b><br/>x : ${this.x}, y : ${this.y}<br/>Temps de trajet : ${Utils.intToTime(await monProfilJoueur.getTempsParcours(this.y, this.x))}`;
                }
            },
            plotOptions: {
                series: {
                    cursor: 'pointer',
                    point: {
                        events: {
                            click: function () {
                                window.open("/Membre.php?Pseudo=" + this.name, "_blank");
                            }
                        }
                    }
                }
            },
            series: [{
                type: "scatter",
                data: mesDatas,
                showInLegend: false,
                marker: {
                    radius: 3,
                    symbol: "diamond"
                },
                turboThreshold: 0
            }]
        });
    }
});
