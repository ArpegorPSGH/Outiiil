/*
 * Reine.js
 * Page d'extension pour /Reine.php (dates de fin de ponte, statistiques d'unités et saisies alternatives).
 **********************************************************************/

/**
 * Classe de page pour `/Reine.php`.
 * Complète la page Reine pour les comptes sans Compte+ : dates de fin des pontes,
 * statistiques d'unités avec bonus, saisie par temps ou nourriture et sauvegarde de la file de ponte.
 *
 * @class Reine
 * @extends Page
 */
Utils.register(class Reine extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {string}
     */
    static URIs = "/Reine.php";

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.afficherFinPontes,
        this.prototype.ajouterStatistiqueUnite,
        this.prototype.switchInput,
        this.prototype.gestionTempsPonte,
        this.prototype.gestionNourriturePonte,
        this.prototype.savePonteEnCours
    ];

    /**
     * Ajoute la colonne de date de fin estimée aux pontes en cours et rend les unités cliquables
     * pour afficher leurs statistiques avec bonus.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherFinPontes() {
        if (Utils.comptePlus) return;

        // Ajout de la colonne "Terminé le" calculée à partir du temps restant affiché par la page
        $j(".tableau_leger tr:eq(0)").append("<td><strong>Terminé le</strong></td>");
        $j(".tableau_leger tr:gt(0)").each((i, elt) => { $j(elt).append(`<td>${Utils.roundMinute($j(elt).next().text().split(",")[0].split("(")[1]).format("D MMM YYYY à HH[h]mm")}</td>`); });

        // Activation visuelle et interaction d'affichage des statistiques sur les icônes d'unités
        $j("span[id^='bouton_cout_nombre'], span[id^='bouton_cout_temps'], span[id^='bouton_cout_nourriture'], .icones_unite").addClass("cliquable3");
        $j(".icones_unite").attr("onclick", "$('.tab_stat').toggle();");
    }

    /**
     * Injecte sur chaque icône d'unité un tableau masqué présentant la vie, l'attaque et la défense
     * incluant les bonus actuels des recherches Bouclier et Armes.
     *
     * @async
     * @returns {Promise<void>}
     */
    async ajouterStatistiqueUnite() {
        if (Utils.comptePlus) return;

        // Calcul et injection des statistiques bonus pour chaque unité affichée
        $j(".icones_unite").each(async (i, elt) => {
            let index = NOM_UNITE.indexOf($j(elt).parent().find("h2").text());
            let recherches = await monProfilJoueur.lire('Niveaux Recherches');
            $j(elt).append(`<table class="tab_stat" style="display: none;"><tbody><tr><td style="text-align:center;font-size:0.8em;height:30px;" colspan="2"> Avec Bonus</td></tr><tr title="Vie avec Bouclier niveau ${recherches[1]}"><td class="icone_vie" style="position:relative; top:4px">${IMG_VIE}</td><td class="vie" style="white-space:nowrap">${(VIE_UNITE[index] + (VIE_UNITE[index] / 10 * recherches[1]).toFixed(1) / 1)}</td></tr><tr title="Dégâts en Attaque avec Armes niveau ${recherches[2]}"><td class="icone_degat_attaque" style="position:relative;top:3px">${IMG_ATT}</td><td class="degat_defense" style="white-space:nowrap">${(ATT_UNITE[index] + (ATT_UNITE[index] / 10 * recherches[2]).toFixed(1) / 1)}</td></tr><tr title="Dégâts en Défense avec Armes niveau ${recherches[2]}"><td class="icone_degat_defense" style="position:relative;top:3px">${IMG_DEF}</td><td class="degat_defense" style="white-space:nowrap">${(DEF_UNITE[index] + (DEF_UNITE[index] / 10 * recherches[2]).toFixed(1) / 1)}</td></tr><tr><td style="height:30px;" colspan="2"></td></tr></tbody></table>`);
        });
    }

    /**
     * Permet de basculer la saisie d'une ponte entre le nombre d'unités, le temps et la nourriture.
     *
     * @async
     * @returns {Promise<void>}
     */
    async switchInput() {
        if (Utils.comptePlus) return;

        // Attachement de la bascule cyclique sur chacun des trois modes de saisie
        let element = ["cout_nombre", "cout_temps", "cout_nourriture"];
        for (let i = 0; i < 3; i++) {
            /** @sequence Basculer la saisie d'un coût de ponte entre nombre, temps et nourriture */
            $j("span[id^='bouton_" + element[i] + "']").click((e) => {
                let j = $j(e.currentTarget).attr("id").match(/\d+/) ? $j(e.currentTarget).attr("id").match(/\d+/) : "";

                // Affichage du champ éditable correspondant et masquage des deux autres
                $j("#input_" + element[i] + j).val($j("#" + element[i] + j).text());
                $j("#input_" + element[i] + j).show();

                $j("#" + element[(i + 1) % 3] + j + ", #" + element[(i + 2) % 3] + j).css("display", "inline-block");
                $j("#" + element[i] + j + ", #input_" + element[(i + 1) % 3] + j + ", #input_" + element[(i + 2) % 3] + j).hide();
            });
        }
    }

    /**
     * Ajoute les champs de saisie par durée de ponte et recalcule dynamiquement le nombre d'unités
     * ainsi que la consommation de nourriture associée.
     *
     * @async
     * @returns {Promise<void>}
     */
    async gestionTempsPonte() {
        if (Utils.comptePlus) return;

        // Injection des champs de saisie de durée initialement masqués
        $j("span[id^='bouton_cout_temps']").each((i, elt) => { $j(elt).append(`<input id="input_cout_temps${(i == 0 ? "" : i)}" class="tooltip_droite" type="text" style="height: 20px; width: 85px;display:none;" title="Ex: 1.5 jour, 1j 12h, 36h" value="${$j(elt).find("span[id^='cout_temps']").text()}"/>`); });

        // Recalcul en direct du nombre d'unités et du coût en nourriture lors de la saisie d'une durée
        /** @sequence Saisir un temps de ponte et recalculer le nombre d'unités */
        $j("input[id^='input_cout_temps']").on("input", async (e) => {
            let i = $j(e.currentTarget).attr("id").match(/\d+/) ? $j(e.currentTarget).attr("id").match(/\d+/) : "",
                nombre = parseInt(Utils.timeToInt(e.currentTarget.value) / (TEMPS_UNITE[(i == "" ? 0 : i)] * Math.pow(0.9, await monProfilJoueur.getTDP())));
            $j("#cout_nombre" + i).text(numeral(nombre).format());
            $j("#nombre_de_ponte" + i).attr("value", nombre);
            $j("#cout_temps" + i).text(e.currentTarget.value);
            $j("#cout_nourriture" + i).text(numeral(nombre * COUT_UNITE[(i == "" ? 0 : i)]).format("0 a"));
        });
    }

    /**
     * Ajoute les champs de saisie par quantité de nourriture et recalcule dynamiquement
     * le nombre d'unités ainsi que le temps de ponte associé.
     *
     * @async
     * @returns {Promise<void>}
     */
    async gestionNourriturePonte() {
        if (Utils.comptePlus) return;

        // Injection des champs de saisie de nourriture initialement masqués
        $j("span[id^='bouton_cout_nourriture']").each((i, elt) => { $j(elt).append(`<input id="input_cout_nourriture${(i == 0 ? "" : i)}" class="tooltip_droite" type="tel" style="height: 20px; width: 85px; display: none;" title="Ex: 100 000, 100k, 0.1M" value="${$j(elt).find("span[id^='cout_nourriture']").text()}"/>`); });

        // Recalcul en direct du nombre d'unités et de la durée lors de la saisie d'une quantité de nourriture
        /** @sequence Saisir une nourriture disponible et recalculer le nombre d'unités */
        $j("input[id^='input_cout_nourriture']").on("input", async (e) => {
            let i = $j(e.currentTarget).attr("id").match(/\d+/) ? $j(e.currentTarget).attr("id").match(/\d+/) : "",
                nombre = Math.floor(numeral(e.currentTarget.value).value() / COUT_UNITE[(i == "" ? 0 : i)]);
            $j("#cout_nombre" + i).text(numeral(nombre).format());
            $j("#nombre_de_ponte" + i).attr("value", nombre);
            $j("#cout_temps" + i).text(Utils.intToTime((nombre * (TEMPS_UNITE[(i == "" ? 0 : i)] * Math.pow(0.9, await monProfilJoueur.getTDP()))), nombre));
            $j("#cout_nourriture" + i).text(e.currentTarget.value);
        });
    }

    /**
     * Lit la file de ponte affichée sur la page et la transmet à la boîte Compte+.
     *
     * @async
     * @returns {Promise<void>}
     */
    async savePonteEnCours() {
        if (Utils.comptePlus) return;

        // Extraction de chaque ligne de ponte (unité, quantité et date de fin)
        let listePonte = [];
        for (let i = 1, l = $j(".tableau_leger:eq(0) tr").length; i < l; i++) {
            let unite = $j(".tableau_leger:eq(0) tr:eq(" + i + ") td:eq(0)").text().replace(/[0-9]+/g, '').trim(),
                nombre = parseInt($j(".tableau_leger:eq(0) tr:eq(" + i + ") td:eq(0)").text().replace(/\D+/g, '')),
                temps = Utils.timeToInt($j(".tableau_leger:eq(0) tr:eq(" + i + ") td:eq(3)").text());
            listePonte.push({ "unite": unite.substr(0, 1).toUpperCase() + unite.substr(1), "nombre": nombre, "exp": moment().add(temps, 's') });
        }
        await this.#savePonte(listePonte);
    }

    /**
     * Enregistre la liste des pontes en cours dans la boîte Compte+ et rafraîchit son affichage.
     *
     * @private
     * @async
     * @param {Array<{unite: string, nombre: number, exp: moment.Moment}>} listePonte - Pontes en cours extraites de la page.
     * @returns {Promise<Reine>} Instance courante pour le chaînage.
     */
    async #savePonte(listePonte) {
        boiteComptePlus.ponte = listePonte;
        boiteComptePlus.startPonte = moment();
        await boiteComptePlus.sauvegarder().majPonte();
        return this;
    }
});
