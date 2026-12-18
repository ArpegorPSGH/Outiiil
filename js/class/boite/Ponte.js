/*
 * Ponte.js
 * Boîte de dialogue servant de calculateur et lanceur de ponte depuis n'importe quelle page.
 * Hraesvelg
 **********************************************************************/

/**
 * Classe pour créer et gérer un lanceur de ponte.
 *
 * @class BoitePonte
 * @extends Boite
 */
Utils.register(class BoitePonte extends Boite {
    /**
     * Initialise la boîte du lanceur de ponte (le contenu HTML est construit à l'affichage).
     */
    constructor() {
        super("o_boitePonte", "Lanceur de Ponte", "");
    }

    // --- Cycle de vie et affichage ---

    /**
     * Construit le tableau des unités selon le TDP et les prérequis de la fourmilière, puis affiche la boîte.
     *
     * @override
     * @async
     * @returns {Promise<BoitePonte>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (!$j("#" + this._id).length) {
            const tdp = await monProfilJoueur.getTDP();
            const recherches = await monProfilJoueur.lire('Niveaux Recherches');
            const constructions = await monProfilJoueur.lire('Niveaux Constructions');

            // Génération du tableau de ponte : chaque ligne vérifie les prérequis (couveuse/solarium/recherches) pour afficher le bouton de lancement
            this._content = `<div id='o_ponteContent'><table class='o_maxWidth'>
                <tr class='gras'><td>Unité</td><td><img width='17' height='18' src='images/icone/icone_sablier.gif' alt='Durée :'/></td><td>Nombre</td><td>Jour</td><td>Heure</td><td>Minute</td><td>Seconde</td><td></td></tr>
                <tr><td>${NOM_RAC_UNITE[0]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[0] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre0'/></td><td><input name='o_jour0' value='0' size='3'/></td><td><input name='o_heure0' value='0' size='2'/></td><td><input name='o_minute0' value='0' size='2'/></td><td><input name='o_seconde0' value='0' size='2'/></td><td class='cursor'><img id='o_lancer0' height='20' src='images/icone/fourmi.png' alt='Lancer'></td></tr>
                <tr><td>${NOM_RAC_UNITE[1]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[1] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre1'/></td><td><input name='o_jour1' value='0' size='3'/></td><td><input name='o_heure1' value='0' size='2'/></td><td><input name='o_minute1' value='0' size='2'/></td><td><input name='o_seconde1' value='0' size='2'/></td><td class='cursor'>${(constructions[7] >= 1 ? "<img id='o_lancer1' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[2]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[2] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre2'/></td><td><input name='o_jour2' value='0' size='3'/></td><td><input name='o_heure2' value='0' size='2'/></td><td><input name='o_minute2' value='0' size='2'/></td><td><input name='o_seconde2' value='0' size='2'/></td><td class='cursor'>${(constructions[7] >= 3 ? "<img id='o_lancer2' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[3]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[3] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre3'/></td><td><input name='o_jour3' value='0' size='3'/></td><td><input name='o_heure3' value='0' size='2'/></td><td><input name='o_minute3' value='0' size='2'/></td><td><input name='o_seconde3' value='0' size='2'/></td><td class='cursor'>${(constructions[8] >= 4 ? "<img id='o_lancer3' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[4]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[4] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre4'/></td><td><input name='o_jour4' value='0' size='3'/></td><td><input name='o_heure4' value='0' size='2'/></td><td><input name='o_minute4' value='0' size='2'/></td><td><input name='o_seconde4' value='0' size='2'/></td><td class='cursor'>${(constructions[7] >= 7 ? "<img id='o_lancer4' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[5]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[5] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre5'/></td><td><input name='o_jour5' value='0' size='3'/></td><td><input name='o_heure5' value='0' size='2'/></td><td><input name='o_minute5' value='0' size='2'/></td><td><input name='o_seconde5' value='0' size='2'/></td><td class='cursor'>${(constructions[8] >= 9 ? "<img id='o_lancer5' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[6]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[6] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre6'/></td><td><input name='o_jour6' value='0' size='3'/></td><td><input name='o_heure6' value='0' size='2'/></td><td><input name='o_minute6' value='0' size='2'/></td><td><input name='o_seconde6' value='0' size='2'/></td><td class='cursor'>${(constructions[7] >= 10 && recherches[7] >= 5 ? "<img id='o_lancer6' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[8]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[8] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre8'/></td><td><input name='o_jour8' value='0' size='3'/></td><td><input name='o_heure8' value='0' size='2'/></td><td><input name='o_minute8' value='0' size='2'/></td><td><input name='o_seconde8' value='0' size='2'/></td><td class='cursor'>${(constructions[7] >= 11 && recherches[8] >= 1 ? "<img id='o_lancer8' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[9]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[9] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre9'/></td><td><input name='o_jour9' value='0' size='3'/></td><td><input name='o_heure9' value='0' size='2'/></td><td><input name='o_minute9' value='0' size='2'/></td><td><input name='o_seconde9' value='0' size='2'/></td><td class='cursor'>${(constructions[8] >= 13 && recherches[8] >= 5 ? "<img id='o_lancer9' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[10]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[10] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre10'/></td><td><input name='o_jour10' value='0' size='3'/></td><td><input name='o_heure10' value='0' size='2'/></td><td><input name='o_minute10' value='0' size='2'/></td><td><input name='o_seconde10' value='0' size='2'/></td><td class='cursor'>${(constructions[8] >= 17 ? "<img id='o_lancer10' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[11]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[11] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre11'/></td><td><input name='o_jour11' value='0' size='3'/></td><td><input name='o_heure11' value='0' size='2'/></td><td><input name='o_minute11' value='0' size='2'/></td><td><input name='o_seconde11' value='0' size='2'/></td><td class='cursor'>${(constructions[8] >= 23 && recherches[7] >= 15 ? "<img id='o_lancer11' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[13]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[13] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre13'/></td><td><input name='o_jour13' value='0' size='3'/></td><td><input name='o_heure13' value='0' size='2'/></td><td><input name='o_minute13' value='0' size='2'/></td><td><input name='o_seconde13' value='0' size='2'/></td><td class='cursor'>${(constructions[7] >= 25 && recherches[9] >= 4 ? "<img id='o_lancer13' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td>${NOM_RAC_UNITE[14]}</td><td>${BoitePonte.#arrondiTemps(TEMPS_UNITE[14] * Math.pow(0.9, tdp))}</td><td><input value='0' size='15' name='o_nombre14'/></td><td><input name='o_jour14' value='0' size='3'/></td><td><input name='o_heure14' value='0' size='2'/></td><td><input name='o_minute14' value='0' size='2'/></td><td><input name='o_seconde14' value='0' size='2'/></td><td class='cursor'>${(constructions[8] >= 28 && recherches[9] >= 7 ? "<img id='o_lancer14' height='20' src='images/icone/fourmi.png' alt='Lancer'>" : "")}</td></tr>
                <tr><td colspan='8'>Temps de ponte : <input id='o_niveauTDP' value='${tdp}' size='3'/></td></tr>
            </table></div>`;
        }
        if (await super.afficher()) {
            // Initialisation des spinners numériques et horaires à la création
            $j("input[name^='o_nombre'], input[name^='o_jour']").spinner({ min: 0, numberFormat: "i" });
            $j("input[name^='o_heure'], input[name^='o_minute'], input[name^='o_seconde']").spinner({ min: 0, numberFormat: "d2" });
            $j("#o_niveauTDP").spinner({ min: 0, max: 150 });
            this.css().event();
        }
        return this;
    }

    /**
     * Applique le style propre à la boîte (alternance des lignes du tableau).
     *
     * @override
     * @returns {BoitePonte} Instance courante pour le chaînage.
     */
    css() {
        super.css();
        $j("#o_ponteContent table tr:even").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        return this;
    }

    /**
     * Ajoute les événements propres à la boîte (synchronisation quantité/durée, TDP et lancement de ponte).
     *
     * @override
     * @returns {BoitePonte} Instance courante pour le chaînage.
     */
    event() {
        super.event();

        // Recalcul de la durée totale lorsqu'on modifie le nombre d'unités
        /** @sequence Saisir le nombre d'unités à pondre et recalculer la durée */
        $j("input[name^='o_nombre']").on("input spin", (e, ui) => {
            const nombre = numeral(ui ? ui.value : e.currentTarget.value).value();
            const unite = parseInt($j(e.currentTarget).attr("name").replace("o_nombre", ""));
            this.#majTemps(unite, nombre * (TEMPS_UNITE[unite] * Math.pow(0.9, ~~($j("#o_niveauTDP").spinner("value")))));
            $j(e.currentTarget).spinner("value", nombre);
        });

        // Gestion de la retenue sur les secondes (60s -> +1 minute) puis recalcul du nombre d'unités
        /** @sequence Saisir les secondes de ponte avec retenue vers les minutes */
        $j("input[name^='o_seconde']").on("input spin", (e, ui) => {
            const unite = parseInt($j(e.currentTarget).attr("name").replace("o_seconde", ""));
            const seconde = ui ? ui.value : $j(e.currentTarget).spinner("value");
            if (seconde >= 60) {
                $j(e.currentTarget).spinner("value", seconde - 60);
                $j("input[name='o_minute" + unite + "']").spinner("stepUp");
                return false;
            }
            this.#majNombre(unite, -1, -1, -1, seconde);
        });

        // Gestion de la retenue sur les minutes (60m -> +1 heure) puis recalcul du nombre d'unités
        /** @sequence Saisir les minutes de ponte avec retenue vers les heures */
        $j("input[name^='o_minute']").on("input spin", (e, ui) => {
            const unite = parseInt($j(e.currentTarget).attr("name").replace("o_minute", ""));
            const minute = ui ? ui.value : $j(e.currentTarget).spinner("value");
            if (minute >= 60) {
                $j(e.currentTarget).spinner("value", minute - 60);
                $j("input[name='o_heure" + unite + "']").spinner("stepUp");
                return false;
            }
            this.#majNombre(unite, -1, -1, minute, -1);
        });

        // Gestion de la retenue sur les heures (24h -> +1 jour) puis recalcul du nombre d'unités
        /** @sequence Saisir les heures de ponte avec retenue vers les jours */
        $j("input[name^='o_heure']").on("input spin", (e, ui) => {
            const unite = parseInt($j(e.currentTarget).attr("name").replace("o_heure", ""));
            const heure = ui ? ui.value : $j(e.currentTarget).spinner("value");
            if (heure >= 24) {
                $j(e.currentTarget).spinner("value", heure - 24);
                $j("input[name='o_jour" + unite + "']").spinner("stepUp");
                return false;
            }
            this.#majNombre(unite, -1, heure, -1, -1);
        });

        // Recalcul du nombre d'unités lors d'une modification directe du nombre de jours
        /** @sequence Saisir les jours de ponte et recalculer le nombre d'unités */
        $j("input[name^='o_jour']").on("input spin", (e, ui) => {
            const jour = ui ? ui.value : $j(e.currentTarget).spinner("value");
            this.#majNombre(parseInt($j(e.currentTarget).attr("name").replace("o_jour", "")), jour, -1, -1, -1);
            $j(e.currentTarget).spinner("value", jour);
        });

        // Recalcul des temps unitaires et des durées affichées lorsque le niveau de TDP change
        /** @sequence Changer le niveau de TDP et recalculer les temps et durées */
        $j("#o_niveauTDP").on("input spin", (e, ui) => {
            const tdp = ui ? ui.value : $j(e.currentTarget).spinner("value");
            $j("input[name^='o_nombre']").each((i, elt) => {
                const unite = parseInt($j(elt).attr("name").replace("o_nombre", ""));
                $j(elt).parent().parent().prev().text(BoitePonte.#arrondiTemps(TEMPS_UNITE[unite] * Math.pow(0.9, tdp)));
                const nombre = $j(elt).spinner("value");
                if (nombre) {
                    this.#majTemps(unite, nombre * (TEMPS_UNITE[unite] * Math.pow(0.9, tdp)));
                }
            });
        });

        /** @sequence Lancer une ponte d'unités sur Reine.php */
        $j("img[id^=o_lancer]").click((e) => {
            const unite = ~~($j(e.currentTarget).attr("id").replace("o_lancer", ""));
            const nombre = $j("input[name='o_nombre" + unite + "']").spinner("value");
            // Table de correspondance entre les index internes Outiiil et les identifiants POST de Reine.php
            const correspondanceFzzz = ["", 1, 2, 3, 4, 5, 6, -1, 7, 8, 9, 10, -1, 11, 12];

            if (nombre) {
                // Récupère au préalable le jeton anti-CSRF `#t` sur Reine.php avant de soumettre la ponte
                $j.ajax({ url: "https://" + Utils.serveur + ".fourmizzz.fr/Reine.php" }).then((data) => {
                    const parsed = $j("<div/>").append(data);
                    const securite = parsed.find("#t").attr("name") + "=" + parsed.find("#t").attr("value");
                    const donnees = {
                        destination: 3,
                        unePonte: "oui",
                        typeUnite: (unite ? "unite" + correspondanceFzzz[unite] : "ouvriere"),
                        nombre_de_ponte: nombre
                    };
                    donnees["input_cout_nombre" + (unite ? correspondanceFzzz[unite] : "")] = nombre;
                    donnees["" + securite.split("=")[0]] = securite.split("=")[1];

                    $j.post("https://" + Utils.serveur + ".fourmizzz.fr/Reine.php", donnees, (reponse) => {
                        const parsedRep = $j('<div/>').append(reponse);
                        $j("#boiteInfo").fadeOut("slow").html(parsedRep.find("#boiteInfo").html()).fadeIn("slow");
                        if (Utils.comptePlus) {
                            $j("#boiteComptePlus").fadeOut("slow").html(parsedRep.find("#boiteComptePlus").html()).fadeIn("slow");
                        }
                        $j.toast({ ...TOAST_SUCCESS, text: "La ponte a été correctement lancée." });
                        $j("input[name='o_nombre" + unite + "']").spinner("value", 0);
                    });
                });
            }
            return false;
        });
        return this;
    }

    // --- Helpers de conversion quantité / durée ---

    /**
     * Met à jour le nombre d'unités lorsqu'on a modifié la durée de ponte.
     *
     * @private
     * @param {number} unite - Index de l'unité concernée.
     * @param {number} jour - Nombre de jours (ou `-1` pour conserver la valeur du champ).
     * @param {number} heure - Nombre d'heures (ou `-1` pour conserver la valeur du champ).
     * @param {number} minute - Nombre de minutes (ou `-1` pour conserver la valeur du champ).
     * @param {number} seconde - Nombre de secondes (ou `-1` pour conserver la valeur du champ).
     * @returns {BoitePonte} Instance courante pour le chaînage.
     */
    #majNombre(unite, jour, heure, minute, seconde) {
        const nbJour = (jour < 0) ? $j("input[name='o_jour" + unite + "']").spinner("value") : jour;
        const nbHeure = (heure < 0) ? $j("input[name='o_heure" + unite + "']").spinner("value") : heure;
        const nbMinute = (minute < 0) ? $j("input[name='o_minute" + unite + "']").spinner("value") : minute;
        const nbSeconde = (seconde < 0) ? $j("input[name='o_seconde" + unite + "']").spinner("value") : seconde;
        const temps = nbJour * 86400 + nbHeure * 3600 + nbMinute * 60 + nbSeconde;
        $j("input[name='o_nombre" + unite + "']").spinner("value", Math.round(temps / (TEMPS_UNITE[unite] * Math.pow(0.9, ~~($j("#o_niveauTDP").val())))));
        return this;
    }

    /**
     * Met à jour les champs jours/heures/minutes/secondes à partir d'une durée totale en secondes.
     *
     * @private
     * @param {number} i - Index de l'unité concernée.
     * @param {number} temps - Durée totale en secondes.
     * @returns {BoitePonte} Instance courante pour le chaînage.
     */
    #majTemps(i, temps) {
        // Décomposition successive de la durée totale en jours, heures, minutes et secondes restantes
        $j("input[name='o_jour" + i + "']").spinner("value", (temps - temps % 86400) / 86400);
        temps %= 86400;
        $j("input[name='o_heure" + i + "']").spinner("value", (temps - temps % 3600) / 3600);
        temps %= 3600;
        $j("input[name='o_minute" + i + "']").spinner("value", (temps - temps % 60) / 60);
        temps = Math.round(temps % 60);
        $j("input[name='o_seconde" + i + "']").spinner("value", temps);
        return this;
    }

    /**
     * Formate et arrondit un temps de ponte unitaire selon son ordre de grandeur.
     *
     * @static
     * @private
     * @param {number} temps - Temps unitaire brut en secondes.
     * @returns {string|number} Temps arrondi pour l'affichage dans le tableau.
     */
    static #arrondiTemps(temps) {
        if (temps < 0.05) {
            return temps.toPrecision(3);
        }
        if (temps < 1) {
            return temps.toPrecision(2);
        }
        if (temps < 10) {
            return temps.toPrecision(3);
        }
        return Math.round(temps);
    }
});
