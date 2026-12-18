/*
 * Combat.js
 * Boîte d'outils d'attaque : analyse de rapports, simulation de combats et calcul des temps de trajet.
 * Hraesvelg
 **********************************************************************/

/**
 * Classe permettant d'analyser, simuler et planifier des attaques.
 *
 * @class BoiteCombat
 * @extends Boite
 */
Utils.register(class BoiteCombat extends Boite {
    /**
     * Armée du joueur courant mise en cache pour le pré-remplissage du simulateur.
     *
     * @private
     * @type {?Armee}
     */
    #armee = null;

    /**
     * Cache des coordonnées des joueurs (x, y) indexées par pseudo pour le calcul des trajets.
     *
     * @private
     * @type {Object<string, {x: number, y: number}>}
     */
    #coordonnees = {};

    /**
     * Initialise la boîte d'outils d'attaque avec ses quatre onglets.
     */
    constructor() {
        super(
            "o_boiteCombat",
            "Outils d'Attaque",
            `<div id='o_tabsCombat' class='o_tabs'><ul><li><a href='#o_tabsCombat1'>Analyser</a></li><li><a href='#o_tabsCombat2'>Simuler</a></li><li><a href='#o_tabsCombat3'>Multi-flood</a></li><li><a href='#o_tabsCombat4'>Temps de trajet</a></li></ul><div id='o_tabsCombat1'/><div id='o_tabsCombat2'/><div id='o_tabsCombat3'/><div id='o_tabsCombat4'/></div>`
        );
    }

    // --- Cycle de vie de la boîte ---

    /**
     * Affiche la boîte et initialise ses onglets au premier affichage.
     *
     * @async
     * @override
     * @returns {Promise<BoiteCombat>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (await super.afficher()) {
            // L'onglet Multi-flood (index 2) reste désactivé tant qu'il n'est pas implémenté
            $j("#o_tabsCombat").tabs({ disabled: [2], activate: () => { this.css(); } }).removeClass("ui-widget");
            this.#analyser();
            await this.#simuler();
            this.#calculatrice().css().event();
        }
        return this;
    }

    /**
     * Applique le style propre à la boîte et aux onglets selon le thème utilisateur.
     *
     * @override
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    css() {
        super.css();
        // Alternance des lignes dans les tableaux d'analyse et de calculatrice
        $j("#o_resultatCombat tr:even, .o_tabs .ui-widget-header .ui-tabs-anchor, #o_calculatriceCombat tr:even")
            .css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        $j(".o_tabs .ui-widget-header .ui-tabs-anchor")
            .css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        // Couleur des liens et effet de survol sur les onglets inactifs
        $j(".o_content a").unbind("mouseenter mouseleave")
            .css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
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

    // --- Onglet Analyser ---

    /**
     * Construit le formulaire d'analyse d'un rapport de combat.
     *
     * @private
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    #analyser() {
        $j("#o_tabsCombat1").append("<textarea id='o_rcCombat' class='o_maxWidth' placeholder='Rapport de combat...'></textarea><div class='o_marginT15' style='max-height:200px;overflow:auto'><table id='o_resultatCombat' class='o_maxWidth'></table></div>");
        return this.#eventAnalyser();
    }

    /**
     * Attache l'événement de saisie pour analyser un rapport de combat en temps réel.
     *
     * @private
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    #eventAnalyser() {
        /** @sequence Analyser le rapport de combat collé dans la boîte */
        $j("#o_rcCombat").on("input", async (e) => {
            const combat = new Combat({ RC: e.currentTarget.value });
            if (await combat.analyse()) {
                $j("#o_resultatCombat").html(await combat.toHTMLBoite());
                this.css();
            } else {
                $j.toast({ ...TOAST_WARNING, text: "Le rapport de combat ne peut pas être analysé." });
            }
        });
        return this;
    }

    // --- Onglet Simuler ---

    /**
     * Construit le formulaire du simulateur de combat et initialise ses composants jQuery UI.
     *
     * @async
     * @private
     * @returns {Promise<BoiteCombat>} Instance courante pour le chaînage.
     */
    async #simuler() {
        const recherches = await monProfilJoueur.lire('Niveaux Recherches');
        const constructions = await monProfilJoueur.lire('Niveaux Constructions');
        const html = `<table id="o_simulateur">
            <tr><td valign="top">
                <table id="o_simulateurArmee">
                <tr style="display:none"><td id="o_switchAvantApres" colspan="5" class="centre">Avant combat / Après combat</td></td></tr>
                <tr class="gras"><td><span id="o_placementAtt" class="cursor">${IMG_FLECHE} Attaquant ${IMG_FLECHE}</span> <span id="o_copierAtt">${IMG_COPY}</span></td><td colspan="3"><span id="o_switchArmee" class="cursor">${IMG_GAUCHE}  ${IMG_DROITE}</span></td><td><span id="o_copierDef">${IMG_COPY}</span> <span id="o_placementDef" class="cursor">${IMG_FLECHE} Défenseur ${IMG_FLECHE}</span></td>
                <tr><td><input value='0' size='12' name='o_unite1_1'/></td><td colspan="3">${NOM_UNITE[1]}</td><td><input value='0' size='12' name='o_unite2_1'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_2'/></td><td colspan="3">${NOM_UNITE[2]}</td><td><input value='0' size='12' name='o_unite2_2'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_3'/></td><td colspan="3">${NOM_UNITE[3]}</td><td><input value='0' size='12' name='o_unite2_3'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_4'/></td><td colspan="3">${NOM_UNITE[4]}</td><td><input value='0' size='12' name='o_unite2_4'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_5'/></td><td colspan="3">${NOM_UNITE[5]}</td><td><input value='0' size='12' name='o_unite2_5'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_6'/></td><td colspan="3">${NOM_UNITE[6]}</td><td><input value='0' size='12' name='o_unite2_6'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_7'/></td><td colspan="3">${NOM_UNITE[7]}</td><td><input value='0' size='12' name='o_unite2_7'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_8'/></td><td colspan="3">${NOM_UNITE[8]}</td><td><input value='0' size='12' name='o_unite2_8'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_9'/></td><td colspan="3">${NOM_UNITE[9]}</td><td><input value='0' size='12' name='o_unite2_9'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_10'/></td><td colspan="3">${NOM_UNITE[10]}</td><td><input value='0' size='12' name='o_unite2_10'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_11'/></td><td colspan="3">${NOM_UNITE[11]}</td><td><input value='0' size='12' name='o_unite2_11'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_12'/></td><td colspan="3">${NOM_UNITE[12]}</td><td><input value='0' size='12' name='o_unite2_12'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_13'/></td><td colspan="3">${NOM_UNITE[13]}</td><td><input value='0' size='12' name='o_unite2_13'/></td></tr>
                <tr><td><input value='0' size='12' name='o_unite1_14'/></td><td colspan="3">${NOM_UNITE[14]}</td><td><input value='0' size='12' name='o_unite2_14'/></td></tr>
                <tr><td id="o_vieAtt" class="right">0</td><td>${IMG_VIE}</td><td>Vie</td><td>${IMG_VIE}</td><td id="o_vieDef" class="right">0</td></tr>
                <tr><td id="o_degatAtt" class="right">0</td><td>${IMG_ATT}</td><td>Dégât</td><td>${IMG_DEF}</td><td id="o_degatDef" class="right">0</td></tr>
                </table>
            </td><td valign="top">
                <table id="o_simulateurNiveau">
                <tr class="gras entete"><td id="o_bonusAtt" class="cursor">${IMG_FLECHE} Attaquant ${IMG_FLECHE}</td><td colspan="2"></td><td id="o_bonusDef" class="cursor">${IMG_FLECHE} Défenseur ${IMG_FLECHE}</td>
                <tr><td><input id="o_bouclier1" value='${recherches[1]}' size='6' name='o_bouclier1'/></td><td colspan="2">Bouclier</td><td><input id="o_bouclier2" value='${recherches[1]}' size='6' name='o_bouclier2'/></td></tr>
                <tr><td><input id="o_armes1" value='${recherches[2]}' size='6' name='o_armes1'/></td><td colspan="2">Armes</td><td><input id="o_armes2" value='${recherches[2]}' size='6' name='o_armes2'/></td></tr>
                <tr><td><input id="o_etable1" value='${constructions[12]}' size='6' name='o_etable1'/></td><td colspan="2">Etable à cochenilles</td><td><input id="o_etable2" value='${constructions[12]}' size='6' name='o_etable2'/></td></tr>
                <tr><td colspan="4" height="20"></td></tr>
                <tr class="gras entete centre"><td id="o_bonusLieu" colspan="4" class="cursor">${IMG_FLECHE} Lieu ${IMG_FLECHE}</td></tr>
                <tr><td></td><td class="right"><input id="o_terrain" type="radio" name="o_lieu" value="${LIEU.TERRAIN}" checked></td><td class="left">Terrain</td><td></td></tr>
                <tr><td></td><td class="right"><input id="o_dome" type="radio" value="${LIEU.DOME}" name="o_lieu"></td><td class="left">Dome</td><td><input id="o_domeNiveau" value='${constructions[9]}' size='6' name='o_dome'/></td></tr>
                <tr><td></td><td class="right"><input id="o_loge" type="radio" value="${LIEU.LOGE}" name="o_lieu"></td><td class="left">Loge</td><td><input id="o_logeNiveau" value='${constructions[10]}' size='6' name='o_loge'/></td></tr>
                <tr><td colspan="4" height="20"></td></td></tr>
                <tr class="gras entete centre"><td colspan="5">Position</td></tr>
                <tr><td id="o_positionAtt" class="gras">Attaquant</td><td colspan="2"><div id="o_positionJoueur"></div></td><td id="o_positionDef">Défenseur</td></tr>
                <tr><td colspan="4" height="20"></td></td></tr>
                <tr><td colspan="4" class="centre"><button id="o_simuler" class="o_button">Simuler</button></td></td></tr>
                </table>
            </td></tr>
            </table>`;
        $j("#o_tabsCombat2").append(html);

        // Initialisation des spinners numériques (unités et niveaux technologiques/bâtiments)
        $j("#o_simulateurArmee input").spinner({ min: 0, numberFormat: "i" });
        $j("#o_bouclier1, #o_armes1, #o_bouclier2, #o_armes2, #o_etable1, #o_etable2").spinner({ min: 0, max: 50, numberFormat: "d2" });
        $j("#o_logeNiveau, #o_domeNiveau").spinner({ min: 0, max: 50, numberFormat: "d2" });

        // Sélecteur de position du joueur courant (0 = attaquant, 1 = défenseur)
        $j("#o_positionJoueur").slider({
            min: 0,
            max: 1,
            change: (e, ui) => {
                if (ui.value) {
                    $j("#o_positionAtt").removeClass("gras");
                    $j("#o_positionDef").addClass("gras");
                } else {
                    $j("#o_positionDef").removeClass("gras");
                    $j("#o_positionAtt").addClass("gras");
                }
            }
        });
        return await this.#eventSimulateur();
    }

    /**
     * Attache les événements du simulateur (saisie d'unités, placements, bonus et lancement).
     *
     * @async
     * @private
     * @returns {Promise<BoiteCombat>} Instance courante pour le chaînage.
     */
    async #eventSimulateur() {
        // Mise à jour en direct des statistiques lors de la saisie sur les quantités d'unités
        /** @sequence Saisir les unités du simulateur et recalculer les statistiques */
        $j("#o_simulateurArmee input").on("input spin", (e, ui) => {
            const nombre = numeral(ui ? ui.value : e.currentTarget.value).value();
            const name = $j(e.currentTarget).attr("name");
            // Si le champ contient "1_", il correspond à l'attaquant, sinon au défenseur
            if (name.includes("1_")) {
                this.#actualiserStatistique(name, nombre);
            } else {
                this.#actualiserStatistique("", 0, name, nombre);
            }
            $j(e.currentTarget).spinner("value", nombre);
        });

        /** @sequence Pré-remplir ou vider l'armée de l'attaquant depuis l'armée du joueur */
        $j("#o_placementAtt").click(() => {
            if (this.#armee) {
                this.#placerArmee(1).#actualiserStatistique();
            } else {
                this.#armee = new Armee();
                this.#armee.getArmee().then((data) => {
                    this.#armee.chargeData(data);
                    this.#placerArmee(1).#actualiserStatistique();
                });
            }
            return false;
        });

        /** @sequence Pré-remplir ou vider l'armée du défenseur depuis l'armée du joueur */
        $j("#o_placementDef").click(() => {
            if (this.#armee) {
                this.#placerArmee(0).#actualiserStatistique();
            } else {
                this.#armee = new Armee();
                this.#armee.getArmee().then((data) => {
                    this.#armee.chargeData(data);
                    this.#placerArmee(0).#actualiserStatistique();
                });
            }
            return false;
        });

        /** @sequence Permuter les armées, bonus et position entre attaquant et défenseur */
        $j("#o_switchArmee").click(() => {
            this.#permuterArmee().#actualiserStatistique();
            return false;
        });

        /** @sequence Ouvrir l'import texte pour l'armée de l'attaquant */
        $j("#o_copierAtt").click(() => { this.#copierCollerArmee("ATT"); });

        /** @sequence Ouvrir l'import texte pour l'armée du défenseur */
        $j("#o_copierDef").click(() => { this.#copierCollerArmee("DEF"); });

        /** @sequence Basculer les bonus Armes/Bouclier/Étable de l'attaquant sur ceux du joueur */
        $j("#o_bonusAtt").click(async () => {
            const recherches = await monProfilJoueur.lire('Niveaux Recherches');
            const constructions = await monProfilJoueur.lire('Niveaux Constructions');
            $j("#o_armes1").spinner("value", $j("#o_armes1").spinner("value") == recherches[2] ? 0 : recherches[2]);
            $j("#o_bouclier1").spinner("value", $j("#o_bouclier1").spinner("value") == recherches[1] ? 0 : recherches[1]);
            $j("#o_etable1").spinner("value", $j("#o_etable1").spinner("value") == constructions[12] ? 0 : constructions[12]);
            this.#actualiserStatistique();
            return false;
        });

        /** @sequence Basculer les bonus Armes/Bouclier/Étable du défenseur sur ceux du joueur */
        $j("#o_bonusDef").click(async () => {
            const recherches = await monProfilJoueur.lire('Niveaux Recherches');
            const constructions = await monProfilJoueur.lire('Niveaux Constructions');
            $j("#o_armes2").spinner("value", $j("#o_armes2").spinner("value") == recherches[2] ? 0 : recherches[2]);
            $j("#o_bouclier2").spinner("value", $j("#o_bouclier2").spinner("value") == recherches[1] ? 0 : recherches[1]);
            $j("#o_etable2").spinner("value", $j("#o_etable2").spinner("value") == constructions[12] ? 0 : constructions[12]);
            this.#actualiserStatistique();
            return false;
        });

        // Recalcul des statistiques dès qu'un niveau de recherche change
        /** @sequence Ajuster le bonus Bouclier de l'attaquant */
        $j("#o_bouclier1").on("input spin", (e, ui) => { this.#actualiserStatistique("", 0, "", 0, numeral(ui ? ui.value : e.currentTarget.value).value()); });
        /** @sequence Ajuster le bonus Armes de l'attaquant */
        $j("#o_armes1").on("input spin", (e, ui) => { this.#actualiserStatistique("", 0, "", 0, -1, numeral(ui ? ui.value : e.currentTarget.value).value()); });
        /** @sequence Ajuster le bonus Bouclier du défenseur */
        $j("#o_bouclier2").on("input spin", (e, ui) => { this.#actualiserStatistique("", 0, "", 0, -1, -1, numeral(ui ? ui.value : e.currentTarget.value).value()); });
        /** @sequence Ajuster le bonus Armes du défenseur */
        $j("#o_armes2").on("input spin", (e, ui) => { this.#actualiserStatistique("", 0, "", 0, -1, -1, -1, numeral(ui ? ui.value : e.currentTarget.value).value()); });

        // Événements sur le lieu de combat et les niveaux Dôme / Loge
        /** @sequence Changer le lieu du combat et recalculer les statistiques */
        $j("#o_simulateurNiveau input[name='o_lieu']").change(() => { this.#actualiserStatistique(); });

        /** @sequence Basculer les niveaux de Dôme et de Loge sur ceux du joueur */
        $j("#o_bonusLieu").click(async () => {
            const constructions = await monProfilJoueur.lire('Niveaux Constructions');
            $j("#o_domeNiveau").spinner("value", $j("#o_domeNiveau").spinner("value") == constructions[9] ? 0 : constructions[9]);
            $j("#o_logeNiveau").spinner("value", $j("#o_logeNiveau").spinner("value") == constructions[10] ? 0 : constructions[10]);
            this.#actualiserStatistique();
            return false;
        });
        /** @sequence Ajuster le niveau de Dôme et recalculer les statistiques */
        $j("#o_domeNiveau").on("input spin", (e, ui) => { this.#actualiserStatistique("", 0, "", 0, -1, -1, -1, -1, numeral(ui ? ui.value : e.currentTarget.value).value()); });
        /** @sequence Ajuster le niveau de Loge et recalculer les statistiques */
        $j("#o_logeNiveau").on("input spin", (e, ui) => { this.#actualiserStatistique("", 0, "", 0, -1, -1, -1, -1, -1, numeral(ui ? ui.value : e.currentTarget.value).value()); });

        /** @sequence Lancer la simulation de combat à partir du formulaire */
        $j("#o_simuler").click(async () => {
            await this.#lancerSimulation();
            return false;
        });
        return this;
    }

    /**
     * Collecte les saisies du simulateur, exécute la simulation et affiche les troupes survivantes.
     *
     * @async
     * @private
     * @returns {Promise<BoiteCombat>} Instance courante pour le chaînage.
     */
    async #lancerSimulation() {
        const uniteATT = {};
        const uniteDef = {};
        // Extraction des quantités saisies pour l'attaquant puis le défenseur
        $j("#o_simulateurArmee tr:gt(1)").find("input:eq(0)").each((i, elt) => { uniteATT[NOM_UNITE[i + 1]] = $j(elt).spinner("value"); });
        $j("#o_simulateurArmee tr:gt(1)").find("input:eq(1)").each((i, elt) => { uniteDef[NOM_UNITE[i + 1]] = $j(elt).spinner("value"); });

        // Préparation de l'instance Combat et injection des niveaux technologiques/bâtiments
        const combat = new Combat({
            id: moment().valueOf(),
            lieu: $j("input[name='o_lieu']:checked").val(),
            attaquant: new Armee({ unite: uniteATT }),
            defenseur: new Armee({ unite: uniteDef }),
            pointDeVue: $j("#o_positionJoueur").slider("value")
        });
        const recherchesAttaquant = await combat.attaquant.lire('Niveaux Recherches');
        const recherchesDefenseur = await combat.defenseur.lire('Niveaux Recherches');
        recherchesAttaquant[1] = $j("#o_bouclier1").spinner("value");
        recherchesAttaquant[2] = $j("#o_armes1").spinner("value");
        recherchesDefenseur[1] = $j("#o_bouclier2").spinner("value");
        recherchesDefenseur[2] = $j("#o_armes2").spinner("value");
        await combat.attaquant.ecrire("Niveaux Recherches", recherchesAttaquant);
        await combat.defenseur.ecrire("Niveaux Recherches", recherchesDefenseur);
        const constructionsDefenseur = await combat.defenseur.lire('Niveaux Constructions');
        constructionsDefenseur[9] = $j("#o_domeNiveau").spinner("value");
        constructionsDefenseur[10] = $j("#o_logeNiveau").spinner("value");
        await combat.defenseur.ecrire("Niveaux Constructions", constructionsDefenseur);

        // Exécution de la simulation si les deux camps disposent d'au moins une unité
        if (combat.armee1.getSommeUnite() && combat.armee2.getSommeUnite()) {
            await combat.simuler();
            combat.genererRC();
            // Affichage des armées survivantes dans les champs du formulaire
            for (let i = 1; i <= 14; i++) {
                $j("input[name='o_unite1_" + i + "']").spinner("value", combat.armee1Ap.unite[i]);
                $j("input[name='o_unite2_" + i + "']").spinner("value", combat.armee2Ap.unite[i]);
            }
            this.#actualiserStatistique();

            /** @sequence Basculer l'affichage du simulateur entre les armées avant et après combat */
            $j("#o_switchAvantApres").off().click(() => {
                const armeeAttTmp = [];
                const armeeDefTmp = [];
                for (let i = 1; i <= 14; i++) {
                    armeeAttTmp.push($j("input[name='o_unite1_" + i + "']").spinner("value"));
                    armeeDefTmp.push($j("input[name='o_unite2_" + i + "']").spinner("value"));
                }
                // Si le formulaire affiche actuellement l'armée après combat, on restaure celle d'avant
                if (combat.armee1Ap.unite.slice(1).every((elt, i) => elt == armeeAttTmp[i])
                    && combat.armee2Ap.unite.slice(1).every((elt, i) => elt == armeeDefTmp[i])) {
                    for (let i = 1; i <= 14; i++) {
                        $j("input[name='o_unite1_" + i + "']").spinner("value", combat.armee1.unite[i]);
                        $j("input[name='o_unite2_" + i + "']").spinner("value", combat.armee2.unite[i]);
                    }
                } else {
                    for (let i = 1; i <= 14; i++) {
                        $j("input[name='o_unite1_" + i + "']").spinner("value", combat.armee1Ap.unite[i]);
                        $j("input[name='o_unite2_" + i + "']").spinner("value", combat.armee2Ap.unite[i]);
                    }
                }
                this.#actualiserStatistique();
            }).parent().show();
        } else {
            $j.toast({ ...TOAST_ERROR, text: "Le combat ne peut pas etre simulé : aucune unité." });
        }
        return this;
    }

    /**
     * Remplit ou vide les champs d'unités d'un camp à partir de l'armée du joueur courant.
     *
     * @private
     * @param {number} position - Camp cible (1 pour l'attaquant, 0 pour le défenseur).
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    #placerArmee(position) {
        const armeeTmp = [];
        const colIdx = position ? 0 : 1;
        // On compare les valeurs actuelles à l'armée mémorisée pour basculer entre remplissage et remise à zéro
        for (let i = 1; i < this.#armee.unite.length; i++) {
            armeeTmp.push($j(`#o_simulateurArmee tr:eq(${i + 1}) input:eq(${colIdx})`).spinner("value"));
        }
        const dejaRemplie = this.#armee.unite.slice(1).every((elt, i) => elt == armeeTmp[i]);
        for (let i = 1; i < this.#armee.unite.length; i++) {
            $j(`#o_simulateurArmee tr:eq(${i + 1}) input:eq(${colIdx})`).spinner("value", dejaRemplie ? 0 : this.#armee.unite[i]);
        }
        return this;
    }

    /**
     * Inverse les armées, les bonus (Armes/Bouclier) et la position entre attaquant et défenseur.
     *
     * @private
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    #permuterArmee() {
        // Permutation des quantités d'unités
        for (let i = 0; i < 14; i++) {
            const valueTmp = $j("input[name='o_unite1_" + (i + 1) + "']").spinner("value");
            $j("input[name='o_unite1_" + (i + 1) + "']").spinner("value", $j("input[name='o_unite2_" + (i + 1) + "']").spinner("value"));
            $j("input[name='o_unite2_" + (i + 1) + "']").spinner("value", valueTmp);
        }
        // Permutation des bonus Armes et Bouclier
        const tmpBonusArme = $j("#o_armes1").spinner("value");
        const tmpBonusBouclier = $j("#o_bouclier1").spinner("value");
        $j("#o_armes1").spinner("value", $j("#o_armes2").spinner("value"));
        $j("#o_bouclier1").spinner("value", $j("#o_bouclier2").spinner("value"));
        $j("#o_armes2").spinner("value", tmpBonusArme);
        $j("#o_bouclier2").spinner("value", tmpBonusBouclier);
        // Inversion de la position du joueur
        const tmpPosition = $j("#o_positionJoueur").slider("option", "value");
        $j("#o_positionJoueur").slider("option", "value", 1 - tmpPosition);
        return this;
    }

    /**
     * Recalcule et affiche les totaux de vie et de dégâts des deux camps.
     *
     * @private
     * @param {string} [nameAtt=""] - Nom du champ attaquant en cours d'édition.
     * @param {number} [valueAtt=0] - Valeur saisie pour le champ attaquant actif.
     * @param {string} [nameDef=""] - Nom du champ défenseur en cours d'édition.
     * @param {number} [valueDef=0] - Valeur saisie pour le champ défenseur actif.
     * @param {number} [bouclier1=-1] - Surcharge éventuelle du niveau Bouclier attaquant.
     * @param {number} [armes1=-1] - Surcharge éventuelle du niveau Armes attaquant.
     * @param {number} [bouclier2=-1] - Surcharge éventuelle du niveau Bouclier défenseur.
     * @param {number} [armes2=-1] - Surcharge éventuelle du niveau Armes défenseur.
     * @param {number} [niveauDome=-1] - Surcharge éventuelle du niveau Dôme.
     * @param {number} [niveauLoge=-1] - Surcharge éventuelle du niveau Loge.
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    #actualiserStatistique(nameAtt = "", valueAtt = 0, nameDef = "", valueDef = 0, bouclier1 = -1, armes1 = -1, bouclier2 = -1, armes2 = -1, niveauDome = -1, niveauLoge = -1) {
        const armesAtt = armes1 != -1 ? armes1 : $j("#o_armes1").spinner("value");
        const bouclierAtt = bouclier1 != -1 ? bouclier1 : $j("#o_bouclier1").spinner("value");
        const armesDef = armes2 != -1 ? armes2 : $j("#o_armes2").spinner("value");
        const bouclierDef = bouclier2 != -1 ? bouclier2 : $j("#o_bouclier2").spinner("value");
        const lieu = parseInt($j("#o_simulateurNiveau input[name='o_lieu']:checked").val(), 10);
        let bonusLieu = 0;
        switch (lieu) {
            case LIEU.DOME:
                bonusLieu = niveauDome != -1 ? niveauDome : $j("#o_domeNiveau").spinner("value");
                break;
            case LIEU.LOGE:
                bonusLieu = niveauLoge != -1 ? niveauLoge : $j("#o_logeNiveau").spinner("value");
                break;
            default:
                break;
        }

        // Calcul des statistiques de l'attaquant
        let armee = new Armee();
        $j("#o_simulateurArmee tr:gt(1)").find("input:eq(0)").each((i, elt) => { armee.unite[i + 1] = $j(elt).attr("name") == nameAtt ? valueAtt : $j(elt).spinner("value"); });
        $j("#o_vieAtt").text(numeral(armee.getTotalVie(bouclierAtt)).format());
        $j("#o_degatAtt").text(numeral(armee.getTotalAtt(armesAtt)).format());

        // Calcul des statistiques du défenseur (avec bonus de lieu)
        armee = new Armee();
        $j("#o_simulateurArmee tr:gt(1)").find("input:eq(1)").each((i, elt) => { armee.unite[i + 1] = $j(elt).attr("name") == nameDef ? valueDef : $j(elt).spinner("value"); });
        $j("#o_vieDef").text(numeral(armee.getTotalVie(bouclierDef, lieu, bonusLieu)).format());
        $j("#o_degatDef").text(numeral(armee.getTotalDef(armesDef)).format());
        return this;
    }

    /**
     * Ouvre la fenêtre modale d'import d'armée par copier-coller pour un camp donné.
     *
     * @private
     * @param {string} position - Camp cible ('ATT' ou 'DEF').
     */
    #copierCollerArmee(position) {
        if ($j("#o_divccarmee").length) {
            $j("#o_divccarmee").show();
            $j("#o_camp").val(position);
        } else {
            $j("body").append(`<div class="voile" id="o_divccarmee">
                <div class="message_voile">
                    <input type="hidden" id="o_camp" value="${position}"/>Importer une Armée
                    <textarea id="o_textAreaArmee" name="textAreaArmee" rows="9" cols="50" style="width:100%;"></textarea>
                    <p>
                        <input id="o_annulerCopie" type="button" value="Annuler"/>
                        <input id="o_afficherAide" type="button" value="Aide"/>
                        <input id="o_importerArmee" type="button" value="Valider" />
                    </p>
                    <p id="o_aideCopierArmee" style="text-align:left; font-size: 0.8em;display:none">
                        Vous pouvez importer une armée de plusieurs façons :
                        <br/>- Ecrire directement une phrase : je veux 30 jsn et 27 artilleuses et encore 50 jeunes soldates naines.
                        <br/>- Copiez une armée de Fourmizzz (Rapport de combat, Page Armée, Armée en attaque...).
                        <br/>- Copiez un fichier Excel.
                        <br/><br/>Vous pouvez utiliser certaines abréviations :
                        <br/>- Pour les armées : jsn, sn, ne, js, s, c, ce, a, ae, se, ta ou tk, tae ou tke, tu, tue.
                        <br/>- Pour les nombres : k ou kilo, M ou mega, G ou giga, T ou tera.
                    </p>
                </div>
            </div>`);

            /** @sequence Fermer la modale d'import d'armée sans appliquer de modification */
            $j("#o_annulerCopie").click(() => {
                $j("#o_divccarmee").hide();
                $j("#o_textAreaArmee").val("");
                return false;
            });

            /** @sequence Afficher ou masquer l'aide à l'import d'armée */
            $j("#o_afficherAide").click(() => {
                $j("#o_aideCopierArmee").is(":visible") ? $j("#o_aideCopierArmee").hide() : $j("#o_aideCopierArmee").show();
                return false;
            });

            /** @sequence Parser le texte saisi et remplir l'armée du camp sélectionné */
            $j("#o_importerArmee").click(() => {
                const armee = new Armee();
                const camp = $j("#o_camp").val() == "ATT" ? 1 : 2;
                armee.parseArmee($j("#o_textAreaArmee").val());
                for (let i = 1; i < armee.unite.length; i++) {
                    $j("input[name='o_unite" + camp + "_" + i + "']").spinner("value", armee.unite[i]);
                }
                $j("#o_divccarmee").hide();
                $j("#o_textAreaArmee").val("");
                this.#actualiserStatistique();
                return false;
            });
        }
    }

    // --- Onglet Temps de trajet ---

    /**
     * Construit le formulaire de calcul des temps de trajet et horaires d'arrivée/retour.
     *
     * @private
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    #calculatrice() {
        const html = `<table id="o_calculatriceCombat" class="centre">
            <thead><tr><th id="o_placementJ" class="cursor" colspan="2">${IMG_FLECHE} Joueur 1 ${IMG_FLECHE}</th><th></th><th>Joueur ou Alliance</th></tr></thead>
            <tr><td></td><td><input type="text" id="o_pseudoTemps" placeholder="Pseudo"/></td><td>-></td><td><input type="text" id="o_cibleJoueurTemps" placeholder="Pseudo1, Pseudo2..."/> <input type="text" id="o_cibleTagTemps" placeholder="tag1, tag2..."/></td></tr>
            <tr><td>Vitesse d'attaque</td><td><input type="number" id="o_vaTemps" value="0" min="0" max="50"/></td><td></td><td></td></tr>
            <tr><td>Dernier mouvement</td><td><input id="o_dernierMvt" placeholder="JJ-MM-AAAA HH:mm"/></td><td></td><td><button id="o_calculerTemps">Calculer</button></td></tr>
            <tr class="reduce"><td colspan="4"><em>Le temps maximal d'un trajet est de <span id="o_indicationTemps">${this.#calculerLimiteTemps(0)}</span>.</em></td></tr>
            </table>`;
        $j("#o_tabsCombat4").append(html);
        return this.#eventCalculatrice();
    }

    /**
     * Attache les événements de la calculatrice de temps de trajet (autocomplétion, datepicker et calcul).
     *
     * @private
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    #eventCalculatrice() {
        /** @sequence Pré-remplir ou vider le joueur source avec le joueur courant */
        $j("#o_placementJ").click(async () => {
            if ($j("#o_pseudoTemps").val() == await monProfilJoueur.lire('Pseudo')) {
                $j("#o_pseudoTemps").val("");
                $j("#o_vaTemps").val(0);
                $j("#o_indicationTemps").text(this.#calculerLimiteTemps(0));
            } else {
                const recherches = await monProfilJoueur.lire('Niveaux Recherches');
                $j("#o_pseudoTemps").val(await monProfilJoueur.lire('Pseudo'));
                $j("#o_vaTemps").val(recherches[6]);
                $j("#o_indicationTemps").text(this.#calculerLimiteTemps(recherches[6]));
            }
        });

        // Autocomplétion sur le joueur source et les cibles (joueurs et tags d'alliances)
        $j("#o_pseudoTemps").autocomplete({
            source: (request, response) => {
                Joueur.rechercher(request.term).then((data) => { response(Utils.extraitRecherche(data, true, false)); });
            },
            position: { my: "left top-5", at: "left bottom" },
            minLength: 3
        });
        $j("#o_cibleJoueurTemps").autocomplete({
            source: (request, response) => { Alliance.rechercher(request.term.split(/,\s*/g).pop()).then((data) => { response(Utils.extraitRecherche(data, true, false)); }); },
            position: { my: "left top-6", at: "left bottom" },
            minLength: 2,
            focus: function () { return false; },
            select: function (event, ui) {
                const terms = this.value.split(/,\s*/g);
                terms.pop();
                terms.push(ui.item.value);
                terms.push("");
                this.value = terms.join(", ");
                return false;
            }
        });
        $j("#o_cibleTagTemps").autocomplete({
            source: (request, response) => { Alliance.rechercher(request.term.split(/,\s*/g).pop()).then((data) => { response(Utils.extraitRecherche(data, false)); }); },
            position: { my: "left top-6", at: "left bottom" },
            minLength: 0,
            focus: function () { return false; },
            select: function (event, ui) {
                const terms = this.value.split(/,\s*/g);
                terms.pop();
                terms.push(ui.item.tag);
                terms.push("");
                this.value = terms.join(", ");
                return false;
            }
        }).data("ui-autocomplete")._renderItem = (ul, item) => {
            return $j("<li>").append(`<a>${item.value_avec_html}</a>`).appendTo(ul);
        };

        $j("#o_dernierMvt").datetimepicker({
            ...DATEPICKER_OPTION, dateFormat: "dd-mm-yy", timeFormat: "HH:mm", timeText: "Horaire", hourText: "Heure", minuteText: "Minute"
        });
        /** @sequence Saisir la vitesse et afficher la limite de temps de trajet */
        $j("#o_vaTemps").on("input", (e) => { $j("#o_indicationTemps").text(this.#calculerLimiteTemps($j(e.currentTarget).val())); });

        /** @sequence Calculer les temps de trajet vers les joueurs et alliances saisis */
        $j("#o_calculerTemps").click(async () => {
            const ref = new Joueur(null, { donneesInitiales: { Pseudo: $j("#o_pseudoTemps").val() } });
            const recherches = await ref.lire('Niveaux Recherches');
            recherches[6] = $j("#o_vaTemps").val();
            await ref.ecrire("Niveaux Recherches", recherches);
            // Sans joueur de référence, le calcul des distances est impossible
            if (!await ref.lire('Pseudo')) {
                $j.toast({ ...TOAST_ERROR, text: "Le joueur 1 n'est pas renseigné." });
                return false;
            }

            // Préparation des listes de joueurs et d'alliances cibles
            const joueurs = [];
            const alliances = [];
            for (let i = 0, tmp = $j("#o_cibleJoueurTemps").val().split(", "); i < tmp.length; i++) {
                if (tmp[i]) joueurs.push(new Joueur(null, { donneesInitiales: { Pseudo: tmp[i] } }));
            }
            for (let i = 0, tmp = $j("#o_cibleTagTemps").val().split(", "); i < tmp.length; i++) {
                if (tmp[i]) alliances.push(new Alliance({ tag: tmp[i] }));
            }

            if (!joueurs.length && !alliances.length) {
                $j.toast({ ...TOAST_ERROR, text: "Vous n'avez pas renseigné de joueur ni d'alliance pour lancer le calcul." });
            } else {
                if (!$j("#o_infosTemps").length) this.#afficherTemps();
                await this.#calculerTemps(ref, joueurs, alliances, $j("#o_dernierMvt").val());
            }
            return false;
        });
        return this;
    }

    /**
     * Calcule la durée maximale d'un trajet pour un niveau de vitesse d'attaque donné.
     *
     * @private
     * @param {number} va - Niveau de vitesse d'attaque.
     * @returns {string} Durée maximale formatée.
     */
    #calculerLimiteTemps(va) {
        return Utils.intToTime(Math.pow(0.9, va) * 637200);
    }

    /**
     * Récupère les coordonnées des cibles et remplit le tableau des temps de trajet.
     *
     * @async
     * @private
     * @param {Joueur} ref - Joueur source servant de point de départ.
     * @param {Array<Joueur>} joueurs - Liste des joueurs cibles.
     * @param {Array<Alliance>} alliances - Liste des alliances cibles.
     * @param {string} [dernierMvt=""] - Date/heure du dernier mouvement pour estimer l'heure de retour.
     * @returns {Promise<BoiteCombat>} Instance courante pour le chaînage.
     */
    async #calculerTemps(ref, joueurs, alliances, dernierMvt = "") {
        try {
            // Agrégation des requêtes réseau nécessaires (carte, profils, descriptions d'alliances)
            const promise = [];
            if (!Object.keys(this.#coordonnees).length) promise.push($j.get("http://outiiil.fr/fzzz/" + Utils.serveur + "/map"));
            if (!await ref.estJoueurCourant()) promise.push(ref.chargerDonneesMembre());
            for (const joueur of joueurs) promise.push(joueur.chargerDonneesMembre());
            for (const alliance of alliances) promise.push(alliance.getDescription());

            const values = await Promise.all(promise);
            const rows = [];
            let ind = 0;

            // Extraction du cache de coordonnées si la carte vient d'être téléchargée
            if (!Object.keys(this.#coordonnees).length) {
                const donnees = JSON.parse(values[ind]);
                for (let i = 0, l = donnees.message.split("\n"); i < l.length; i++) {
                    const tmp = l[i].split(";");
                    this.#coordonnees[tmp[1]] = { x: parseInt(tmp[3], 10), y: parseInt(tmp[2], 10) };
                }
                ind++;
            }
            if (!await ref.estJoueurCourant()) {
                ind++;
            }

            // Calcul des temps de trajet vers les joueurs individuels
            for (let i = 0; i < joueurs.length; i++) {
                const tempsP = await ref.getTempsParcours2(joueurs[i]);
                rows.push($j(`<tr><td>${await joueurs[i].lire('Pseudo')}</td><td>${numeral(await joueurs[i].lire('Terrain de Chasse')).format()}</td><td>${Utils.intToTime(tempsP)}</td><td>${dernierMvt ? moment(dernierMvt, "DD-MM-YYYY HH:mm").add(tempsP, 's').format("D MMM à HH[h]mm[m]ss[s]") : ""}</td></tr>`)[0]);
            }

            // Calcul des temps de trajet vers chaque membre des alliances cibles
            for (let i = 0; i < alliances.length; i++) {
                const lignes = $j(values[i + ind + joueurs.length])
                    .find("#tabMembresAlliance tr:gt(0)")
                    .toArray();

                for (const elt of lignes) {
                    const pseudo = $j(elt).find("td:eq(2)").text();
                    const terrain = numeral($j(elt).find("td:eq(4)").text()).value();

                    if (Object.prototype.hasOwnProperty.call(this.#coordonnees, pseudo)) {
                        const tempsP = await ref.getTempsParcours(
                            this.#coordonnees[pseudo].x,
                            this.#coordonnees[pseudo].y
                        );
                        rows.push(
                            $j(`<tr>
                            <td>${pseudo}</td>
                            <td>${numeral(terrain).format()}</td>
                            <td>${Utils.intToTime(tempsP)}</td>
                            <td>${dernierMvt
                                ? moment(dernierMvt, "DD-MM-YYYY HH:mm")
                                    .add(tempsP, "s")
                                    .format("D MMM à HH[h]mm[m]ss[s]")
                                : ""
                            }</td>
                        </tr>`)[0]
                        );
                    }
                }
            }
            // Rafraîchissement du tableau DataTables
            $j("#o_infosTemps").DataTable().clear().rows.add(rows).draw();
        } catch (error) {
            console.error("[BoiteCombat] Erreur lors du calcul du temps de trajet:", error);
            $j.toast({ ...TOAST_ERROR, text: "Erreur lors du calcul des temps. Consultez la console." });
        }
        return this;
    }

    /**
     * Crée et initialise le tableau DataTables des résultats de temps de trajet.
     *
     * @private
     * @returns {BoiteCombat} Instance courante pour le chaînage.
     */
    #afficherTemps() {
        $j("#o_tabsCombat4").append(`<br/><table id='o_infosTemps'><thead style="background-color:${monProfilUtilisateur.parametre["couleur2"].valeur}"><tr><th>Pseudo</th><th>Terrain</th><th>Temps de trajet</th><th>Retour le</th></tr></thead></table>`);
        $j("#o_infosTemps").DataTable({
            dom: "Bfrtip",
            buttons: ["copyHtml5", "csvHtml5", "excelHtml5"],
            pageLength: 15,
            order: [[1, "desc"]],
            language: {
                zeroRecords: "Aucune information trouvée"
            },
            columnDefs: [
                { type: "quantite-grade", targets: 1, visible: false },
                { type: "moment-D MMM YYYY", targets: 3 },
                { type: "time-unformat", targets: 2 }
            ],
            rowCallback: (row, data, index) => {
                $j(row).css("background-color", index % 2 == 0 ? "inherit" : monProfilUtilisateur.parametre["couleur2"].valeur);
            },
            drawCallback: () => {
                $j(".o_content a, .o_content table, .o_content label").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
            }
        });
        return this;
    }
});
