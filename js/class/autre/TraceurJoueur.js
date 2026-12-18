/*
 * TraceurJoueur.js
 * Hraesvelg
 **********************************************************************/

/**
* Classe de gestion du traceur des joueurs
*
* @class TraceurJoueur
* @extends Traceur
*/
Utils.register(class TraceurJoueur extends Traceur {
    /**
     * Construit un traceur de joueur.
     * @param {boolean} [etat=false] - Indique si le traceur est actif.
     * @param {number} [intervalle=5] - Intervalle entre deux releves (en minutes).
     * @param {number} [nbPage=1] - Nombre de pages a relever.
     */
    constructor(etat = false, intervalle = 5, nbPage = 1) {
        super(0, etat, intervalle, nbPage);
    }
    /**
     * Recupere le classement des joueurs depuis l'API Fourmizzz.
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
                "type_classement": "undefined",
                "league": 0,
                "critere": "terrain",
                "page": numeroPage
            }
        });
    }
    /**
     * Recupere les evenements du traceur des joueurs.
     * @private
     * @returns {Promise<String>} Le texte des evenements.
     */
    #getInformation() {
        return $j.get(`http://outiiil.fr/fzzz/${Utils.serveur}/event/player`);
    }
    /**
     * Met a jour les donnees du traceur des joueurs et enregistre-les.
     * @returns {TraceurJoueur} L'instance.
     */
    tracer() {
        // si le traceur est actif
        if (this._etat) {
            let tempsMAJ = this.getTempsAvantMAJ();
            // si on doit effectuer un relever
            if (!tempsMAJ) {
                // mise à jour du timer directement pour eviter les doubles envois (multionglet, multifenetre)
                localStorage.setItem("outiiil_traceur_" + this._type, moment().add(this._intervalle, 'm').format("DD-MM-YYYY HH:mm:ss"));
                // creation des requetes
                let promiseClassement = new Array();
                for (let i = 1; i <= this._nbPage; i++) promiseClassement.push(this.#getClassement(i));
                // recupérer des données
                Promise.all(promiseClassement).then((values) => {
                    this._data = {};
                    for (let i = 0; i < values.length; i++) {
                        $j("<div/>").append(values[i]["tableau_classement"]).find("tr:gt(0)").each((i, elt) => {
                            let cellule1 = $j(elt).find("td:eq(1)").text(), pseudo = cellule1.split(" (")[0], alliance = "";
                            // si le joueur à une alliance on extrait le tag
                            if (cellule1.includes("("))
                                alliance = cellule1.split(" (")[1].split(")")[0];
                            // on enregistre un tablea avec [alliance, terrain, construction, recherche, trophée]
                            this._data[pseudo] = alliance + ";" + numeral($j(elt).find("td:eq(2)").text()).value() + ";" + ~~$j(elt).find("td:eq(3)").text() + ";" + ~~$j(elt).find("td:eq(4)").text() + ";" + numeral($j(elt).find("td:eq(5)").text()).value();
                        });
                    }
                    // on poste les données sur l'utilitaire
                    this.envoyerData().then((data) => {
                        let donnees = JSON.parse(data);
                        if (donnees.error == "0") {
                            $j.toast({ ...TOAST_INFO, text: "Traceur joueur mis à jour" });
                            // lancement de la boucle
                            setTimeout(() => { this.tracer(); }, this._intervalle * 60000);
                        } else
                            $j.toast({ ...TOAST_ERROR, text: donnees.message });
                    }, (jqXHR, textStatus, errorThrown) => {
                        $j.toast({ ...TOAST_ERROR, text: "Une erreur réseau a été rencontrée lors de la sauvegarde des données du traceur." });
                    });
                });
            } else {
                setTimeout(() => { this.tracer(); }, tempsMAJ * 1000);
            }
        }
        return this;
    }
    /**
     * Affiche le tableau d'informations des joueurs du traceur.
     * @param {String} id - Identifiant de l'element cible.
     * @returns {TraceurJoueur} L'instance.
     */
    afficher(id) {
        $j(id).append(`<table id='o_infosTraceurJoueur'><thead style="background-color:${monProfilUtilisateur.parametre["couleur2"].valeur}"><tr><th>Date</th><th>Pseudo</th><th>Evènement</th></tr></thead></table>`);
        $j("#o_infosTraceurJoueur").DataTable({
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
            let info = null, rows = new Array(), donnees = JSON.parse(data);
            if (donnees.error == "0") { // si pas d'erreur coté serveur
                for (let line of donnees.message.split("\n")) {
                    if (line) {
                        info = line.split(", ");
                        rows.push($j(`<tr><td>${info[0]}</td><td>${this.parseAlliance(this.parseJoueur(info[1]))}</td><td>${this.parseAlliance(info[2])}</td></tr>`)[0]);
                    }
                }
                $j("#o_infosTraceurJoueur").DataTable().clear().rows.add(rows).draw();
            }
        }, (jqXHR, textStatus, errorThrown) => {
            return false;
        });
        return this;
    }
});


