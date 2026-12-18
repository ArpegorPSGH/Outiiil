/*
 * Traceur.js
 * Boîte de dialogue affichant les données collectées par le traceur (joueurs et alliances).
 * Hraesvelg
 **********************************************************************/

/**
 * Classe permettant d'afficher les informations du traceur.
 *
 * @class BoiteTraceur
 * @extends Boite
 */
Utils.register(class BoiteTraceur extends Boite {
    /**
     * Gestionnaire d'affichage des données du traceur de joueurs.
     *
     * @private
     * @type {TraceurJoueur}
     */
    #traceurJoueur;

    /**
     * Gestionnaire d'affichage des données du traceur d'alliances.
     *
     * @private
     * @type {TraceurAlliance}
     */
    #traceurAlliance;

    /**
     * Initialise la boîte du traceur avec les onglets Joueur et Alliance.
     */
    constructor() {
        super("o_boiteTraceur", "Données du traceur " + Utils.serveur, `<div id='o_tabsTraceur' class='o_tabs'><ul><li><a href='#o_tabsTraceur1'>Joueur</a></li><li><a href='#o_tabsTraceur2'>Alliance</a></li></ul><div id='o_tabsTraceur1'/><div id='o_tabsTraceur2'/></div>`);
        this.#traceurJoueur = new TraceurJoueur();
        this.#traceurAlliance = new TraceurAlliance();
    }

    // --- Cycle de vie et affichage ---

    /**
     * Affiche la boîte, initialise les onglets et charge paresseusement l'onglet Alliance.
     *
     * @override
     * @async
     * @returns {Promise<BoiteTraceur>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (await super.afficher()) {
            let estAllianceChargee = false;
            $j("#o_tabsTraceur").tabs({
                activate: async (e, ui) => {
                    // Chargement différé des données d'alliance lors de la première sélection de l'onglet 2
                    if (!estAllianceChargee && ui.newTab.index() == 1) {
                        estAllianceChargee = true;
                        await this.#traceurAlliance.afficher("#o_tabsTraceur2");
                    }
                    this.css();
                }
            }).removeClass("ui-widget");
            await this.#traceurJoueur.afficher("#o_tabsTraceur1");
            this.css().event();
        }
        return this;
    }

    /**
     * Applique le style propre à la boîte (couleurs des onglets et effets de survol).
     *
     * @override
     * @returns {BoiteTraceur} Instance courante pour le chaînage.
     */
    css() {
        super.css();
        $j(".o_tabs .ui-widget-header .ui-tabs-anchor").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        $j(".o_content a").unbind("mouseenter mouseleave").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);

        const matches = monProfilUtilisateur.parametre["couleurTexte"].valeur.match(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i);
        if (matches) {
            $j(".o_content li:not(.ui-state-active) a").css("color", "inherit").hover(
                (e) => { $j(e.currentTarget).css("color", "rgba(" + matches.slice(1).map((m) => parseInt(m, 16)).concat('0.5') + ")"); },
                (e) => { $j(e.currentTarget).css("color", "inherit"); }
            );
        }
        return this;
    }
});
