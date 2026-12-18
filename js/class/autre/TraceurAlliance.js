/*
 * TraceurAlliance.js
 * Hraesvelg
 **********************************************************************/

/**
* Classe de gestion du traceur des alliances
*
* @class TraceurAlliance
* @extends Traceur
*/
Utils.register(class TraceurAlliance extends Traceur {
    /**
     * Construit un traceur d'alliance.
     * @param {boolean} [etat=false] - Indique si le traceur est actif.
     * @param {number} [intervalle=5] - Intervalle entre deux releves (en minutes).
     */
    constructor(etat = false, intervalle = 5) {
        super(1, etat, intervalle, 1);
    }
    /**
     * Recupere le classement des alliances depuis l'API Fourmizzz.
     * @private
     * @param {number} numeroPage - Numero de la page du classement.
     * @returns {Promise<Object>} Les donnees du classement.
     */
    #getClassement(numeroPage) {
        return $j.ajax({
            type: "get",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/classement2.php",
            data: {
                "changer_classement": "ok",
                "type_classement": "alliance_total",
                "league": 0,
                "critere": "terrain",
                "page": numeroPage
            }
        });
    }
    /**
     * Recupere les evenements du traceur des alliances.
     * @private
     * @returns {Promise<String>} Le texte des evenements.
     */
    #getInformation() {
        return $j.get(`http://outiiil.fr/fzzz/${Utils.serveur}/event/team`);
    }
    /**
     * Met a jour les donnees du traceur des alliances et enregistre-les.
     * @returns {TraceurAlliance} L'instance.
     */
    tracer() {
        // si le traceur est actif
        if (this._etat) {
            let tempsMAJ = this.getTempsAvantMAJ();
            if (!tempsMAJ) {
                // mise à jour du timer directement pour eviter les doubles envois (multionglet, multifenetre)
                localStorage.setItem("outiiil_traceur_" + this._type, moment().add(this._intervalle, 'm').format("DD-MM-YYYY HH:mm:ss"));
                // recupérer des données
                this.#getClassement(1).then((data) => {
                    this._data = {};
                    $j("<div/>").append(data["tableau_classement"]).find("tr:gt(0)").each((i, elt) => {
                        // on enregistre un tablea avec [alliance, terrain, construction, recherche, trophée]
                        this._data[$j(elt).find("td:eq(1)").text()] = numeral($j(elt).find("td:eq(2)").text()).value() + ";" + numeral($j(elt).find("td:eq(3)").text()).value() + ";" + numeral($j(elt).find("td:eq(4)").text()).value() + ";" + numeral($j(elt).find("td:eq(5)").text()).value() + ";" + ~~$j(elt).find("td:eq(6)").text();
                    });
                    // on poste les données sur l'utilitaire
                    this.envoyerData().then((data) => {
                        let donnees = JSON.parse(data);
                        if (donnees.error == "0") {
                            $j.toast({ ...TOAST_INFO, text: "Traceur alliance mis à jour" });
                            // lancement de la boucle
                            setTimeout(() => { this.tracer(); }, this._intervalle * 60000);
                        } else
                            $j.toast({ ...TOAST_ERROR, text: donnees.message });
                    }, (jqXHR, textStatus, errorThrown) => {
                        $j.toast({ ...TOAST_ERROR, text: "Une erreur réseau a été rencontrée lors de la sauvegarde des données du traceur." });
                    });
                }, (jqXHR, textStatus, errorThrown) => {
                    $j.toast({ ...TOAST_ERROR, text: "Une erreur réseau a été rencntrée lors de la récupération du classement alliance." });
                });
            } else {
                setTimeout(() => { this.tracer(); }, tempsMAJ * 1000);
            }
        }
        return this;
    }
    /**
     * Affiche le tableau d'informations des alliances du traceur.
     * @param {String} id - Identifiant de l'element cible.
     * @returns {TraceurAlliance} L'instance.
     */
    afficher(id) {
        $j(id).append(`<table id='o_infosTraceurAlliance'><thead style="background-color:${monProfilUtilisateur.parametre["couleur2"].valeur}"><tr><th>Date</th><th>Tag</th><th>Evènement</th></tr></thead></table>`);
        $j("#o_infosTraceurAlliance").DataTable({
            dom: "Bfrtip",
            buttons: ["copyHtml5", "csvHtml5", "excelHtml5"],
            order: [[0, "desc"]],
            pageLength: 25,
            language: {
                zeroRecords: "Aucune information trouvée"
            },
            rowCallback: (row, data, index) => {
                $j(row).css("background-color", index % 2 == 0 ? "inherit" : monProfilUtilisateur.parametre["couleur2"].valeur);
            },
            drawCallback: (settings) => {
                $j(".o_content a, .o_content table, .o_content label").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
            }
        });
        this.#getInformation().then((data) => {
            let rows = new Array(), info = null, donnees = JSON.parse(data);
            if (donnees.error == "0") {
                for (let line of donnees.message.split("\n")) {
                    if (line) {
                        info = line.split(", ");
                        rows.push($j(`<tr><td>${info[0]}</td><td>${this.parseAlliance(info[1])}</td><td>${this.parseAlliance(info[2])}</td></tr>`)[0]);
                    }
                }
                $j("#o_infosTraceurAlliance").DataTable().clear().rows.add(rows).draw();
            }
        }, (jqXHR, textStatus, errorThrown) => {
            return false;
        });
        return this;
    }
});


