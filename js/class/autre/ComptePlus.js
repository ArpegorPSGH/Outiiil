/*
 * ComptePlus.js
 * Panneau latéral de suivi des évolutions (ponte, construction, recherche, attaque, convoi, chasse).
 * Hraesvelg
 **********************************************************************/

/**
 * Gère la boîte Compte Plus dans la colonne latérale (suivi des tâches en cours
 * et barre de recherche joueur/alliance pour les comptes sans Compte Plus).
 *
 * @class BoiteComptePlus
 */
Utils.register(class BoiteComptePlus {
    /**
     * Liste des pontes en cours ({unite, nombre, exp}).
     *
     * @private
     * @type {Array<Object>}
     */
    #ponte = [];

    /**
     * Date de début de la ponte courante (timestamp ou objet moment).
     *
     * @private
     * @type {number|Object}
     */
    #startPonte = 0;

    /**
     * Libellé de la construction en cours.
     *
     * @private
     * @type {string}
     */
    #construction = "";

    /**
     * Date de fin de la construction en cours.
     *
     * @private
     * @type {number|Object|string}
     */
    #expConstruction = 0;

    /**
     * Date de début de la construction en cours.
     *
     * @private
     * @type {number|Object}
     */
    #startConstruction = 0;

    /**
     * Libellé de la recherche en cours.
     *
     * @private
     * @type {string}
     */
    #recherche = "";

    /**
     * Date de fin de la recherche en cours.
     *
     * @private
     * @type {number|Object|string}
     */
    #expRecherche = 0;

    /**
     * Date de début de la recherche en cours.
     *
     * @private
     * @type {number|Object}
     */
    #startRecherche = 0;

    /**
     * Liste des attaques en cours ({cible, exp}).
     *
     * @private
     * @type {Array<Object>}
     */
    #attaque = [];

    /**
     * Date de début du suivi d'attaque.
     *
     * @private
     * @type {number|Object}
     */
    #startAttaque = 0;

    /**
     * Liste des convois en cours ({sens, cible, nou, mat, exp}).
     *
     * @private
     * @type {Array<Object>}
     */
    #convoi = [];

    /**
     * Date de début du suivi de convoi.
     *
     * @private
     * @type {number|Object}
     */
    #startConvoi = 0;

    /**
     * Liste des chasses en cours ({quantite, exp}).
     *
     * @private
     * @type {Array<Object>}
     */
    #chasse = [];

    /**
     * Date de début du suivi de chasse.
     *
     * @private
     * @type {number|Object}
     */
    #startChasse = 0;

    /**
     * Initialise la boîte Compte Plus en chargeant les évolutions persistées dans le `localStorage`.
     */
    constructor() {
        this.#getData();
    }

    // --- Accesseurs ---

    /**
     * Retourne la liste des pontes en cours.
     *
     * @returns {Array<Object>} Liste des pontes.
     */
    get ponte() {
        return this.#ponte;
    }

    /**
     * Définit la liste des pontes en cours.
     *
     * @param {Array<Object>} newPonte - Nouvelle liste de pontes.
     */
    set ponte(newPonte) {
        this.#ponte = newPonte;
    }

    /**
     * Retourne la date de début de la ponte courante.
     *
     * @returns {number|Object} Date de début de la ponte.
     */
    get startPonte() {
        return this.#startPonte;
    }

    /**
     * Définit la date de début de la ponte courante.
     *
     * @param {number|Object} newStart - Nouvelle date de début.
     */
    set startPonte(newStart) {
        this.#startPonte = newStart;
    }

    /**
     * Retourne le nom de la construction en cours.
     *
     * @returns {string} Nom de la construction.
     */
    get construction() {
        return this.#construction;
    }

    /**
     * Définit le nom de la construction en cours.
     *
     * @param {string} newConstruction - Nouveau nom de construction.
     */
    set construction(newConstruction) {
        this.#construction = newConstruction;
    }

    /**
     * Retourne la date de fin de la construction en cours.
     *
     * @returns {number|Object|string} Date d'expiration de la construction.
     */
    get expConstruction() {
        return this.#expConstruction;
    }

    /**
     * Définit la date de fin de la construction en cours.
     *
     * @param {number|Object|string} newExp - Nouvelle date d'expiration.
     */
    set expConstruction(newExp) {
        this.#expConstruction = newExp;
    }

    /**
     * Retourne la date de début de la construction en cours.
     *
     * @returns {number|Object} Date de début de la construction.
     */
    get startConstruction() {
        return this.#startConstruction;
    }

    /**
     * Définit la date de début de la construction en cours.
     *
     * @param {number|Object} newStart - Nouvelle date de début.
     */
    set startConstruction(newStart) {
        this.#startConstruction = newStart;
    }

    /**
     * Retourne le nom de la recherche en cours.
     *
     * @returns {string} Nom de la recherche.
     */
    get recherche() {
        return this.#recherche;
    }

    /**
     * Définit le nom de la recherche en cours.
     *
     * @param {string} newRecherche - Nouveau nom de recherche.
     */
    set recherche(newRecherche) {
        this.#recherche = newRecherche;
    }

    /**
     * Retourne la date de fin de la recherche en cours.
     *
     * @returns {number|Object|string} Date d'expiration de la recherche.
     */
    get expRecherche() {
        return this.#expRecherche;
    }

    /**
     * Définit la date de fin de la recherche en cours.
     *
     * @param {number|Object|string} newExp - Nouvelle date d'expiration.
     */
    set expRecherche(newExp) {
        this.#expRecherche = newExp;
    }

    /**
     * Retourne la date de début de la recherche en cours.
     *
     * @returns {number|Object} Date de début de la recherche.
     */
    get startRecherche() {
        return this.#startRecherche;
    }

    /**
     * Définit la date de début de la recherche en cours.
     *
     * @param {number|Object} newStart - Nouvelle date de début.
     */
    set startRecherche(newStart) {
        this.#startRecherche = newStart;
    }

    /**
     * Retourne la liste des convois en cours.
     *
     * @returns {Array<Object>} Liste des convois.
     */
    get convoi() {
        return this.#convoi;
    }

    /**
     * Définit la liste des convois en cours.
     *
     * @param {Array<Object>} newConvoi - Nouvelle liste de convois.
     */
    set convoi(newConvoi) {
        this.#convoi = newConvoi;
    }

    /**
     * Retourne la date de début du suivi de convoi.
     *
     * @returns {number|Object} Date de début du convoi.
     */
    get startConvoi() {
        return this.#startConvoi;
    }

    /**
     * Définit la date de début du suivi de convoi.
     *
     * @param {number|Object} newStart - Nouvelle date de début.
     */
    set startConvoi(newStart) {
        this.#startConvoi = newStart;
    }

    /**
     * Retourne la liste des attaques en cours.
     *
     * @returns {Array<Object>} Liste des attaques.
     */
    get attaque() {
        return this.#attaque;
    }

    /**
     * Définit la liste des attaques en cours.
     *
     * @param {Array<Object>} newAttaque - Nouvelle liste d'attaques.
     */
    set attaque(newAttaque) {
        this.#attaque = newAttaque;
    }

    /**
     * Retourne la date de début du suivi d'attaque.
     *
     * @returns {number|Object} Date de début de l'attaque.
     */
    get startAttaque() {
        return this.#startAttaque;
    }

    /**
     * Définit la date de début du suivi d'attaque.
     *
     * @param {number|Object} newStart - Nouvelle date de début.
     */
    set startAttaque(newStart) {
        this.#startAttaque = newStart;
    }

    /**
     * Retourne la liste des chasses en cours.
     *
     * @returns {Array<Object>} Liste des chasses.
     */
    get chasse() {
        return this.#chasse;
    }

    /**
     * Définit la liste des chasses en cours.
     *
     * @param {Array<Object>} newChasse - Nouvelle liste de chasses.
     */
    set chasse(newChasse) {
        this.#chasse = newChasse;
    }

    /**
     * Retourne la date de début du suivi de chasse.
     *
     * @returns {number|Object} Date de début de la chasse.
     */
    get startChasse() {
        return this.#startChasse;
    }

    /**
     * Définit la date de début du suivi de chasse.
     *
     * @param {number|Object} newStart - Nouvelle date de début.
     */
    set startChasse(newStart) {
        this.#startChasse = newStart;
    }

    // --- Persistance locale et vérification ---

    /**
     * Charge les données d'évolution sauvegardées depuis le `localStorage`.
     *
     * @private
     * @returns {BoiteComptePlus} Instance courante pour le chaînage.
     */
    #getData() {
        const data = JSON.parse(localStorage.getItem("outiiil_evolution")) || {};
        if (data.ponte) this.#ponte = data.ponte;
        if (data.startPonte) this.#startPonte = data.startPonte;
        if (data.construction) this.#construction = data.construction;
        if (data.expConstruction) this.#expConstruction = data.expConstruction;
        if (data.startConstruction) this.#startConstruction = data.startConstruction;
        if (data.recherche) this.#recherche = data.recherche;
        if (data.expRecherche) this.#expRecherche = data.expRecherche;
        if (data.startRecherche) this.#startRecherche = data.startRecherche;
        if (data.attaque) this.#attaque = data.attaque;
        if (data.startAttaque) this.#startAttaque = data.startAttaque;
        if (data.convoi) this.#convoi = data.convoi;
        if (data.startConvoi) this.#startConvoi = data.startConvoi;
        if (data.chasse) this.#chasse = data.chasse;
        if (data.startChasse) this.#startChasse = data.startChasse;
        return this;
    }

    /**
     * Sérialise uniquement les champs actifs pour la sauvegarde JSON dans le `localStorage`.
     *
     * @returns {Object} Dictionnaire des données d'évolution non vides.
     */
    toJSON() {
        const data = {};
        if (this.#ponte.length) data.ponte = this.#ponte;
        if (this.#startPonte) data.startPonte = this.#startPonte;
        if (this.#construction) data.construction = this.#construction;
        if (this.#expConstruction) data.expConstruction = this.#expConstruction;
        if (this.#startConstruction) data.startConstruction = this.#startConstruction;
        if (this.#recherche) data.recherche = this.#recherche;
        if (this.#expRecherche) data.expRecherche = this.#expRecherche;
        if (this.#startRecherche) data.startRecherche = this.#startRecherche;
        if (this.#attaque.length) data.attaque = this.#attaque;
        if (this.#startAttaque) data.startAttaque = this.#startAttaque;
        if (this.#convoi.length) data.convoi = this.#convoi;
        if (this.#startConvoi) data.startConvoi = this.#startConvoi;
        if (this.#chasse.length) data.chasse = this.#chasse;
        if (this.#startChasse) data.startChasse = this.#startChasse;
        return data;
    }

    /**
     * Persiste l'état courant des évolutions dans le `localStorage`.
     *
     * @returns {BoiteComptePlus} Instance courante pour le chaînage.
     */
    sauvegarder() {
        localStorage.setItem("outiiil_evolution", JSON.stringify(this));
        return this;
    }

    /**
     * Vérifie l'expiration des tâches en cours, met à jour les niveaux terminés et purge les entrées échues.
     *
     * @async
     * @private
     * @returns {Promise<BoiteComptePlus>} Instance courante après sauvegarde.
     */
    async #verifierDonnees() {
        // Traitement d'une construction arrivée à terme
        if (this.#construction && this.#tacheTerminee(this.#expConstruction)) {
            // Isolé : la construction doit être retirée de la boîte même si la mise à jour du profil échoue
            try {
                const index = CONSTRUCTION.findIndex((elt) => this.#construction.toLowerCase().includes(elt.toLowerCase()));
                const constructions = await monProfilJoueur.lire('Niveaux Constructions');
                constructions[index]++;
                await monProfilJoueur.ecrire("Niveaux Constructions", constructions);
                // Persistance immédiate pour éviter qu'un rechargement ne conserve un niveau périmé
                await monProfilJoueur.enregistrerLocalStorage();
            } catch (e) {
                console.error("[ComptePlus] Erreur lors de la mise à jour du niveau de la construction terminée :", e);
            }
            // Une évolution influant sur le TDP réduit la durée des pontes restantes
            if (this.#construction.includes("Couveuse") || this.#construction.includes("Solarium")) {
                this.#recalculeTempsPonte();
            }
            this.#startConstruction = 0;
            this.#expConstruction = 0;
            this.#construction = "";
        }

        // Traitement d'une recherche arrivée à terme
        if (this.#recherche && this.#tacheTerminee(this.#expRecherche)) {
            try {
                const index = RECHERCHE.findIndex((elt) => this.#recherche.toLowerCase().includes(elt.toLowerCase()));
                const recherches = await monProfilJoueur.lire('Niveaux Recherches');
                recherches[index]++;
                await monProfilJoueur.ecrire("Niveaux Recherches", recherches);
                // Persistance immédiate pour éviter qu'un rechargement ne conserve un niveau périmé
                await monProfilJoueur.enregistrerLocalStorage();
            } catch (e) {
                console.error("[ComptePlus] Erreur lors de la mise à jour du niveau de la recherche terminée :", e);
            }
            // Technique de ponte réduit la durée des pontes restantes
            if (this.#recherche.includes("Technique de ponte")) {
                this.#recalculeTempsPonte();
            }
            this.#expRecherche = 0;
            this.#startRecherche = 0;
            this.#recherche = "";
        }

        // Purge des pontes terminées
        for (let i = this.#ponte.length; i--;) {
            if (moment(this.#ponte[i].exp).diff(moment()) < 0) {
                this.#ponte.splice(i, 1);
            }
        }
        if (!this.#ponte.length) this.#startPonte = 0;

        // Purge des convois terminés
        for (let i = this.#convoi.length; i--;) {
            if (moment(this.#convoi[i].exp).diff(moment()) < 0) {
                this.#convoi.splice(i, 1);
            }
        }
        if (!this.#convoi.length) this.#startConvoi = 0;

        // Purge des attaques terminées
        for (let i = this.#attaque.length; i--;) {
            if (moment(this.#attaque[i].exp).diff(moment()) < 0) {
                this.#attaque.splice(i, 1);
            }
        }
        if (!this.#attaque.length) this.#startAttaque = 0;

        // Purge des chasses terminées
        for (let i = this.#chasse.length; i--;) {
            if (moment(this.#chasse[i].exp).diff(moment()) < 0) {
                this.#chasse.splice(i, 1);
            }
        }
        if (!this.#chasse.length) this.#startChasse = 0;

        return this.sauvegarder();
    }

    /**
     * Indique si une tâche (construction/recherche) est terminée.
     * Une date de fin absente ou illisible est considérée comme terminée : la tâche est
     * alors retirée de la boîte, plutôt que d'y rester avec un timer qui ne redescend pas.
     *
     * @private
     * @param {string|number|Date} exp - Date de fin de la tâche.
     * @returns {boolean} `true` si la tâche est terminée.
     */
    #tacheTerminee(exp) {
        if (!exp) return true;
        const fin = moment(exp);
        if (!fin.isValid()) return true;
        return fin.diff(moment()) < 0;
    }

    /**
     * Recalcule les dates de fin des pontes en cours après une évolution du TDP (-10%).
     *
     * @private
     */
    #recalculeTempsPonte() {
        this.#ponte.forEach((ponte) => {
            ponte.exp = moment().add(Math.round((moment(ponte.exp).diff(moment()) / 1000) * 0.9), 's');
        });
    }

    // --- Affichage et mises à jour de l'interface ---

    /**
     * Injecte ou adapte la boîte Compte Plus dans la colonne latérale et actualise les indicateurs.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficher() {
        const visible = localStorage.getItem("outiiil_boiteActive");
        if (!Utils.comptePlus) {
            // Remplacement de la boîte promotionnelle par la boîte de suivi Outiiil
            $j("#boiteComptePlus").replaceWith("<div id='boiteComptePlus' class='boite_compte_plus'><div class='titre_colonne_cliquable'><span class='titre_compte_plus'>Outiiil " + VERSION.substring(0, 2) + "<span class='reduce'>" + VERSION.substring(2) + "</span></span></div><div class='contenu_boite_compte_plus'><table " + (visible == null || visible == "C" ? "" : "style='display:none'") + ">"
                // Ligne Ponte
                + "<tr class='lien' title='Aller sur Reine'><td><a href='Reine.php'><div style='position:relative;height:27px;padding-left:5px;'><div class='mini_icone_ponte'/><div id='o_resteUnite' class='o_labelBoite'></div><div id='o_tempsUnite' class='o_labelTempsBoite'></div><div id='o_progressUnite'/></div></a></td></tr>"
                // Ligne Construction
                + "<tr class='lien' title='Aller sur Construction'><td><a href='construction.php'><div style='position:relative;height:27px;padding-left:5px;'><div class='mini_icone_construction'/><div id='o_resteConstruction' class='o_labelBoite'>Aucune construction</div><div id='o_tempsConstruction' class='o_labelTempsBoite'></div><div id='o_progressConstruction'/></div></a></td></tr>"
                // Ligne Recherche
                + "<tr class='lien' title='Aller sur Laboratoire'><td><a href='laboratoire.php'><div style='position:relative;height:27px;padding-left:5px;'><div class='mini_icone_recherche'/><div id='o_resteRecherche' class='o_labelBoite'>Aucune recherche</div><div id='o_tempsRecherche' class='o_labelTempsBoite'></div><div id='o_progressRecherche'/></div></a></td></tr>"
                // Ligne Chasse
                + "<tr class='lien' title='Aller sur Ressource'><td><a href='Ressources.php'><div style='position:relative;height:27px;padding-left:5px;'><div class='mini_icone_chasse'/><div id='o_resteChasse' class='o_labelBoite'></div><div id='o_tempsChasse' class='o_labelTempsBoite'></div><div id='o_progressChasse'/></div></a></td></tr>"
                // Ligne Attaque
                + "<tr class='lien' title='Aller sur Armée'><td><a href='Armee.php'><div style='position:relative;height:27px;padding-left:5px;'><div class='mini_icone_attaque'/><div id='o_resteAttaque' class='o_labelBoite'></div><div id='o_tempsAttaque' class='o_labelTempsBoite'></div><div id='o_progressAttaque'/></div></a></td></tr>"
                // Ligne Convoi
                + "<tr class='lien' title='Aller sur Convoi'><td><a href='commerce.php'><div style='position:relative;height:27px;padding-left:5px;'><div class='mini_icone_convoi'/><div id='o_resteConvoi' class='o_labelBoite'></div><div id='o_tempsConvoi' class='o_labelTempsBoite'></div><div id='o_progressConvoi'/></div></a></td></tr>"
                // Formulaire de recherche rapide
                + "</table><form method='post' action='classementAlliance.php' style='text-align:center;margin-top:5px;'><input type='text' name='requete' id='recherche' placeholder='Joueur ou Alliance'/></form></div></div>");

            // Vérification des échéances puis mise à jour de chaque ligne
            await this.#verifierDonnees();
            await this.majPonte();
            this.majConstruction().majRecherche().majAttaque().majConvoi().majChasse();

            // Infobulles détaillées au survol des lignes
            $j("#boiteComptePlus table tr").tooltip({
                tooltipClass: "warning-tooltip",
                content: function () { return $j(this).prop("title"); },
                position: { my: "left+10 center", at: "right center" },
                hide: { effect: "fade", duration: 10 }
            });

            // Autocomplétion sur le champ de recherche joueur/alliance
            $j("#recherche").autocomplete({
                source: (request, response) => {
                    Joueur.rechercher(request.term).then((data) => { response(Utils.extraitRecherche(data)); });
                },
                position: { my: "left top-5", at: "left bottom" },
                delay: 0,
                minLength: 3,
                select: (event, ui) => { window.location.replace(ui.item.url); }
            }).data("ui-autocomplete");
        } else if (visible != null && visible != "C") {
            // Si le radar est affiché à la place du Compte Plus, on masque la table C+
            $j("#boiteComptePlus .contenu_boite_compte_plus table:eq(0)").css('display', 'none');
        }

        // Alerte visuelle sur la jauge de terrain si une part du TDC reste non récoltée
        const tooltipConso = $j("<div/>").append($j("#tableau_boite_info").next().text().split("content:")[1].split("})")[0]);
        if (Utils.terrain * 48 != numeral(tooltipConso.find("td:eq(7)").text()).value() + numeral(tooltipConso.find("td:eq(8)").text()).value() && Utils.ouvrieres > Utils.terrain) {
            $j("#boite_info_tdc .jauge").addClass("highlight_error");
        }
    }

    /**
     * Met à jour l'affichage des pontes en cours et l'infobulle associée.
     *
     * @async
     * @returns {Promise<BoiteComptePlus>} Instance courante pour le chaînage.
     */
    async majPonte() {
        if (this.#ponte.length) {
            $j("#o_resteUnite").text(this.#ponte[0].unite).css({ "max-width": "110px", "text-overflow": "ellipsis", "overflow": "hidden", "white-space": "nowrap" });
            $j("#o_progressUnite").progressbar({ value: (moment().valueOf() - moment(this.#startPonte).valueOf()) * 100 / (moment(this.#ponte[0].exp).valueOf() - moment(this.#startPonte).valueOf()) });

            // Construction du récapitulatif des pontes pour l'infobulle
            let table = "<table>";
            let nombreU;
            let tempsU;
            for (let i = 0; i < this.#ponte.length; i++) {
                nombreU = this.#ponte[i]["nombre"];
                tempsU = nombreU > 1 ? TEMPS_UNITE[NOM_UNITES.indexOf(this.#ponte[i].unite)] : TEMPS_UNITE[NOM_UNITE.indexOf(this.#ponte[i].unite)];
                // Pour la ponte active, on recalcule le nombre d'unités restantes selon le temps restant et le TDP
                if (i == 0) {
                    nombreU = Math.ceil((moment(this.#ponte[i].exp).diff(moment()) / 1000) / (tempsU * Math.pow(0.9, await monProfilJoueur.getTDP())));
                }
                table += `<tr><td class='gras right'>${(nombreU < 1000 ? nombreU : numeral(nombreU).format("0[.]00a"))}</td><td>${this.#ponte[i].unite}</td><td>${moment(this.#ponte[i].exp).add(1, "minute").startOf("minute").format("D MMM YYYY à HH[h]mm")}</td></tr>`;
            }
            table += "</table>";
            $j("#boiteComptePlus table tr:eq(0)").attr("title", table);

            // Affichage du compte à rebours dynamique si inférieur à 1 h
            const tempsR = moment(this.#ponte[0].exp).diff(moment()) / 1000;
            $j("#o_tempsUnite").text(Utils.shortcutTime(tempsR));
            if (tempsR <= 3600) Utils.decreaseTime(tempsR, "o_tempsUnite");
            if (tempsR <= 600) $j("#o_progressUnite").addClass("highlight_success");
        } else {
            $j("#o_resteUnite").html("<span class='red_light'>Aucune ponte</span>");
            $j("#o_tempsUnite").text("");
            $j("#o_progressUnite").progressbar({ value: 0 });
        }
        return this;
    }

    /**
     * Met à jour l'affichage de la construction en cours.
     *
     * @returns {BoiteComptePlus} Instance courante pour le chaînage.
     */
    majConstruction() {
        if (this.#construction) {
            $j("#o_resteConstruction").text(this.#construction).css({ "max-width": "110px", "text-overflow": "ellipsis", "overflow": "hidden", "white-space": "nowrap" });
            $j("#o_progressConstruction").progressbar({ value: (moment().valueOf() - moment(this.#startConstruction).valueOf()) * 100 / (moment(this.#expConstruction).valueOf() - moment(this.#startConstruction).valueOf()) });
            const tempsR = moment(this.#expConstruction).diff(moment()) / 1000;
            $j("#o_resteConstruction").after(`<div id='o_tempsConstruction' class='o_labelTempsBoite'>${Utils.shortcutTime(tempsR)}</div>`);
            if (tempsR <= 3600) Utils.decreaseTime(tempsR, "o_tempsConstruction");
            if (tempsR <= 600) $j("#o_progressConstruction").addClass("highlight_success");
        }
        return this;
    }

    /**
     * Met à jour l'affichage de la recherche en cours.
     *
     * @returns {BoiteComptePlus} Instance courante pour le chaînage.
     */
    majRecherche() {
        if (this.#recherche) {
            $j("#o_resteRecherche").text(this.#recherche).css({ "max-width": "110px", "text-overflow": "ellipsis", "overflow": "hidden", "white-space": "nowrap" });
            $j("#o_progressRecherche").progressbar({ value: (moment().valueOf() - moment(this.#startRecherche).valueOf()) * 100 / (moment(this.#expRecherche).valueOf() - moment(this.#startRecherche).valueOf()) });
            const tempsR = moment(this.#expRecherche).diff(moment()) / 1000;
            $j("#o_resteRecherche").after(`<div id='o_tempsRecherche' class='o_labelTempsBoite'>${Utils.shortcutTime(tempsR)}</div>`);
            if (tempsR <= 3600) Utils.decreaseTime(tempsR, "o_tempsRecherche");
            if (tempsR <= 600) $j("#o_progressRecherche").addClass("highlight_success");
        }
        return this;
    }

    /**
     * Met à jour l'affichage des attaques en cours et l'infobulle associée.
     *
     * @returns {BoiteComptePlus} Instance courante pour le chaînage.
     */
    majAttaque() {
        if (this.#attaque.length) {
            $j("#o_resteAttaque").text(this.#attaque[0].cible).css({ "max-width": "110px", "text-overflow": "ellipsis", "overflow": "hidden", "white-space": "nowrap" });
            $j("#o_progressAttaque").progressbar({ value: (moment().valueOf() - moment(this.#startAttaque).valueOf()) * 100 / (moment(this.#attaque[0].exp).valueOf() - moment(this.#startAttaque).valueOf()) });

            // Construction du récapitulatif des attaques pour l'infobulle
            let table = "<table>";
            for (let i = 0, l = this.#attaque.length; i < l; i++) {
                table += `<tr><td class='gras'>${this.#attaque[i].cible}</td><td>&nbsp;</td><td>Retour le ${moment(this.#attaque[i].exp).add(1, "minute").startOf("minute").format("D MMM YYYY à HH[h]mm")}</td></tr>`;
            }
            table += "</table>";
            $j("#boiteComptePlus table tr:eq(4)").attr("title", table);

            const tempsR = moment(this.#attaque[0].exp).diff(moment()) / 1000;
            $j("#o_tempsAttaque").text(Utils.shortcutTime(tempsR));
            if (tempsR <= 3600) Utils.decreaseTime(tempsR, "o_tempsAttaque");
            if (tempsR <= 600) $j("#o_progressAttaque").addClass("highlight_success");
        } else {
            $j("#o_resteAttaque").text("Aucune attaque");
            $j("#o_tempsAttaque").text("");
            $j("#o_progressAttaque").progressbar({ value: 0 });
        }
        return this;
    }

    /**
     * Met à jour l'affichage des convois en cours et l'infobulle associée.
     *
     * @returns {BoiteComptePlus} Instance courante pour le chaînage.
     */
    majConvoi() {
        if (this.#convoi.length) {
            $j("#o_resteConvoi").text(this.#convoi[0].cible).css({ "max-width": "110px", "text-overflow": "ellipsis", "overflow": "hidden", "white-space": "nowrap" });
            $j("#o_progressConvoi").progressbar({ value: (moment().valueOf() - moment(this.#startConvoi).valueOf()) * 100 / (moment(this.#convoi[0].exp).valueOf() - moment(this.#startConvoi).valueOf()) });

            // Construction du récapitulatif des convois pour l'infobulle
            let table = "<table id='o_titleConvoi'>";
            for (let i = 0, l = this.#convoi.length; i < l; i++) {
                table += `<tr><td>${this.#convoi[i].sens ? "<img src='" + IMG_DOWN + "' alt='reception'/>" : "<img src='" + IMG_UP + "' alt='livraison'/>"}</td><td class='gras'>${this.#convoi[i].cible}</td><td>&nbsp;</td><td class="right">${numeral(this.#convoi[i].nou).format("0[.]00a")} <img alt="nourritures" src="images/icone/icone_pomme.png" height="17"></td><td class="right">${numeral(this.#convoi[i].mat).format("0[.]00a")} <img alt="materiaux" src="images/icone/icone_bois.png" height="17"/></td><td>Retour le ${moment(this.#convoi[i].exp).add(1, "minute").startOf("minute").format("D MMM YYYY à HH[h]mm")}</td></tr>`;
            }
            table += "</table>";
            $j("#boiteComptePlus table tr:eq(5)").attr("title", table);

            const tempsR = moment(this.#convoi[0].exp).diff(moment()) / 1000;
            $j("#o_tempsConvoi").text(Utils.shortcutTime(tempsR));
            if (tempsR <= 3600) Utils.decreaseTime(tempsR, "o_tempsConvoi");
            if (tempsR <= 600) $j("#o_progressConvoi").addClass("highlight_success");
        } else {
            $j("#o_resteConvoi").text("Aucune convoi");
            $j("#o_tempsConvoi").text("");
            $j("#o_progressConvoi").progressbar({ value: 0 });
        }
        return this;
    }

    /**
     * Met à jour l'affichage des chasses en cours et l'infobulle associée.
     *
     * @returns {BoiteComptePlus} Instance courante pour le chaînage.
     */
    majChasse() {
        if (this.#chasse.length) {
            // Construction du récapitulatif et cumul de la surface chassée
            let table = "<table>";
            let total = 0;
            for (let i = 0, l = this.#chasse.length; i < l; i++) {
                total += this.#chasse[i].quantite;
                table += `<tr><td><span class="gras">${numeral(this.#chasse[i].quantite).format()}</span> cm²</td><td>Retour le ${moment(this.#chasse[i].exp).add(1, "minute").startOf("minute").format("D MMM YYYY à HH[h]mm")}</td></tr>`;
            }
            table += "</table>";

            $j("#o_resteChasse").text(numeral(total).format() + " cm²").css({ "max-width": "110px", "text-overflow": "ellipsis", "overflow": "hidden", "white-space": "nowrap" });
            $j("#o_progressChasse").progressbar({ value: (moment().valueOf() - moment(this.#startChasse).valueOf()) * 100 / (moment(this.#chasse[0].exp).valueOf() - moment(this.#startChasse).valueOf()) });
            $j("#boiteComptePlus table tr:eq(3)").attr("title", table);

            const tempsR = moment(this.#chasse[0].exp).diff(moment()) / 1000;
            $j("#o_tempsChasse").text(Utils.shortcutTime(tempsR));
            if (tempsR <= 3600) Utils.decreaseTime(tempsR, "o_tempsChasse");
            if (tempsR <= 600) $j("#o_progressChasse").addClass("highlight_success");
        } else {
            $j("#o_resteChasse").text("Aucune chasse");
            $j("#o_tempsChasse").text("");
            $j("#o_progressChasse").progressbar({ value: 0 });
        }
        return this;
    }
});
