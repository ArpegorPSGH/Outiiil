/*
 * Description.js
 * Page d'extension pour /classementAlliance.php?alliance= (totaux, tri, historique et radar d'alliance).
 **********************************************************************/

/**
 * Classe de page pour `/classementAlliance.php?alliance=`.
 * Reconstruit le modèle de l'alliance, ajoute les indicateurs d'attaquabilité,
 * transforme le tableau en DataTable et permet de suivre l'alliance ou consulter son historique.
 *
 * @class Description
 * @extends Page
 */
Utils.register(class Description extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {{href: string}}
     */
    static URIs = { href: "/classementAlliance.php?alliance=" };

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.constructionAlliance,
        this.prototype.ajoutFooter,
    ];

    /**
     * Modèle représentant l'alliance consultée sur la page.
     *
     * @protected
     * @type {Alliance}
     */
    _alliance = null;

    /**
     * Initialise l'instance d'alliance à partir du paramètre d'URL `alliance`.
     */
    constructor() {
        super();
        this._alliance = new Alliance({ tag: Utils.extractUrlParams()["alliance"] });
    }

    /**
     * Extrait les membres de l'alliance depuis le DOM et ajoute les icônes d'attaque/défense hors Compte+.
     *
     * @async
     * @returns {Promise<void>}
     */
    async constructionAlliance() {
        // Suppression du cadre de classement natif pour dégager la vue
        $j("#centre center:first").remove();
        // Instanciation des joueurs à partir des colonnes du tableau des membres
        let tmpJoueurs = {};
        await $j("#tabMembresAlliance tr:gt(0)").each(async (i, elt) => {
            let pseudo = $j(elt).find("td:eq(2)").text(), terrain = numeral($j(elt).find("td:eq(4)").text()).value();
            tmpJoueurs[pseudo] = new Joueur(null, {
                donneesInitiales: {
                    'Pseudo': pseudo,
                    'Terrain de Chasse': terrain,
                    'Fourmilière': ~~($j(elt).find("td:eq(7)").text()),
                    'Technologie': ~~($j(elt).find("td:eq(6)").text())
                }
            });
            // Hors Compte+, affiche les icônes d'attaquabilité pour les autres joueurs
            if (!Utils.comptePlus && ! await tmpJoueurs[pseudo].estJoueurCourant()) {
                if (await tmpJoueurs[pseudo].estAttaquable())
                    $j(elt).find("td:eq(5)").html(IMG_ATT);
                if (await tmpJoueurs[pseudo].estAttaquant())
                    $j(elt).find("td:eq(3)").html(IMG_DEF);
            }
        });
        this._alliance.joueurs = tmpJoueurs;
    }

    /**
     * Ajoute l'en-tête, le pied de tableau avec les totaux, active DataTables et branche les boutons Historique / Surveiller.
     *
     * @async
     * @returns {Promise<void>}
     */
    async ajoutFooter() {
        $j("#tabMembresAlliance tr:first").remove();
        $j("#tabMembresAlliance")
            .append(`<tfoot><tr class='gras centre'><td colspan='8'>Terrain : <span id='totalTerrain'>${numeral(await this._alliance.calculTerrain()).format()}</span> cm² | Fourmilière : ${numeral(await this._alliance.calculFourmiliere()).format()} | Technologie : ${numeral(await this._alliance.calculTechnologie()).format()}.</td></tr></tfoot>`)
            .wrap("<div class='simulateur'>")
            .css({ "border": "0px", "width": "100%", "padding": "0px" })
            .prepend(`<thead><tr class='alt'><th></th><th>Rang</th><th>Pseudo</th><th></th><th>Terrain</th><th></th><th><span style='padding-right:10px'>Technologie</span></th><th><span style='padding-right:10px'>Fourmiliere</span></th></tr></thead>`)
            .after(`<div id='o_bouton_alliance' class='o_group_bouton'><span id='o_historique' class='option_gestion'><img src="${IMG_HISTORIQUE}" alt="historique"/> Historique</span><span id='o_surveiller' class='option_gestion'><img src="${IMG_RADAR}" alt="surveiller"/>${boiteRadar.alliances.hasOwnProperty(this._alliance.tag) ? " Ignorer" : " Surveiller"}</span></div><div id='o_separation_graph' class='clear'></div>`);
        this.#tableau();

        /** @sequence Afficher l'historique des membres de l'alliance */
        $j("#o_historique").click((e) => {
            $j(e.currentTarget).off().css("backgroundColor", "#bbb");
            this.#historique();
        });
        /** @sequence Ajouter ou retirer l'alliance de la surveillance du radar */
        $j("#o_surveiller").click(async (e) => {
            if (!boiteRadar.alliances.hasOwnProperty(this._alliance.tag)) {
                $j(e.currentTarget).html($j(e.currentTarget).html().replace(/Surveiller/, "Ignorer"));
                await boiteRadar.ajouteAlliance(this._alliance);
            } else {
                $j(e.currentTarget).html($j(e.currentTarget).html().replace(/Ignorer/, "Surveiller"));
                await boiteRadar.supprimeAlliance(this._alliance);
            }
            // Sauvegarde asynchrone avant de rafraîchir l'affichage du radar
            await boiteRadar.sauvegarder();
            boiteRadar.actualiser();
        });
    }

    /**
     * Initialise DataTables sur le tableau des membres avec export et tri personnalisé sur le terrain.
     *
     * @private
     * @returns {Description} Instance courante.
     */
    #tableau() {
        $j("#tabMembresAlliance").DataTable({
            bPaginate: false,
            dom: "Bfrti",
            order: [],
            buttons: ["colvis", "copyHtml5", "csvHtml5", "excelHtml5"],
            language: {
                zeroRecords: "Aucun joueur trouvé"
            },
            columnDefs: [
                { type: "quantite-grade", targets: 4 },
                { sortable: false, targets: [0, 3, 5] }
            ]
        });
        return this;
    }

    /**
     * Injecte le conteneur graphique et déclenche le chargement de l'historique de l'alliance.
     *
     * @private
     * @returns {Description} Instance courante.
     */
    #historique() {
        $j("#o_separation_graph").after(`<div id='o_boiteAlliance' class='simulateur o_marginT15'><div id='o_bouton_range' class='o_group_bouton'><span id='o_selectHisto_1' class='active option_gestion ligne_paire' data='30'>30J</span><span id='o_selectHisto_2' class='option_gestion' data='90'>90J</span><span id='o_selectHisto_3' class='option_gestion' data='180'>180J</span><span id='o_selectHisto_4' class='option_gestion' data='all'>Tout</span></div><div id='o_chartAlliance'></div></div>`);
        this._alliance.getHistorique("o_chartAlliance");
        return this;
    }
})
