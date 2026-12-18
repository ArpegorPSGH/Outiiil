/*
 * Parametres.js
 * Boîte de dialogue permettant à l'utilisateur de configurer ses préférences et sections forum.
 * Hraesvelg
 **********************************************************************/

/**
 * Classe permettant de choisir ses préférences.
 *
 * @class BoiteParametre
 * @extends Boite
 */
Utils.register(class BoiteParametre extends Boite {
    /**
     * Identifiants des paramètres d'apparence et de comportement du dock/boîtes.
     *
     * @private
     * @type {Array<string>}
     */
    #paramStyle = ["couleurTitre", "couleur1", "couleur2", "couleur3", "couleurTexte", "dockPosition", "dockVisible", "boiteShow", "boiteHide"];

    /**
     * Identifiants des paramètres généraux (ressources, flood, sondes).
     *
     * @private
     * @type {Array<string>}
     */
    #paramGeneral = ["affectationRessource", "methodeFlood", "uniteAntisondeTerrain", "uniteAntisondeDome", "uniteSonde"];

    /**
     * Identifiants des paramètres du traceur (joueurs et alliances).
     *
     * @private
     * @type {Array<string>}
     */
    #paramTraceur = ["etatTraceurJoueur", "intervalleTraceurJoueur", "nbPageTraceurJoueur", "etatTraceurAlliance", "intervalleTraceurAlliance"];

    /**
     * Liste des noms de sections forum requises affichées dans l'onglet Utilitaire.
     *
     * @private
     * @type {Array<string>}
     */
    #paramUtilitaire = [];

    /**
     * Initialise la boîte des paramètres avec ses quatre onglets de configuration.
     */
    constructor() {
        super("o_boiteParametre", "Paramètres", `<div id='o_tabsParametre' class='o_tabs'><ul><li><a href='#o_tabsParametre1'>Général</a></li><li><a href='#o_tabsParametre2'>Utilitaire</a></li><li><a href='#o_tabsParametre3'>Apparence</a></li><li><a href='#o_tabsParametre4'>Traceur</a></li></ul><div id='o_tabsParametre1'/><div id='o_tabsParametre2'/><div id='o_tabsParametre3'/><div id='o_tabsParametre4'/></div>`);
    }

    // --- Cycle de vie et affichage ---

    /**
     * Affiche la boîte et initialise les onglets ainsi que les formulaires à la création.
     *
     * @override
     * @async
     * @returns {Promise<BoiteParametre>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (await super.afficher()) {
            const vh = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
            $j("#o_boiteParametre").css("height", Math.min(450, Math.floor(vh * 0.6)) + "px");
            $j("#o_tabsParametre").tabs({ activate: () => { this.css(); } }).removeClass("ui-widget");
            // Désactive l'onglet Traceur tant qu'aucune clé traceur n'est configurée
            if (!monProfilUtilisateur.parametre["cleTraceur"].valeur) {
                $j("#o_tabsParametre").tabs("disable", 3);
            }
            this.#parametreStyle().#parametreUtilitaire().#parametreGeneral().#parametreTraceur().css().event();
        }
        return this;
    }

    /**
     * Applique le style propre à la boîte (onglets et survol selon le thème utilisateur).
     *
     * @override
     * @returns {BoiteParametre} Instance courante pour le chaînage.
     */
    css() {
        super.css();
        $j(".o_tabs .ui-widget-header .ui-tabs-anchor").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        $j(".o_content a").unbind("mouseenter mouseleave").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
        $j(".o_content li:not(.ui-state-active) a").css("color", "inherit");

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

    /**
     * Ajoute les événements de sauvegarde automatique sur les champs de configuration.
     *
     * @override
     * @returns {BoiteParametre} Instance courante pour le chaînage.
     */
    event() {
        super.event();

        // Écouteur délégué pour les champs texte ('input') et les sélecteurs de couleur
        /** @sequence Modifier et sauvegarder un paramètre texte ou couleur */
        $j("#o_boiteParametre").on("input", ".o_input:not([type='checkbox']):not([type='color']), .o_inputColor", function (e) {
            // Retire le suffixe 'Picker' pour retrouver l'identifiant réel du paramètre couleur
            const paramId = this.id.replace('Picker', '');
            const param = monProfilUtilisateur.parametre[paramId];
            if (param) {
                if (param.type === 'color') {
                    param.valeur = e.currentTarget.value.padEnd(7, "0");
                    $j(`#${param.id}Picker`).val(param.valeur);
                } else {
                    param.valeur = e.currentTarget.value;
                }
                param.sauvegarde();
            }
        });

        // Écouteur délégué pour les cases à cocher et les listes déroulantes
        /** @sequence Modifier et sauvegarder une case à cocher ou une liste déroulante */
        $j("#o_boiteParametre").on("change", ".o_checkbox, select.o_input", function (e) {
            const paramId = this.id;
            const param = monProfilUtilisateur.parametre[paramId];
            if (param) {
                if (param.type === 'checkbox') {
                    param.valeur = e.currentTarget.checked;
                } else if (param.type === 'select') {
                    param.valeur = parseInt(e.currentTarget.value);
                }
                param.sauvegarde();
            }
        });

        // Initialisation des spinners pour les paramètres numériques et attachement de leurs événements
        const numberParams = [
            "uniteAntisondeTerrain", "uniteAntisondeDome", "uniteSonde",
            "intervalleTraceurJoueur", "nbPageTraceurJoueur", "intervalleTraceurAlliance"
        ];

        for (const paramId of numberParams) {
            const param = monProfilUtilisateur.parametre[paramId];
            if (param && param.type === 'number') {
                const spinnerOptions = {
                    classes: { "ui-spinner": "o_number ui-corner-all" },
                    numberFormat: "i",
                    stop: (event) => {
                        param.valeur = numeral(event.target.value).value();
                        param.sauvegarde();
                    }
                };

                if (paramId === "intervalleTraceurJoueur" || paramId === "intervalleTraceurAlliance") {
                    spinnerOptions.min = 5;
                    spinnerOptions.max = 1440;
                    spinnerOptions.step = 5;
                } else if (paramId === "nbPageTraceurJoueur") {
                    spinnerOptions.min = 1;
                    spinnerOptions.max = 5;
                } else {
                    spinnerOptions.min = 0;
                }

                $j(`#${paramId}`).spinner(spinnerOptions);

                // Synchronise et sauvegarde également lors de la saisie directe au clavier dans le spinner
                /** @sequence Saisir directement un paramètre numérique et le sauvegarder */
                $j(`#${paramId}`).on("input", (e) => {
                    param.valeur = numeral(e.currentTarget.value).value();
                    $j(e.currentTarget).spinner("value", param.valeur);
                    param.sauvegarde();
                });
            }
        }

        return this;
    }

    // --- Construction des onglets de paramètres ---

    /**
     * Génère le formulaire de l'onglet Apparence à partir des paramètres de style.
     *
     * @private
     * @returns {BoiteParametre} Instance courante pour le chaînage.
     */
    #parametreStyle() {
        let content = ``;
        for (const param of this.#paramStyle) {
            content += monProfilUtilisateur.parametre[param].getForm();
        }
        $j("#o_tabsParametre3").append(`<form>${content}</form>`);
        return this;
    }

    /**
     * Génère le formulaire de l'onglet Utilitaire avec les identifiants de sections forum requises.
     *
     * @private
     * @returns {BoiteParametre} Instance courante pour le chaînage.
     */
    #parametreUtilitaire() {
        if (sectionsRequises) {
            this.#paramUtilitaire = Array.from(sectionsRequises).map(s => s.nom);
            for (const nomSection of this.#paramUtilitaire) {
                if (!monProfilUtilisateur.parametre[nomSection]) {
                    console.warn(`[BoiteParametre] Paramètre "${nomSection}" non trouvé dans monProfilUtilisateur.parametre. Création d'un nouveau.`);
                    // Crée un paramètre de saisie libre avec le nom de section comme libellé
                    monProfilUtilisateur.parametre[nomSection] = new ParametreUI(nomSection, nomSection, 'input');
                }
            }
        } else {
            console.error("[BoiteParametre] sectionsRequises est indéfini.");
        }

        let content = ``;
        // Trie les sections par ordre alphabétique pour un affichage cohérent
        const sortedParams = [...this.#paramUtilitaire].sort();

        for (const param of sortedParams) {
            if (monProfilUtilisateur.parametre[param]) {
                content += monProfilUtilisateur.parametre[param].getForm();
            } else {
                console.error(`[BoiteParametre] Erreur: monProfilUtilisateur.parametre[${param}] est indéfini lors de la génération du formulaire.`);
            }
        }
        $j("#o_tabsParametre2").append(`<p class='left reduce gras'>Saisissez les identifiants des sections de votre utilitaire</p><form>${content}</form>`);
        return this;
    }

    /**
     * Génère le formulaire de l'onglet Général.
     *
     * @private
     * @returns {BoiteParametre} Instance courante pour le chaînage.
     */
    #parametreGeneral() {
        $j("#o_tabsParametre1").append(`<form>
            <p class='left reduce gras'>L'affectation sera automatique lors de la consultation de la page ressource</p>
            ${monProfilUtilisateur.parametre[this.#paramGeneral[0]].getForm()}
            <p class='left reduce gras'>La méthode sera sélectionnée par défaut dans le lanceur de flood</p>
            ${monProfilUtilisateur.parametre[this.#paramGeneral[1]].getForm()}
            <p class='left reduce gras'>Indiquez le nombre d'unité selon l'objectif</p>
            <p class='left small'><em>Le nombre est choisi aléatoirement entre 90% du max et le max.</em></p>
            ${monProfilUtilisateur.parametre[this.#paramGeneral[2]].getForm() + monProfilUtilisateur.parametre[this.#paramGeneral[3]].getForm() + monProfilUtilisateur.parametre[this.#paramGeneral[4]].getForm()}
        </form>`);
        return this;
    }

    /**
     * Génère le formulaire de l'onglet Traceur.
     *
     * @private
     * @returns {BoiteParametre} Instance courante pour le chaînage.
     */
    #parametreTraceur() {
        $j("#o_tabsParametre4").append(`<form>
            <p class='left reduce gras'>Paramètres pour le traçage des joueurs</p>
            ${monProfilUtilisateur.parametre[this.#paramTraceur[0]].getForm() + monProfilUtilisateur.parametre[this.#paramTraceur[1]].getForm() + monProfilUtilisateur.parametre[this.#paramTraceur[2]].getForm()}
            <p class='left reduce gras'>Paramètres pour le traçage des alliances</p>
            ${monProfilUtilisateur.parametre[this.#paramTraceur[3]].getForm() + monProfilUtilisateur.parametre[this.#paramTraceur[4]].getForm()}
        </form>`);
        return this;
    }
});
