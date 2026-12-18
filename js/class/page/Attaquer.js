/*
 * Attaquer.js
 * Page d'extension pour les vues d'attaque et d'annulation (/ennemie.php?Attaquer, /ennemie.php?annuler).
 **********************************************************************/

/**
 * Classe de page pour `/ennemie.php?Attaquer` et `/ennemie.php?annuler`.
 * Ajoute l'infobulle de statistiques d'armée, la synchronisation, la sonde,
 * le simulateur/lanceur de flood et le suivi des attaques pour Compte+.
 *
 * @class Attaquer
 * @extends Page
 */
Utils.register(class Attaquer extends Page {
    /**
     * Motifs d'URL Fourmizzz ciblés par la page.
     *
     * @static
     * @type {Array<{href: string}>}
     */
    static URIs = [{ href: "/ennemie.php?Attaquer" }, { href: "/ennemie.php?annuler" }];

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.chargerDonnees,
        this.prototype.ajouterOption,
        this.prototype.formulaireFlood,
        this.prototype.plus
    ];

    /**
     * Nombre d'attaques supplémentaires encore lançables selon la vitesse d'attaque.
     *
     * @protected
     * @type {number}
    */
    _nbAttaque = 0;
    /**
     * Joueur ciblé par l'attaque, initialisé depuis le champ caché du formulaire.
     *
     * @protected
     * @type {Joueur}
     */
    _cible = null;
    /**
     * Armée sélectionnée dans le formulaire d'attaque.
     *
     * @protected
     * @type {Armee|null}
     */
    _armee = null;

    /**
     * Initialise le nombre d'attaques restantes, la cible et le conteneur d'armée.
     */
    constructor() {
        super();
        this._cible = new Joueur(null, { donneesInitiales: { Pseudo: $j("input[name=pseudoCible]").val() } });
    }

    /**
     * Charge l'armée du formulaire, calcule le nombre d'attaques restantes et récupère les coordonnées de la cible.
     *
     * @async
     * @returns {Promise<void>}
     */
    async chargerDonnees() {
        if ($j("#tabChoixArmee").length) {
            // Extraction initiale de l'armée et affichage de ses statistiques
            this._armee = new Armee({ unite: this.#extraitArmee() });
            this.#majStatistique(this._armee);
            /** @sequence Saisir les unités de l'armée et rafraîchir les statistiques */
            $j("input[id^=unite]").on("input", (e) => { this.#majStatistique(); });

            // Calcul des emplacements d'attaque encore disponibles (VA + 1 moins les attaques en cours)
            const niveauRecherche = await monProfilJoueur.lire('Niveaux Recherches');
            this._nbAttaque = niveauRecherche[6] + 2 - $j("#centre").text().split(/- Vous allez attaquer|- Des renforts arrivent/g).length;

            // Chargement du profil de la cible pour disposer de ses coordonnées et de son terrain
            await this._cible.chargerDonneesMembre();
        }
    }

    /**
     * Extrait les quantités d'unités saisies dans le formulaire d'attaque.
     *
     * @private
     * @returns {Object<string, number>} Dictionnaire associant chaque nom d'unité à sa quantité.
     */
    #extraitArmee() {
        let unites = {};
        $j("input[id^='unite']").each((i, elt) => { unites[$j(elt).parent().parent().find("td:first").text()] = numeral($j(elt).val()).value(); });
        return unites;
    }

    /**
     * Affiche ou met à jour l'infobulle des statistiques (vie, attaque, défense, total) de l'armée sélectionnée.
     *
     * @private
     * @async
     * @param {Armee|null} [armee=null] - Armée à afficher, ou `null` pour relire le formulaire.
     * @returns {Promise<void>}
     */
    async #majStatistique(armee = null) {
        let recherche = await monProfilJoueur.lire('Niveaux Recherches');
        let tmp = armee ? armee : new Armee({ unite: this.#extraitArmee() }), html = `<table id="o_tableStatArmee" cellspacing=0>
            <tr class="gras centre"><td></td><td>HB</td><td>AB</td></tr>
            <tr><td>${IMG_VIE}</td><td>${numeral(tmp.getBaseVie()).format()}</td><td>${numeral(tmp.getTotalVie(recherche[1])).format()}</td></tr>
            <tr><td>${IMG_ATT}</td><td>${numeral(tmp.getBaseAtt()).format()}</td><td>${numeral(tmp.getTotalAtt(recherche[2])).format()}</td></tr>
            <tr><td>${IMG_DEF}</td><td>${numeral(tmp.getBaseDef()).format()}</td><td>${numeral(tmp.getTotalDef(recherche[2])).format()}</td></tr>
            <tr><td><img alt="Nombre" src="images/icone/fourmi.png" height="18"/></td><td colspan="2" class="centre">${numeral(tmp.getSommeUnite()).format()}</td></tr>
            </table>`;
        $j("#formulaireChoixArmee fieldset:eq(1)").tooltip({
            position: { my: "left+10", at: "right center" },
            content: html,
            items: "fieldset",
            hide: { effect: "fade", duration: 10 },
            tooltipClass: "ui-tooltip-right ui-tooltip-brown ui-tooltip-lightBrown"
        }).tooltip("open");
        // Maintient l'infobulle ouverte lorsque le curseur ou le focus quitte le fieldset
        /** @sequence Empêcher la fermeture de l'infobulle de statistiques de l'armée */
        $j("#formulaireChoixArmee fieldset:eq(1)").on("mouseout focusout", (e) => { e.stopImmediatePropagation(); });
    }

    /**
     * Ajoute les boutons « Synchroniser » et « Sonder » ainsi que l'heure de retour estimée.
     *
     * @async
     * @returns {Promise<void>}
     */
    async ajouterOption() {
        // Déplacement du bouton standard à droite et injection des actions de synchro/sonde et du retour
        $j("input[name='ChoixArmee']").unwrap().wrap("<div id='o_btnLancer' class='right'></div>");
        $j("#o_btnLancer").before(`<div id="o_btnSynchro"><button id='o_synchro' class="o_button f_info">Synchroniser</button><button id='o_sonder' class="o_button f_error">Sonder</button></div>`).after(`<p class="centre reduce ligne_paire">Votre armée rentrera le <span id="o_retourArmee" class="gras">${moment().add(await monProfilJoueur.getTempsParcours2(this._cible), 's').format("D MMM à HH[h]mm[m]ss[s]")}</span> (RC : <span id="o_retourArmeeRC" class="gras">${Utils.roundMinute(await monProfilJoueur.getTempsParcours2(this._cible)).format("D MMM à HH[h]mm")}</span>).</p>`);
        /** @sequence Lancer l'attaque synchronisée avec le retour de l'armée */
        $j("#o_synchro").click((e) => {
            e.preventDefault();
            this.#lancerSynchro(this._cible.attenteSynchro());
            return false;
        });
        /** @sequence Préparer et lancer une attaque de sonde */
        $j("#o_sonder").click((e) => {
            let premiereUnite = true;
            e.preventDefault();
            // Préparation du formulaire pour une sonde depuis la loge avec la première unité disponible
            $j("#lieu").val(3);
            for (let i = 1; i < 15; i++)
                if ($j("#unite" + i).length) {
                    $j("#unite" + i).val(premiereUnite ? monProfilUtilisateur.parametre["uniteSonde"].valeur : 0);
                    premiereUnite = false;
                }
            // Une sonde est systématiquement synchronisée
            this.#lancerSynchro(this._cible.attenteSynchro());
            return false;
        });
        Utils.incrementTime(await monProfilJoueur.getTempsParcours2(this._cible), "o_retourArmee", "o_retourArmeeRC");
    }

    /**
     * Affiche un compte à rebours puis déclenche la soumission du formulaire d'attaque.
     *
     * @private
     * @param {number} attente - Délai d'attente en secondes avant l'envoi.
     * @returns {void}
     */
    #lancerSynchro(attente) {
        $j("#formulaireChoixArmee fieldset:eq(1)").append(`<p class="centre">Synchronisation en cours, veuillez attendre : <span id='o_decSyncA'></span>.</p>`);
        Utils.decreaseTime(attente, "o_decSyncA");
        setTimeout(() => { $j("input[name='ChoixArmee']").click(); }, attente * 1000);
    }

    /**
     * Construit et branche le formulaire de simulation et de lancement de flood.
     *
     * @async
     * @returns {Promise<void>}
     */
    async formulaireFlood() {
        let methode = monProfilUtilisateur.parametre["methodeFlood"].valeur;
        $j(".simulateur:eq(0)").append(`<fieldset id='o_prepaFlood' class='centre'><legend><span class='titre'>Lanceur de Flood</span></legend>
            <table id='o_simulationFlood' class='o_maxWidth' cellspacing=0>
			<tr class='gras'><td>Etape</td><td>Troupes</td><td>Supp.*</td><td>Mon Terrain</td><td>${await this._cible.lire('Pseudo')} (${Utils.intToTime(await monProfilJoueur.getTempsParcours2(this._cible))})</td></tr>
			<tr><td><select id='o_methodeFlood'><option value='0' ${methode == 0 ? "selected" : ""}>${METHODE_FLOOD[0]}</option><option value='1' ${methode == 1 ? "selected" : ""}>${METHODE_FLOOD[1]}</option><option value='2' ${methode == 2 ? "selected" : ""}>${METHODE_FLOOD[2]}</option><option value='3' ${methode == 3 ? "selected" : ""}>${METHODE_FLOOD[3]}</option></select></td><td colspan="2"></td><td><input value='${Utils.terrain}' size='12' id='o_floodTDCA'/></td><td><input value='${await this._cible.lire('Terrain de Chasse')}' size='12' id='o_floodTDCB'/></td></tr>
			<tr><td>Antisonde (<span id="o_pourcentAttaque0">0</span>%)</td><td><input value='0' size='12' id='o_floodAntiSonde'/></td><td></td><td>${numeral(Utils.terrain).format()}</td><td>${numeral(await this._cible.lire('Terrain de Chasse')).format()}</td></tr>
            <tr class="gras reduce"><td colspan="3"></td><td><span id="o_supprimeAttaque" class="souligne cursor" ${methode == 1 ? "style=display:none;" : ""}>Supprimer une attaque</span></td><td><span id="o_ajouteAttaque" class="souligne cursor" ${methode == 1 ? "style=display:none;" : ""}>Ajouter une attaque</span></td></tr>
            </table>
            <button id='o_lanceFlood' class='o_marginT15 o_button f_success'>Flooder</button>
            <p class="reduce left">* : place les unités restantes sur l'attaque selectionnée.</p>
            </fieldset>`);
        $j("#o_floodTDCA, #o_floodTDCB, #o_floodAntiSonde, input[id^='o_attaque']").spinner({ min: 0, numberFormat: "i" });
        $j("#o_simulationFlood tr:even").addClass("ligne_paire");
        // Pré-remplit jusqu'à 3 lignes d'attaques dans la limite de la vitesse d'attaque
        for (let i = 1; i < Math.min(4, this._nbAttaque); i++) await this.#ajouterAttaque();
        // Lancement d'une simulation initiale si la méthode par défaut n'est pas manuelle
        if (methode)
            await this.#preparerFlood($j("#o_floodTDCA").spinner("value"), $j("#o_floodTDCB").spinner("value"));
        /** @sequence Changer la méthode de flood et replanifier les attaques */
        $j("#o_methodeFlood").change(async (e) => {
            await this.#preparerFlood($j("#o_floodTDCA").spinner("value"), $j("#o_floodTDCB").spinner("value"));
            // En mode optimisé (1), le nombre d'attaques est déterminé automatiquement
            if (e.currentTarget.value == "1")
                $j("#o_ajouteAttaque, #o_supprimeAttaque").hide();
            else
                $j("#o_ajouteAttaque, #o_supprimeAttaque").show();
        });
        /** @sequence Saisir son terrain de chasse et replanifier le flood */
        $j("#o_floodTDCA").on("input spin", async (e, ui) => {
            let nombre = ui ? ui.value : $j(e.currentTarget).spinner("value");
            $j(e.currentTarget).spinner("value", nombre);
            await this.#preparerFlood(ui ? ui.value : $j(e.currentTarget).spinner("value"), $j("#o_floodTDCB").spinner("value"));
        });
        /** @sequence Saisir le terrain de chasse de la cible et replanifier le flood */
        $j("#o_floodTDCB").on("input spin", async (e, ui) => {
            let nombre = ui ? ui.value : $j(e.currentTarget).spinner("value");
            $j(e.currentTarget).spinner("value", nombre);
            await this.#preparerFlood($j("#o_floodTDCA").spinner("value"), ui ? ui.value : $j(e.currentTarget).spinner("value"));
        });
        /** @sequence Saisir la valeur antisonde et replanifier le flood */
        $j("#o_floodAntiSonde").on("input spin", async (e, ui) => {
            let nombre = ui ? ui.value : $j(e.currentTarget).spinner("value");
            $j(e.currentTarget).spinner("value", nombre);
            await this.#preparerFlood($j("#o_floodTDCA").spinner("value"), $j("#o_floodTDCB").spinner("value"));
        });
        /** @sequence Lancer le flood vers la cible */
        $j("#o_lanceFlood").click(async (e) => { this._armee.envoyerFlood(await this._cible.lire('Id'), 0, $j("#t:last").attr("name") + "=" + $j("#t:last").attr("value")); });
        /** @sequence Ajouter une attaque au flood */
        $j("#o_ajouteAttaque").click(async (e) => { await this.#ajouterAttaque(); });
        /** @sequence Supprimer une attaque du flood */
        $j("#o_supprimeAttaque").click((e) => { this.#supprimerAttaque(); });
    }

    /**
     * Lance une simulation de flood et met à jour le tableau si la cible est à portée.
     *
     * @private
     * @async
     * @param {number} tdcAtt - Terrain de chasse de l'attaquant.
     * @param {number} tdcCible - Terrain de chasse de la cible.
     * @param {boolean} [estRecup=false] - Force la reprise des quantités saisies manuellement.
     * @returns {Promise<void>}
     */
    async #preparerFlood(tdcAtt, tdcCible, estRecup = false) {
        // Vérification de la fourchette d'attaquabilité (50 % à 300 % du TDC)
        if (tdcCible >= (tdcAtt * 0.5) && tdcCible <= (tdcAtt * 3)) {
            let methode = $j("#o_methodeFlood").val();
            // Collecte de l'antisonde (toujours incluse) et des attaques manuelles si nécessaire
            let attaques = new Array();
            attaques.push($j("#o_floodAntiSonde").spinner("value"));
            if (estRecup || methode == "0") {
                for (let i = 1; i < this._nbAttaque; i++)
                    if ($j("#o_attaque" + i).length)
                        attaques.push($j("#o_attaque" + i).spinner("value"));
            }
            // Les modes uniforme (2) et dégressif (3) respectent le nombre de lignes actuellement affichées
            let indSupp = $j("input[name='o_suppAttaque']:checked").length ? $j("input[name='o_suppAttaque']:checked").attr("id").replace("o_suppAttaque", "") : -1;
            let simulation = this._armee.simulerFlood(tdcAtt, tdcCible, methode, attaques, $j("#o_attaque1").spinner("value"), (methode == "2" || methode == "3") ? Math.min($j("input[id^='o_attaque']").length, this._nbAttaque) : this._nbAttaque, indSupp);
            // Application de l'antisonde sur les terrains simulés
            let priseMax = Math.floor(tdcCible * 0.2), pourcent = 0;
            if (simulation[0]) {
                priseMax = simulation[0] > priseMax ? priseMax : simulation[0];
                pourcent = Math.round(priseMax * 100 / tdcCible);
                tdcAtt += priseMax;
                tdcCible -= priseMax;
                $j("#o_pourcentAttaque" + 0).text(pourcent);
                $j("#o_simulationFlood tr:eq(2) td:eq(3)").text(numeral(tdcAtt).format());
                $j("#o_simulationFlood tr:eq(2) td:eq(4)").text(numeral(tdcCible).format());
            }
            // Mise à jour de chaque ligne d'attaque avec recalcul progressif des terrains
            for (let i = 1; i < simulation.length; i++) {
                if (!$j("#o_attaque" + i).length) await this.#ajouterAttaque();
                $j("#o_attaque" + i).spinner("value", simulation[i]);
                if (tdcCible >= (tdcAtt * 0.5)) {
                    priseMax = Math.floor(tdcCible * 0.2);
                    priseMax = simulation[i] > priseMax ? priseMax : simulation[i];
                    pourcent = Math.round(priseMax * 100 / tdcCible);
                    tdcAtt += priseMax;
                    tdcCible -= priseMax;
                }
                $j("#o_pourcentAttaque" + i).text(pourcent);
                $j("#o_simulationFlood tr:eq(" + (i + 2) + ") td:eq(3)").text(numeral(tdcAtt).format());
                $j("#o_simulationFlood tr:eq(" + (i + 2) + ") td:eq(4)").text(numeral(tdcCible).format());
            }
            // Suppression des lignes excédentaires si la simulation produit moins d'attaques
            for (let i = simulation.length; i < $j("#o_simulationFlood tr").length - 3; i++)
                this.#supprimerAttaque();
        }
    }

    /**
     * Ajoute une ligne d'attaque au formulaire de flood si la vitesse d'attaque le permet.
     *
     * @private
     * @async
     * @returns {Promise<void>}
     */
    async #ajouterAttaque() {
        let nbAttaque = $j("input[id^='o_attaque']").length + 1;
        if (nbAttaque >= this._nbAttaque)
            $j.toast({ ...TOAST_WARNING, text: "Votre vitesse d'attaque ne vous permet d'envoyer plus d'attaques" });
        else {
            $j("#o_simulationFlood tr:last").before(`<tr class='ligne_paire'><td>Attaque ${nbAttaque} (<span id="o_pourcentAttaque${nbAttaque}">0</span>%)</td><td><input value='0' size='12' id='o_attaque${nbAttaque}'/></td><td><input type="checkbox" id="o_suppAttaque${nbAttaque}" name="o_suppAttaque"/></td><td>${numeral(Utils.terrain).format()}</td><td>${numeral(await this._cible.lire('Terrain de Chasse')).format()}</td></tr>`);
            $j("#o_attaque" + nbAttaque).spinner({ min: 0, numberFormat: "i" });
            $j("#o_simulationFlood tr").removeClass("ligne_paire");
            $j("#o_simulationFlood tr:even").addClass("ligne_paire");
            /** @sequence Saisir les unités d'une attaque et replanifier le flood */
            $j("#o_attaque" + nbAttaque).on("input spin", async (e, ui) => {
                await this.#preparerFlood($j("#o_floodTDCA").spinner("value"), $j("#o_floodTDCB").spinner("value"), true);
            });
            /** @sequence Sélectionner l'attaque recevant les unités restantes */
            $j("input[name='o_suppAttaque']").on("change", async (e) => {
                // Une seule case « Supp.* » peut être cochée à la fois
                $j("input[name='o_suppAttaque']").not(e.currentTarget).prop("checked", false);
                await this.#preparerFlood($j("#o_floodTDCA").spinner("value"), $j("#o_floodTDCB").spinner("value"));
            });
            // Recalcul automatique en mode uniforme (2) ou dégressif (3)
            let methode = $j("#o_methodeFlood").val();
            if (methode == "2" || methode == "3") await this.#preparerFlood($j("#o_floodTDCA").spinner("value"), $j("#o_floodTDCB").spinner("value"));
        }
    }

    /**
     * Supprime la dernière ligne d'attaque du formulaire de flood.
     *
     * @private
     * @returns {void}
     */
    #supprimerAttaque() {
        let nbAttaque = $j("input[id^='o_attaque']").length + 1;
        if (nbAttaque == 1)
            $j.toast({ ...TOAST_WARNING, text: "Vous ne pouvez plus supprimer d'attaque" });
        else {
            $j("#o_attaque" + (nbAttaque - 1)).off();
            $j("#o_simulationFlood tr:eq(" + (nbAttaque + 1) + ")").remove();
            $j("#o_simulationFlood tr").removeClass("ligne_paire");
            $j("#o_simulationFlood tr:even").addClass("ligne_paire");
        }
    }

    /**
     * Ajoute la fonctionnalité de substitution Compte+ : affiche les retours des attaques et les sauvegarde.
     *
     * @returns {void}
     */
    plus() {
        if (Utils.comptePlus) return;
        // Collecte des attaques en cours et insertion des heures de retour arrondies à la minute RC
        let listeAttaque = new Array();
        $j("span[id^='attaque_']").each((i, elt) => {
            if ($j(elt).prev().find("a").length) { // attaque normale
                listeAttaque.push({ "cible": $j(elt).prev().text(), "exp": moment().add($j(elt).next().text().split(",")[0].split("(")[1], 's') });
                $j(elt).after(`<span class='small'> - Retour le ${Utils.roundMinute($j(elt).next().text().split(",")[0].split("(")[1]).format("D MMM YYYY à HH[h]mm")}</span>`);
            } else // renfort
                $j(elt).after(`<span class='small'> - Retour le ${Utils.roundMinute($j(elt).next().next().text().split(",")[0].split("(")[1]).format("D MMM YYYY à HH[h]mm")}</span>`);
        });
        this.#saveAttaque(listeAttaque);
    }

    /**
     * Persiste la liste des attaques en cours dans `localStorage` et actualise la boîte Compte+.
     *
     * @private
     * @param {Array<{cible: string, exp: moment.Moment}>} listeAttaque - Liste des attaques détectées sur la page.
     * @returns {void}
     */
    #saveAttaque(listeAttaque) {
        let dataEvo = JSON.parse(localStorage.getItem("outiiil_evolution")) || {};
        dataEvo.attaque = listeAttaque;
        dataEvo.startAttaque = moment();
        localStorage.setItem("outiiil_evolution", JSON.stringify(dataEvo));
        if (!Utils.comptePlus && $j("#boiteComptePlus").length) {
            boiteComptePlus.attaque = dataEvo.attaque;
            boiteComptePlus.startAttaque = dataEvo.startAttaque;
            boiteComptePlus.majAttaque();
        }
    }
})
