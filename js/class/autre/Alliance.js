/*
 * Alliance.js
 * Représentation métier d'une alliance Fourmizzz (agrégats de membres, historique,
 * suivi dans le radar et requêtes vers le classement des alliances).
 **********************************************************************/

/**
 * Modèle d'une alliance Fourmizzz regroupant ses indicateurs globaux, ses joueurs
 * et ses composants d'affichage (graphique d'historique et ligne de radar).
 *
 * @class Alliance
 */
Utils.register(class Alliance {

    // --- Propriétés privées ---

    /**
     * Tag identifiant l'alliance sur le serveur.
     *
     * @private
     * @type {string}
     */
    #tag;

    /**
     * Nom complet de l'alliance.
     *
     * @private
     * @type {string}
     */
    #nom;

    /**
     * Terrain de chasse cumulé de l'alliance en cm² (`-1` si non encore calculé).
     *
     * @private
     * @type {number}
     */
    #terrain;

    /**
     * Somme des niveaux de fourmilière des membres (`-1` si non encore calculée).
     *
     * @private
     * @type {number}
     */
    #fourmiliere;

    /**
     * Somme des niveaux de technologie des membres (`-1` si non encore calculée).
     *
     * @private
     * @type {number}
     */
    #technologie;

    /**
     * Dictionnaire des joueurs de l'alliance indexé par pseudo.
     *
     * @private
     * @type {Object<string, Joueur>}
     */
    #joueurs;

    /**
     * Position de tri de l'alliance dans la boîte radar.
     *
     * @private
     * @type {number}
     */
    #ordreRadar;

    // --- Constructeur ---

    /**
     * Initialise une instance d'alliance à partir des paramètres fournis ou persistés.
     *
     * @param {Object} [parametres={}] - Données initiales de l'alliance.
     * @param {string} [parametres.tag] - Tag unique de l'alliance.
     * @param {string} [parametres.nom=''] - Nom complet de l'alliance.
     * @param {number} [parametres.terrain=-1] - Terrain cumulé connu.
     * @param {number} [parametres.fourmiliere=-1] - Total de fourmilière connu.
     * @param {number} [parametres.technologie=-1] - Total de technologie connu.
     * @param {Object<string, Object>} [parametres.joueurs] - Données initiales des joueurs indexées par pseudo.
     * @param {number} [parametres.ordreRadar=0] - Rang d'affichage dans le radar.
     */
    constructor(parametres = {}) {
        this.#tag = parametres["tag"];
        this.#nom = parametres["nom"] || "";
        this.#terrain = parametres["terrain"] || -1;
        this.#fourmiliere = parametres["fourmiliere"] || -1;
        this.#technologie = parametres["technologie"] || -1;
        this.#joueurs = {};
        // Reconstruire chaque joueur avec ses données initiales pour éviter des requêtes immédiates
        if (Object.prototype.hasOwnProperty.call(parametres, "joueurs")) {
            for (const pseudo in parametres["joueurs"]) {
                this.#joueurs[pseudo] = new Joueur(null, { donneesInitiales: parametres["joueurs"][pseudo] });
            }
        }
        this.#ordreRadar = parametres["ordreRadar"] || 0;
    }

    // --- Accesseurs ---

    /**
     * Retourne le tag de l'alliance.
     *
     * @returns {string} Tag de l'alliance.
     */
    get tag() {
        return this.#tag;
    }

    /**
     * Modifie le tag de l'alliance.
     *
     * @param {string} newTag - Nouveau tag de l'alliance.
     */
    set tag(newTag) {
        this.#tag = newTag;
    }

    /**
     * Retourne le nom complet de l'alliance.
     *
     * @returns {string} Nom de l'alliance.
     */
    get nom() {
        return this.#nom;
    }

    /**
     * Modifie le nom complet de l'alliance.
     *
     * @param {string} newNom - Nouveau nom de l'alliance.
     */
    set nom(newNom) {
        this.#nom = newNom;
    }

    /**
     * Retourne le terrain de chasse cumulé de l'alliance.
     *
     * @returns {number} Terrain en cm² (`-1` si non initialisé).
     */
    get terrain() {
        return this.#terrain;
    }

    /**
     * Définit le terrain de chasse cumulé de l'alliance.
     *
     * @param {number} newTerrain - Nouveau terrain cumulé en cm².
     */
    set terrain(newTerrain) {
        this.#terrain = newTerrain;
    }

    /**
     * Retourne le dictionnaire des joueurs rattachés à l'alliance.
     *
     * @returns {Object<string, Joueur>} Joueurs indexés par pseudo.
     */
    get joueurs() {
        return this.#joueurs;
    }

    /**
     * Remplace le dictionnaire des joueurs de l'alliance.
     *
     * @param {Object<string, Joueur>} newJoueurs - Nouveau dictionnaire de joueurs indexé par pseudo.
     */
    set joueurs(newJoueurs) {
        this.#joueurs = newJoueurs;
    }

    /**
     * Retourne la position d'ordre de l'alliance dans le radar.
     *
     * @returns {number} Indice d'ordre dans le radar.
     */
    get ordreRadar() {
        return this.#ordreRadar;
    }

    /**
     * Définit la position d'ordre de l'alliance dans le radar.
     *
     * @param {number} newOrdre - Nouvel indice d'ordre dans le radar.
     */
    set ordreRadar(newOrdre) {
        this.#ordreRadar = newOrdre;
    }

    // --- Calculs d'agrégats ---

    /**
     * Additionne une donnée numérique sur l'ensemble des joueurs de l'alliance.
     * Ignore les valeurs non numériques (ex. chaînes `'Restreint'` en cas d'accès limité).
     *
     * @async
     * @private
     * @param {string} nomDonnee - Nom du paramètre ou de l'attribut `Joueur` à lire.
     * @returns {Promise<number>} Somme cumulée pour les joueurs de l'alliance.
     */
    async #calculerSommeAttribut(nomDonnee) {
        const valeurs = await Promise.all(
            Object.values(this.#joueurs).map(joueur => joueur.lire(nomDonnee))
        );
        return valeurs.reduce((acc, val) => acc + (typeof val === 'number' ? val : 0), 0);
    }

    /**
     * Calcule et mémorise le terrain de chasse total de l'alliance.
     *
     * @async
     * @returns {Promise<number>} Terrain cumulé en cm².
     */
    async calculTerrain() {
        this.#terrain = await this.#calculerSommeAttribut('Terrain de Chasse');
        return this.#terrain;
    }

    /**
     * Calcule et mémorise la somme des niveaux de technologie de l'alliance.
     *
     * @async
     * @returns {Promise<number>} Total des niveaux de technologie.
     */
    async calculTechnologie() {
        this.#technologie = await this.#calculerSommeAttribut('Technologie');
        return this.#technologie;
    }

    /**
     * Calcule et mémorise la somme des niveaux de fourmilière de l'alliance.
     *
     * @async
     * @returns {Promise<number>} Total des niveaux de fourmilière.
     */
    async calculFourmiliere() {
        this.#fourmiliere = await this.#calculerSommeAttribut('Fourmilière');
        return this.#fourmiliere;
    }

    /**
     * Compte le nombre de joueurs par état (actif, vacances, banni, colonisé, inactifs).
     *
     * @async
     * @returns {Promise<Object<string, number>>} Dictionnaire mappant chaque état à son effectif.
     */
    async compterJoueursParEtat() {
        const comptes = {
            'actif': 0,
            'vacances': 0,
            'banni': 0,
            'colonise': 0,
            'inactif_3_jours': 0,
            'inactif_10_jours': 0
        };
        for (const pseudo in this.#joueurs) {
            const joueur = this.#joueurs[pseudo];
            const activite = await joueur.lire('Activité');
            // L'état colonisé est indépendant de l'activité et doit donc être comptabilisé séparément
            const colonise = await joueur.lire('Colonisé');
            comptes[activite] = (comptes[activite] || 0) + 1;
            if (colonise) {
                comptes['colonise'] = (comptes['colonise'] || 0) + 1;
            }
        }
        return comptes;
    }

    // --- Sérialisation et requêtes serveur ---

    /**
     * Sérialise les champs persistables de l'alliance pour le stockage JSON (radar, cache).
     *
     * @returns {{tag: string, joueurs: Object<string, Joueur>, terrain: number, technologie: number, fourmiliere: number, ordreRadar: number}} Représentation JSON de l'alliance.
     */
    toJSON() {
        return {
            tag: this.#tag,
            joueurs: this.#joueurs,
            terrain: this.#terrain,
            technologie: this.#technologie,
            fourmiliere: this.#fourmiliere,
            ordreRadar: this.#ordreRadar
        };
    }

    /**
     * Récupère la page HTML de description et de membres d'une alliance sur Fourmizzz.
     *
     * @returns {Promise<string>} Requête AJAX jQuery résolue avec le HTML de `classementAlliance.php`.
     */
    getDescription() {
        return $j.ajax({ url: "https://" + Utils.serveur + ".fourmizzz.fr/classementAlliance.php?alliance=" + this.#tag });
    }

    // --- Interface utilisateur (graphique et radar) ---

    /**
     * Charge l'historique statistique de l'alliance et trace son graphique Highcharts dans le conteneur ciblé.
     *
     * @param {string} id - Identifiant DOM du conteneur recevant le graphique.
     * @returns {Alliance} Instance courante pour chaînage.
     */
    getHistorique(id) {
        // Récupérer l'historique CSV de l'alliance depuis l'API distante outiiil.fr
        $j.get("http://outiiil.fr/fzzz/" + Utils.serveur + "/team/" + this.#tag, (data) => {
            const donnees = JSON.parse(data);
            // Instancier la courbe Highcharts sur les 30 derniers jours par défaut
            new Highcharts.Chart({
                chart: {
                    renderTo: id,
                    type: "spline",
                    backgroundColor: null,
                    height: 320
                },
                data: {
                    csv: donnees.message,
                    itemDelimiter: ';',
                    firstRowAsNames: false
                },
                title: { text: '' },
                credits: { enabled: false },
                tooltip: {
                    crosshairs: [true],
                    formatter: function () {
                        let s = Highcharts.dateFormat("%A %e %b", this.x);
                        $j.each(this.points, function () { s += "<br/><span style='color:" + this.series.color + "'>\u25CF</span> " + this.series.name + ": <b>" + numeral(this.y).format() + "</b>"; });
                        return s;
                    },
                    shared: true,
                    useHTML: true
                },
                plotOptions: {
                    series: {
                        marker: {
                            radius: 3
                        }
                    }
                },
                xAxis: {
                    lineColor: "#333333",
                    labels: { style: { color: "#222222" } },
                    min: moment().subtract(30, "days").valueOf()
                },
                yAxis: {
                    lineColor: "#333333",
                    gridLineColor: "#333333",
                    labels: { align: "left", x: 0, y: -2, style: { color: "#222222" } },
                    title: { text: null }
                },
                series: [
                    { name: "Membre", color: "#013ADF", visible: false },
                    { name: "Terrain", color: "#21610B", type: "areaspline" },
                    { name: "Fourmilière", color: "#DF7401", type: "areaspline", visible: false },
                    { name: "Technologie", color: "#FF0000", type: "areaspline", visible: false }
                ]
            });

            // Mettre à jour la borne minimale de l'axe X lors du clic sur les boutons de plage temporelle
            /** @sequence Changer la plage temporelle du graphique d'alliance */
            $j("span[id^=o_selectHisto]").click((e) => {
                const chart = $j("#o_chartAlliance").highcharts();
                const histo = $j(e.currentTarget).attr("data");
                $j("span[id^=o_selectHisto]").removeClass("active");
                $j(e.currentTarget).addClass("active");
                if (histo == "all") {
                    chart.xAxis[0].update({ min: moment("2016-01-01").valueOf() });
                } else {
                    chart.xAxis[0].update({ min: moment().subtract(histo, "days").valueOf() });
                }
                $j("#o_bouton_range span.active").addClass("ligne_paire");
                $j("#o_bouton_range span:not(.active)").removeClass("ligne_paire");
            });
        });
        return this;
    }

    /**
     * Ajoute la ligne de l'alliance dans le tableau du radar et attache son bouton d'actualisation.
     *
     * @param {BoiteRadar} radar - Instance du radar parent à sauvegarder en cas d'évolution de terrain.
     * @param {string} id - Sélecteur DOM du tableau cible dans la boîte radar.
     * @param {number} indice - Index de ligne utilisé pour générer l'attribut `id`.
     * @returns {Alliance} Instance courante pour chaînage.
     */
    getLigneRadar(radar, id, indice) {
        $j(id).append(`<tr id="o_item_${indice}" class="lien"><td><a id="o_maj_${this.#tag}" class='o_actualiser' href=""><img src="${IMG_ACTUALISER}" alt="grade" height="20"/></a></td><td class="left"><a class="gras" href="classementAlliance.php?alliance=${this.#tag}">${this.#tag}</a></td><td id="o_terrain_${this.#tag}" class="right reduce" title="">${numeral(this.#terrain).format()}</td></tr>`);

        // Rafraîchir le terrain de l'alliance à la demande et notifier visuellement l'écart détecté
        /** @sequence Rafraîchir le terrain d'une alliance dans le radar */
        $j("#o_maj_" + this.#tag).click(async (e) => {
            e.preventDefault(); // Empêche le rechargement de la page via le href=""
            console.log(`[Alliance.getLigneRadar] Clic sur le bouton de rafraîchissement pour alliance: ${this._tag}`);
            const oldTerrain = numeral($j("#o_terrain_" + this.#tag).text()).value();
            // Animer l'icône d'actualisation pendant la requête réseau
            $j({ deg: 0 }).animate({ deg: 360 }, { duration: 600, step: (now) => { $j(e.currentTarget).find("img").css({ transform: "rotate(" + now + "deg)" }); } });
            await this.getDescription().then(async (data) => {
                // Additionner la 5e colonne (terrain) de chaque ligne membre du tableau Fourmizzz
                this.#terrain = 0;
                $j(data).find("#tabMembresAlliance tr:gt(0)").each((i, elt) => { this.#terrain += numeral($j(elt).find("td:eq(4)").text()).value(); });
                const diff = this.#terrain - oldTerrain;
                if (diff) {
                    $j("#o_terrain_" + this.#tag).text(numeral(this.#terrain).format())
                        .effect("highlight", { color: (diff > 0 ? "#458D58" : "#8D4545") }, 1000)
                        .attr("title", numeral(diff).format())
                        .tooltip({
                            position: { my: "left+10 center", at: "right center" },
                            content: `<span class='${diff > 0 ? "green_light" : "red_xlight"}'>${diff > 0 ? "+ " + $j("#o_terrain_" + this.#tag).attr("title") : $j("#o_terrain_" + this.#tag).attr("title")} cm²</span>`,
                            hide: { effect: "fade", duration: 10 },
                            tooltipClass: "warning-tooltip ui-tooltip-right"
                        }).tooltip("open");
                    await radar.sauvegarder();
                }
            }).catch(error => {
                console.error(`[Alliance.getLigneRadar] Erreur lors du rafraîchissement du profil pour ${this.#tag}:`, error);
                $j.toast({ ...TOAST_ERROR, text: `Erreur lors du rafraîchissement de l'alliance ${this.#tag}.` });
            });
            console.log(`[Alliance.getLigneRadar] Fin du clic sur le bouton de rafraîchissement pour alliance: ${this._tag}.`);
            return false; // Empêche la propagation de l'événement et le suivi du lien
        });
        return this;
    }

    // --- Méthodes statiques ---

    /**
     * Recherche des alliances (ou joueurs via le formulaire unifié) sur Fourmizzz par requête POST.
     *
     * @static
     * @param {string} elt - Terme de recherche saisi par l'utilisateur.
     * @returns {Promise<string>} Requête AJAX jQuery résolue avec le HTML de résultats.
     */
    static rechercher(elt) {
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/classementAlliance.php",
            data: {
                "requete": elt,
                "recherche": 1,
                "prioriteRecherche": "alliance"
            }
        });
    }
});
