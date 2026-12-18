/*
 * Ressource.js
 * Page d'extension pour /Ressources.php (lanceur de chasses, boutons max et suivi Compte+).
 **********************************************************************/

/**
 * Classe de page pour `/Ressources.php`.
 * Ajoute un lanceur de chasses interactif avec simulation, ainsi que les boutons d'affectation
 * rapide, l'affectation automatique des ouvrières et le suivi des chasses sans Compte+.
 *
 * @class Ressource
 * @extends Page
 */
Utils.register(class Ressource extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {string}
     */
    static URIs = "/Ressources.php";

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.initData,
        this.prototype.lanceur,
        this.prototype.plus
    ];

    /**
     * Nombre de chasses encore lançables compte tenu de la recherche et des chasses en cours.
     *
     * @protected
     * @type {number}
     */
    _nbChasse = 0;
    /**
     * Armée du joueur utilisée pour simuler et envoyer les chasses.
     *
     * @protected
     * @type {Armee|null}
     */
    _armee = null;

    /**
     * Charge les recherches et l'armée du joueur afin de calculer le nombre de chasses restantes.
     *
     * @async
     * @returns {Promise<void>}
     */
    async initData() {
        const recherches = await monProfilJoueur.lire('Niveaux Recherches');
        this._nbChasse = recherches[5] + 2 - $j("#boite_tdc").text().split(/- Vos chasseuses vont conquérir/g).length;
        this._armee = await monProfilJoueur.lire('Armée');
    }

    /**
     * Injecte le formulaire interactif du lanceur de chasses et câble sa simulation
     * ainsi que l'envoi échelonné des chasses.
     *
     * @async
     * @returns {Promise<Ressource|undefined>} Instance courante pour le chaînage, ou `undefined` si `#boite_tdc` est absent.
     */
    async lanceur() {
        if (!$j("#boite_tdc").length) {
            console.error("[Ressource] Element #boite_tdc introuvable.");
            return;
        }

        // Insertion du panneau de paramétrage, du tableau de simulation et du récapitulatif
        $j("#boite_tdc").after(`<br/><div id='o_prepaChasse' class='boite_amelioration simulateur centre'><h2>Lanceur de Chasses</h2>
            <table id='o_lanceurChasse' class='o_maxWidth o_marginT15' cellspacing=0>
			<tr class='ligne_paire'><td>Terrain à l'arrivée</td><td><input value='${Utils.terrain > 1000000 ? 1000000 : Utils.terrain}' size='21' id='o_chasseTDCDep'/></td><td></td></tr>
			<tr><td>Nombre de chasse</td><td><input value='0' size='21' id='o_chasseNbr'/></td><td><input id='o_chasseNbrAuto' type='checkbox' checked='checked' name='optionAuto'/><label for='o_chasseNbrAuto'>Auto</label></td></tr>
			<tr class='ligne_paire'><td>Terrain par chasse</td><td><input value='0' size='21' id='o_chasseTDCRep'/></td><td><input id='o_chasseTDCRepAuto' type='checkbox' checked='checked' name='optionAuto'/><label for='o_chasseTDCRepAuto'>Auto</label></td></tr>
			<tr><td>Difficulté</td><td><select id='o_chasseDiff' title='Ratio (Attaque de votre Armée) / (Difficulté de chasse) : détermine les pertes et taux de réplique de votre chasse...'><option value='1' class='black'>${RATIO_CHASSE[0].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[0] >= 0.20 ? (100 * REPLIQUE_CHASSE[0]).toFixed(2) + "%" : "< 20%")}</option><option value='2' class='black'>${RATIO_CHASSE[1].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[1] >= 0.20 ? (100 * REPLIQUE_CHASSE[1]).toFixed(2) + "%" : "< 20%")}</option><option value='3' class='black'>${RATIO_CHASSE[2].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[2] >= 0.20 ? (100 * REPLIQUE_CHASSE[2]).toFixed(2) + "%" : "< 20%")}</option><option value='4' class='black'>${RATIO_CHASSE[3].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[3] >= 0.20 ? (100 * REPLIQUE_CHASSE[3]).toFixed(2) + "%" : "< 20%")}</option><option value='5' class='red'>${RATIO_CHASSE[4].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[4] >= 0.20 ? (100 * REPLIQUE_CHASSE[4]).toFixed(2) + "%" : "< 20%")}</option><option value='6' class='red'>${RATIO_CHASSE[5].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[5] >= 0.20 ? (100 * REPLIQUE_CHASSE[5]).toFixed(2) + "%" : "< 20%")}</option><option value='6.5' class='orange'>${RATIO_CHASSE[6].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[6] >= 0.20 ? (100 * REPLIQUE_CHASSE[6]).toFixed(2) + "%" : "< 20%")}</option><option value='7' class='orange'>${RATIO_CHASSE[7].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[7] >= 0.20 ? (100 * REPLIQUE_CHASSE[7]).toFixed(2) + "%" : "< 20%")}</option><option value='7.5' class='orange'>${RATIO_CHASSE[8].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[8] >= 0.20 ? (100 * REPLIQUE_CHASSE[8]).toFixed(2) + "%" : "< 20%")}</option><option value='8' class='green'>${RATIO_CHASSE[9].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[9] >= 0.20 ? (100 * REPLIQUE_CHASSE[9]).toFixed(2) + "%" : "< 20%")}</option><option value='8.5' class='green'>${RATIO_CHASSE[10].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[10] >= 0.20 ? (100 * REPLIQUE_CHASSE[10]).toFixed(2) + "%" : "< 20%")}</option><option value='9' class='green' selected>${RATIO_CHASSE[11].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[11] >= 0.20 ? (100 * REPLIQUE_CHASSE[11]).toFixed(2) + "%" : "< 20%")}</option><option value='10' class='green'>${RATIO_CHASSE[12].toFixed(1)} → Rep10% : ${(REPLIQUE_CHASSE[12] >= 0.20 ? (100 * REPLIQUE_CHASSE[12]).toFixed(2) + "%" : "< 20%")}</option></select></td><td></td></tr>
			<tr class='ligne_paire'><td>Garder des JSN</td><td><input value='0' size='21' id='o_chasseJSN'/></td><td>max : ${numeral(this._armee.nbrJSN).format()}</td></tr>
			<tr><td>Intervalle entre les chasses</td><td><select id='o_chasseInt' title='Intervalle entre les chasses'><option value='2' selected>2 secondes</option><option value='30'>30 secondes</option><option value='60'>1 minute</option><option value='120'>2 minutes</option></select></td><td></td></tr>
			<tr class='ligne_paire'><td colspan='3'><em>Basé sur le lanceur de <a href='http://alliancead2.free.fr/HuntingSimulator.html' class='violet'>Calystene</a></em></td></tr>
			</table>
            <br/><div id='o_simuChasse'><table id='o_simulationChasse' cellspacing=0 class='o_maxWidth'></table></div>
            <button class='o_button o_marginT15 f_success' type='button' id='o_chasseEnvoyer'>Envoyer</button>
            <p class='o_marginT0'><em class='small'>Veuillez rester sur cette page le temps du lancement !</em></p>
            <table id='o_recapChasse' cellspacing=0>
			<tr class='ligne_paire'><td colspan='3' class='gras'>Récapitulatif</td></tr>
			<tr><td>Chasse(s)</td><td>:</td><td id='o_chasseTotal'></td><td></td></tr>
			<tr class='ligne_paire'><td>Temps requis</td><td>:</td><td id='o_chasseTemps'></td></tr>
			<tr><td>Retour</td><td>:</td><td id='o_chasseRetour'></td></tr>
			<tr class='ligne_paire'><td>Rentabilité</td><td>:</td><td id='o_chasseRentabilite'></td></tr>
			<tr><td>Difficulté</td><td>:</td><td id='o_chasseRefDiff'></td></tr>
			<tr class='ligne_paire'><td>Perte estimé</td><td>:</td><td id='o_chassePerte'></td></tr>
			</table></div>`);
        // Initialisation des spinners et ajustement des listes déroulantes
        $j("#o_chasseTDCDep").spinner({ min: 0, numberFormat: "i" });
        $j("#o_chasseJSN").spinner({ min: 0, max: this._armee.nbrJSN, numberFormat: "i" });
        $j("#o_chasseTDCRep").spinner({ min: 1, numberFormat: "i", disabled: true });
        $j("#o_chasseNbr").spinner({ min: 1, max: this._nbChasse, numberFormat: "i", disabled: true });
        $j("#o_chasseDiff, #o_chasseInt").outerWidth($j("#o_chasseTDCDep").parent().width() + 4);
        $j("#o_chasseDiff, #o_chasseInt").outerHeight($j("#o_chasseTDCDep").parent().height());
        $j("#o_chasseDiff").css("color", "green");

        // Calcul initial de la répartition et du récapitulatif
        await this.#preparerChasse();

        // Écouteurs de recalcul dynamique des paramètres de chasse
        /** @sequence Saisir les paramètres de chasse et recalculer le plan de chasse */
        $j("#o_chasseTDCDep, #o_chasseNbr, #o_chasseTDCRep").on("input spin", async (e, ui) => {
            let nombre = ui ? ui.value : $j(e.currentTarget).spinner("value");
            $j(e.currentTarget).spinner("value", nombre);
            await this.#preparerChasse();
        });
        /** @sequence Activer ou désactiver le calcul automatique du nombre de chasses */
        $j("#o_chasseNbrAuto").click(async (e) => {
            if (!$j(e.currentTarget).is(':checked'))
                $j("#o_chasseNbr").spinner("enable");
            else {
                $j("#o_chasseNbr").spinner("disable");
                await this.#preparerChasse();
            }
        });
        /** @sequence Activer ou désactiver le calcul automatique du terrain de chasse */
        $j("#o_chasseTDCRepAuto").click(async (e) => {
            if (!$j(e.currentTarget).is(':checked'))
                $j("#o_chasseTDCRep").spinner("enable");
            else {
                $j("#o_chasseTDCRep").spinner("disable");
                await this.#preparerChasse();
            }
        });
        /** @sequence Saisir la différence de terrain et recalculer le plan de chasse */
        $j("#o_chasseDiff").change(async (e) => {
            let value = parseFloat(e.currentTarget.value);
            switch (true) {
                case value <= 4:
                    $j(e.currentTarget).css("color", "black");
                    break;
                case value > 4 && value <= 6:
                    $j(e.currentTarget).css("color", "red");
                    break;
                case value > 6 && value <= 7.5:
                    $j(e.currentTarget).css("color", "orange");
                    break;
                default:
                    $j(e.currentTarget).css("color", "green");
                    break;
            }
            await this.#preparerChasse();
        });
        /** @sequence Saisir le nombre de jets de sonde et recalculer la chasse */
        $j("#o_chasseJSN").on("input spin", async (e, ui) => {
            let nombre = ui ? ui.value : $j(e.currentTarget).spinner("value");
            $j(e.currentTarget).spinner("value", nombre);
            this._armee.setJSN(nombre);
            await this.#preparerChasse();
        });

        // Récupération du jeton anti-CSRF sur AcquerirTerrain.php puis envoi des chasses
        /** @sequence Lancer les chasses calculées */
        $j("#o_chasseEnvoyer").click(() => {
            if (this._armee.getSommeUnite()) {
                let terrainChasse = $j("#o_chasseTDCRep").spinner("value"), nbChasse = $j("#o_chasseNbr").spinner("value"), intervalle = $j("#o_chasseInt").val() * 1000;
                $j.ajax({ url: "https://" + Utils.serveur + ".fourmizzz.fr/AcquerirTerrain.php" }).then((data) => {
                    let parsed = $j("<div/>").append(data);
                    this._armee.envoyerChasse(terrainChasse, nbChasse, 0, intervalle, parsed.find("#t:last").attr("name") + "=" + parsed.find("#t:last").attr("value"));
                });
            } else
                $j.toast({ ...TOAST_ERROR, text: "Vous n'avez pas d'armée à envoyer." });
            return false;
        });
        return this;
    }

    /**
     * Calcule la répartition des chasses selon les paramètres saisis et met à jour l'affichage.
     *
     * @private
     * @async
     * @returns {Promise<void>}
     */
    async #preparerChasse() {
        let tdcDep = $j("#o_chasseTDCDep").spinner("value"),
            diffChasse = $j("#o_chasseDiff").val(),
            nbChasse = $j("#o_chasseNbr").spinner("value"),
            fixNB = nbChasse && !$j("#o_chasseNbrAuto").is(':checked') ? nbChasse : 0,
            terrainChasse = $j("#o_chasseTDCRep").spinner("value"),
            fixHF = terrainChasse && !$j("#o_chasseTDCRepAuto").is(':checked') ? terrainChasse : 0;

        // Simulation et rafraîchissement des tableaux uniquement si un terrain de départ est renseigné
        if (tdcDep) {
            let simu = await this._armee.simulerChasse(tdcDep, nbChasse, terrainChasse, diffChasse, fixNB, fixHF, this._nbChasse);
            this.#majSimulation(simu.repartition);
            await this.#majRecapitulatif(simu.nbChasse, simu.terrainChasse, simu.ratio, simu.ratioRef, simu.iTabPerte);
        }
    }

    /**
     * Met à jour le tableau affichant la répartition des unités par chasse simulée.
     *
     * @private
     * @param {Array<Array<number>>} repartition - Quantités d'unités affectées à chaque chasse.
     */
    #majSimulation(repartition) {
        let simulation = `<tr class='gras'><td>Chasse</td>
            ${this._armee.unite[1] ? "<td>JSN</td>" : ""}
            ${this._armee.unite[2] ? "<td>SN</td>" : ""}
            ${this._armee.unite[3] ? "<td>NE</td>" : ""}
            ${this._armee.unite[4] ? "<td>JS</td>" : ""}
            ${this._armee.unite[5] ? "<td>S</td>" : ""}
            ${this._armee.unite[6] ? "<td>C</td>" : ""}
            ${this._armee.unite[7] ? "<td>CE</td>" : ""}
            ${this._armee.unite[8] ? "<td>A</td>" : ""}
            ${this._armee.unite[9] ? "<td>AE</td>" : ""}
            ${this._armee.unite[10] ? "<td>SE</td>" : ""}
            ${this._armee.unite[11] ? "<td>Tk</td>" : ""}
            ${this._armee.unite[12] ? "<td>TkE</td>" : ""}
            ${this._armee.unite[13] ? "<td>Tu</td>" : ""}
            ${this._armee.unite[14] ? "<td>TuE</td>" : ""}
            </tr>`;
        for (let i = 0, l = repartition.length; i < l; i++) {
            simulation += `<tr><td>${(i + 1)}</td>`;
            for (let j = 0; ++j < 15; simulation += (this._armee.unite[j] ? "<td class='small' nowrap>" + (repartition[i][j] ? numeral(repartition[i][j]).format() : "") + "</td>" : ""));
            simulation += `</tr>`;
        }
        $j("#o_simulationChasse").html(simulation);
        $j("#o_simulationChasse tr:even").addClass("ligne_paire");
    }

    /**
     * Met à jour le tableau récapitulatif de la simulation (durée, retour, rentabilité et pertes).
     *
     * @private
     * @async
     * @param {number} nbChasse - Nombre de chasses planifiées.
     * @param {number} terrainChasse - Surface conquise par chasse.
     * @param {number} ratio - Ratio attaque/difficulté effectif.
     * @param {number} ratioRef - Ratio de référence sélectionné.
     * @param {{AVG: number, MAX: number}} iTabPerte - Pertes moyennes et maximales estimées en JSN.
     * @returns {Promise<void>}
     */
    async #majRecapitulatif(nbChasse, terrainChasse, ratio, ratioRef, iTabPerte) {
        let recherches = await monProfilJoueur.lire('Niveaux Recherches');
        $j("#o_chasseTotal").html(nbChasse + " x " + numeral(terrainChasse).format() + " = <span class='green'>" + numeral(nbChasse * terrainChasse).format() + "</span> cm²");
        let temps = Math.round((Utils.terrain + terrainChasse) * Math.pow(0.9, recherches[5]));
        $j("#o_chasseTemps").text(Utils.intToTime(temps));
        $j("#o_chasseRetour").text(Utils.roundMinute(temps).format("D MMM YYYY à HH[h]mm"));
        $j("#o_chasseRentabilite").text(numeral(Math.round(nbChasse * terrainChasse / temps * 86400)).format() + " cm² / jour");
        $j("#o_chasseRefDiff").text(ratio.toFixed(1) + " ~ " + ratioRef);
        $j("#o_chassePerte").text(numeral(Math.round(iTabPerte["AVG"])).format() + " JSN (max : " + numeral(Math.round(iTabPerte["MAX"])).format() + ")");
    }

    /**
     * Ajoute les boutons d'affectation "max", les dates de retour et le suivi des chasses
     * ainsi que la préférence d'affectation automatique des ouvrières lorsque Compte+ est inactif.
     */
    plus() {
        if (Utils.comptePlus) return;

        // Ajout des raccourcis pour affecter le maximum d'ouvrières
        $j("#RecolteNourriture").after("<a title='Affecter un maximum d’ouvrière à la nourriture' class='button_max' onclick='javascript:maxNourriture();' href='#max'><img class='o_vAlign' width='23' height='23' src='images/bouton/fleche_haut.gif'/></a>");
        $j("#RecolteMateriaux").after("<a title='Affecter un maximum d’ouvrière aux matériaux' class='button_max' onclick='javascript:maxMateriaux();' href='#max'><img class='o_vAlign' width='23' height='23' src='images/bouton/fleche_haut.gif'/></a>");

        // Extraction et affichage de la date de retour des chasses en cours
        let listeChasse = [];
        $j("span[id^=chasse_]").each((i, elt) => {
            listeChasse.push({ quantite: numeral($j(elt).parent().text().split("conquérir")[1].split("cm²")[0]).value(), exp: moment().add($j(elt).parent().next().text().split("reste(")[1].split(",")[0], 's') });
            $j(elt).parent().next().after("<span class='small'> Retour le " + Utils.roundMinute($j(elt).parent().next().text().split(",")[0].split("(")[1]).format("D MMM YYYY à HH[h]mm") + "</span>");
        });

        // Sauvegarde des chasses en cours dans la boîte Compte+
        this.#saveChasse(listeChasse);

        // Injection du sélecteur de préférence d'affectation automatique des ouvrières
        let affection = parseInt(monProfilUtilisateur.parametre["affectationRessource"].valeur);
        $j("#ChangeRessource").parent().parent().before(`<tr>
            <td><span class="text"><img src="images/icone/favicon.gif" height="16"> Affectation des ouvrières lors de la consultation de la page : </span></td>
            <td style="white-space:nowrap;"><label><input type="radio" name="choixOuvriere" value="nourriture" ${affection == 2 ? 'checked="checked"' : ''}><img alt="nourritures" src="images/icone/icone_pomme.png" height="18" title="Nourriture"></label>
            <label><input type="radio" name="choixOuvriere" value="materiaux" ${affection == 1 ? 'checked="checked"' : ''}> <img alt="materiaux" src="images/icone/icone_bois.png" height="17" title="Materiaux"></label>
            <label><input type="radio" name="choixOuvriere" value="rien" ${affection == 0 ? 'checked="checked"' : ''}> <img alt="rien" src="http:images/croix.gif" height="23" title="Pas d'affectation automatique"></label>
        </td></tr>`);

        /** @sequence Choisir l'affectation automatique des ouvrières et la sauvegarder */
        $j("input[name=choixOuvriere]").change(() => {
            switch ($j("input[name=choixOuvriere]:checked").val()) {
                case "nourriture":
                    monProfilUtilisateur.parametre["affectationRessource"].valeur = 2;
                    break;
                case "materiaux":
                    monProfilUtilisateur.parametre["affectationRessource"].valeur = 1;
                    break;
                default:
                    monProfilUtilisateur.parametre["affectationRessource"].valeur = 0;
                    break;
            }
            monProfilUtilisateur.parametre["affectationRessource"].sauvegarde();
            return false;
        });

        // Affectation automatique des ouvrières inactives selon la préférence enregistrée
        if (affection) {
            let recolteMateriaux = numeral($j("#RecolteMateriaux").val()).value(), recolteNourriture = numeral($j("#RecolteNourriture").val()).value();
            // Soumission uniquement si du terrain reste à couvrir et des ouvrières sont disponibles
            if ((recolteMateriaux + recolteNourriture < Utils.terrain) && (recolteMateriaux + recolteNourriture < Utils.ouvrieres)) {
                switch (affection) {
                    case 1:
                        $j("#RecolteMateriaux").val(Math.min(Utils.ouvrieres - recolteNourriture, Utils.terrain - recolteNourriture));
                        break;
                    case 2:
                        $j("#RecolteNourriture").val(Math.min(Utils.ouvrieres - recolteMateriaux, Utils.terrain - recolteMateriaux));
                        break;
                    default:
                        break;
                }
                $j("#ChangeRessource").click();
            }
        }
    }

    /**
     * Enregistre la liste des chasses en cours dans la boîte Compte+ et rafraîchit son affichage.
     *
     * @private
     * @param {Array<{quantite: number, exp: moment.Moment}>} listeChasse - Chasses en cours extraites de la page.
     * @returns {Ressource} Instance courante pour le chaînage.
     */
    #saveChasse(listeChasse) {
        boiteComptePlus.chasse = listeChasse;
        boiteComptePlus.startChasse = moment();
        boiteComptePlus.sauvegarder().majChasse();
        return this;
    }
});
