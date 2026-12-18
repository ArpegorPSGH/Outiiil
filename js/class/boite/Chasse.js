/*
 * Chasse.js
 * Boîte de dialogue permettant d'analyser et de simuler des rapports de chasse.
 * Hraesvelg
 **********************************************************************/

/**
 * Classe permettant d'analyser, simuler et lancer des chasses.
 *
 * @class BoiteChasse
 * @extends Boite
 */
Utils.register(class BoiteChasse extends Boite {
    /**
     * Initialise la boîte de dialogue des outils de chasse avec ses onglets.
     */
    constructor() {
        super("o_boiteChasse", "Outils pour Chasseur", `<div id='o_tabsChasse' class='o_tabs'><ul><li><a href='#o_tabsChasse1'>Analyser</a></li><li><a href='#o_tabsChasse2'>Simuler</a></li></ul><div id='o_tabsChasse1'/><div id='o_tabsChasse2'/></div>`);
    }

    // --- Cycle de vie et affichage ---

    /**
     * Affiche la boîte et initialise les onglets et le formulaire d'analyse à la création.
     *
     * @override
     * @async
     * @returns {Promise<BoiteChasse>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (await super.afficher()) {
            // L'onglet de simulation (index 1) est désactivé tant qu'il n'est pas implémenté
            $j("#o_tabsChasse").tabs({ disabled: [1], activate: () => { this.css(); } }).removeClass("ui-widget");
            this.#analyse().css().event();
        }
        return this;
    }

    /**
     * Applique le style propre à la boîte (couleurs du thème utilisateur sur les onglets et résultats).
     *
     * @override
     * @returns {BoiteChasse} Instance courante pour le chaînage.
     */
    css() {
        super.css();
        $j("#o_resultatChasse tr:even, .o_tabs .ui-widget-header .ui-tabs-anchor").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        $j(".o_content a").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
        $j(".o_content li:not(.ui-state-active) a").css("color", "inherit");

        // Effet de survol semi-transparent sur les onglets inactifs et actifs uniquement
        const matches = monProfilUtilisateur.parametre["couleurTexte"].valeur.match(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i);
        if (matches) {
            $j(".o_content li:not(.ui-state-active):not(.ui-state-disabled) a").hover(
                (e) => { $j(e.currentTarget).css("color", "rgba(" + matches.slice(1).map((m) => parseInt(m, 16)).concat('0.5') + ")"); },
                (e) => { $j(e.currentTarget).css("color", "inherit"); }
            );
        }
        $j(".o_content .ui-state-disabled a").css({ cursor: "not-allowed", "pointer-events": "all" });
        return this;
    }

    // --- Analyse des rapports de chasse ---

    /**
     * Construit le formulaire d'analyse de rapports de chasse et attache son écouteur de saisie.
     *
     * @private
     * @returns {BoiteChasse} Instance courante pour le chaînage.
     */
    #analyse() {
        $j("#o_tabsChasse1").append("<textarea id='o_rcChasse' class='o_maxWidth' placeholder='Rapport(s) de chasse(s)...'></textarea><div class='o_marginT15'><table id='o_resultatChasse' class='o_maxWidth'></table></div>");

        /** @sequence Analyser un ou plusieurs rapports de chasse saisis */
        $j("#o_rcChasse").on("input", async (e) => {
            // Découpe les rapports collés par le séparateur naturel "nourriture" et agrège le bilan global
            const chasses = e.currentTarget.value.split("nourriture");
            const bilan = new Chasse("");
            let chasse = null;
            let estErreur = false;
            let html = "<tr class='gras'><td colspan='2'>Avant</td><td colspan='2'>Evolution</td><td colspan='2'>Résultat</td></tr>";

            // Réinitialise le tableau avant le recalcul complet
            $j("#o_resultatChasse").html("");
            for (let i = 0; i < chasses.length; i++) {
                if (chasses[i]) {
                    chasse = new Chasse(chasses[i]);
                    if (chasse.analyse()) {
                        html += await chasse.toHTMLBoite(false);
                        bilan.ajoute(chasse);
                    } else {
                        $j.toast({ ...TOAST_WARNING, text: "Le rapport de chasse ne peut pas être analysé." });
                        estErreur = true;
                    }
                }
            }
            if (!estErreur) {
                $j("#o_resultatChasse").append(html);
                await this.#afficherBilan(bilan);
            }
        });
        return this;
    }

    /**
     * Affiche la ligne de bilan agrégé et le sélecteur permettant de basculer entre chaque chasse et le bilan.
     *
     * @private
     * @async
     * @param {Chasse} chasse - Instance agrégée contenant le bilan total des chasses analysées.
     * @returns {Promise<void>}
     */
    async #afficherBilan(chasse) {
        // Génère le sélecteur avec une entrée par bloc de 4 lignes (1 chasse) plus l'option Bilan
        let i = 0;
        let html = "<tr><td colspan='6'><select id='o_choixChasse' class='o_marginT15'>";
        for (; i < Math.floor($j("#o_resultatChasse tr").length / 4); i++) {
            html += "<option value='" + i + "'>Chasse " + (i + 1) + "</option>";
        }
        html += "<option value='" + i + "' selected>Bilan</option></select></td></tr>";
        $j("#o_resultatChasse").append(await chasse.toHTMLBoite(true) + html);

        // Réapplique la couleur de fond alternée sur les nouvelles lignes
        $j("#o_resultatChasse tr:even").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);

        /** @sequence Basculer l'affichage entre une chasse individuelle et le bilan */
        $j("#o_choixChasse").change((e) => {
            const selection = e.currentTarget.value;
            // Masque la vue précédemment visible puis affiche les 4 lignes correspondant à l'index choisi
            $j("#o_resultatChasse tr:gt(0):lt(-1):visible").toggle();
            $j("#o_resultatChasse tr:eq(" + ((selection * 4) + 1) + "), #o_resultatChasse tr:eq(" + ((selection * 4) + 2) + "), #o_resultatChasse tr:eq(" + ((selection * 4) + 3) + "), #o_resultatChasse tr:eq(" + ((selection * 4) + 4) + ")").toggle();
        });
    }
});
