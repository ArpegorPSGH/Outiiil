/*
 * Radar.js
 * Gestionnaire et panneau latéral de surveillance (radar) des joueurs et alliances.
 * Hraesvelg
 **********************************************************************/

/**
 * Gère le panneau radar permettant la surveillance des joueurs et alliances dans la colonne latérale.
 *
 * @class BoiteRadar
 */
Utils.register(class BoiteRadar {
    /**
     * Dictionnaire des joueurs sous surveillance indexés par pseudo.
     *
     * @private
     * @type {Object<string, Joueur>}
     */
    #joueurs = {};

    /**
     * Dictionnaire des alliances sous surveillance indexées par tag.
     *
     * @private
     * @type {Object<string, Alliance>}
     */
    #alliances = {};

    /**
     * Initialise le radar en chargeant les cibles persistées dans le `localStorage`.
     */
    constructor() {
        this.#getData();
    }

    // --- Accesseurs ---

    /**
     * Retourne le dictionnaire des joueurs surveillés.
     *
     * @returns {Object<string, Joueur>} Dictionnaire des joueurs indexés par pseudo.
     */
    get joueurs() {
        return this.#joueurs;
    }

    /**
     * Remplace le dictionnaire des joueurs surveillés.
     *
     * @param {Object<string, Joueur>} newJoueurs - Nouveau dictionnaire de joueurs.
     */
    set joueurs(newJoueurs) {
        this.#joueurs = newJoueurs;
    }

    /**
     * Retourne le dictionnaire des alliances surveillées.
     *
     * @returns {Object<string, Alliance>} Dictionnaire des alliances indexées par tag.
     */
    get alliances() {
        return this.#alliances;
    }

    /**
     * Remplace le dictionnaire des alliances surveillées.
     *
     * @param {Object<string, Alliance>} newAlliances - Nouveau dictionnaire d'alliances.
     */
    set alliances(newAlliances) {
        this.#alliances = newAlliances;
    }

    // --- Gestion des cibles surveillées ---

    /**
     * Ajoute un joueur au radar et lui attribue le dernier ordre d'affichage.
     *
     * @async
     * @param {Joueur} joueur - Instance du joueur à surveiller.
     * @returns {Promise<BoiteRadar>} Instance courante pour le chaînage.
     */
    async ajouteJoueur(joueur) {
        const pseudo = await joueur.lire('Pseudo');
        this.#joueurs[pseudo] = joueur;
        await this.#joueurs[pseudo].ecrire('Ordre Radar', await this.#getOrdreMax() + 1);
        return this;
    }

    /**
     * Retire un joueur de la surveillance radar.
     *
     * @async
     * @param {Joueur} joueur - Instance du joueur à retirer.
     * @returns {Promise<BoiteRadar>} Instance courante pour le chaînage.
     */
    async supprimeJoueur(joueur) {
        delete this.#joueurs[await joueur.lire('Pseudo')];
        return this;
    }

    /**
     * Ajoute une alliance au radar et lui attribue le dernier ordre d'affichage.
     *
     * @async
     * @param {Alliance} alliance - Instance de l'alliance à surveiller.
     * @returns {Promise<BoiteRadar>} Instance courante pour le chaînage.
     */
    async ajouteAlliance(alliance) {
        this.#alliances[alliance.tag] = alliance;
        this.#alliances[alliance.tag].ordreRadar = await this.#getOrdreMax() + 1;
        return this;
    }

    /**
     * Retire une alliance de la surveillance radar.
     *
     * @param {Alliance} alliance - Instance de l'alliance à retirer.
     * @returns {BoiteRadar} Instance courante pour le chaînage.
     */
    supprimeAlliance(alliance) {
        delete this.#alliances[alliance.tag];
        return this;
    }

    // --- Ordre d'affichage et persistance ---

    /**
     * Retourne la valeur d'ordre maximale actuellement attribuée parmi les joueurs et alliances.
     *
     * @private
     * @async
     * @returns {Promise<number>} Ordre maximal courant (`0` si le radar est vide).
     */
    async #getOrdreMax() {
        let max = 0;
        for (const j in this.#joueurs) {
            const ordre = await this.#joueurs[j].lire('Ordre Radar');
            if (ordre > max) {
                max = ordre;
            }
        }
        for (const a in this.#alliances) {
            const ordre = this.#alliances[a].ordreRadar;
            if (ordre > max) {
                max = ordre;
            }
        }
        return max;
    }

    /**
     * Met à jour l'ordre des éléments après un réordonnancement par glisser-déposer puis sauvegarde.
     *
     * @private
     * @async
     * @param {string} serie - Chaîne sérialisée produite par jQuery UI Sortable.
     * @returns {Promise<BoiteRadar>} Instance courante pour le chaînage.
     */
    async #calculeOrdre(serie) {
        const newOrdre = serie.split("&");
        for (let i = 0; i < newOrdre.length; i++) {
            const item = newOrdre[i].split("=");
            const lien = $j("#o_item_" + item[1]).find("a:eq(1)");
            // Distingue une ligne joueur (lien vers Membre.php) d'une ligne alliance
            if (lien.attr("href").includes("Membre.php")) {
                await this.#joueurs[lien.text()].ecrire('Ordre Radar', i);
            } else {
                this.#alliances[lien.text()].ordreRadar = i;
            }
        }
        return await this.sauvegarder();
    }

    /**
     * Charge les données des joueurs et alliances surveillés depuis le `localStorage`.
     *
     * @private
     * @returns {void}
     */
    #getData() {
        const data = JSON.parse(localStorage.getItem("outiiil_radar")) || {};
        console.log("[BoiteRadar.#getData] Données brutes du localStorage:", data);
        if (Object.prototype.hasOwnProperty.call(data, "joueurs")) {
            for (const item in data.joueurs) {
                this.#joueurs[item] = new Joueur(null, { donneesInitiales: data.joueurs[item] });
            }
        }
        if (Object.prototype.hasOwnProperty.call(data, "alliances")) {
            for (const item in data.alliances) {
                this.#alliances[item] = new Alliance(data.alliances[item]);
            }
        }
    }

    /**
     * Sérialise l'état du radar (joueurs et alliances surveillés) en objet JSON brut.
     *
     * @async
     * @returns {Promise<Object>} Représentation JSON destinée au `localStorage`.
     */
    async toJSON() {
        const json = {};
        const joueurs = {};
        const alliances = {};
        for (const j in this.#joueurs) {
            const joueur = this.#joueurs[j];
            joueurs[j] = {
                'Pseudo': await joueur.lire("Pseudo"),
                'Id': await joueur.lire('Id'),
                'X': await joueur.lire('X'),
                'Y': await joueur.lire('Y'),
                'Activité': await joueur.lire('Activité'),
                'Terrain de Chasse': await joueur.lire('Terrain de Chasse'),
                'Ordre Radar': await joueur.lire('Ordre Radar')
            };
        }
        for (const a in this.#alliances) {
            alliances[a] = JSON.parse(JSON.stringify(this.#alliances[a], ["tag", "terrain", "ordreRadar"]));
        }
        if (Object.keys(joueurs).length) {
            json["joueurs"] = joueurs;
        }
        if (Object.keys(alliances).length) {
            json["alliances"] = alliances;
        }
        return json;
    }

    /**
     * Persiste les données du radar dans le `localStorage` sous la clé `outiiil_radar`.
     *
     * @async
     * @returns {Promise<BoiteRadar>} Instance courante pour le chaînage.
     */
    async sauvegarder() {
        const dataToSave = await this.toJSON();
        localStorage.setItem("outiiil_radar", JSON.stringify(dataToSave));
        return this;
    }

    // --- Affichage et rafraîchissement ---

    /**
     * Affiche la boîte radar dans la colonne de gauche si au moins une cible est surveillée.
     *
     * @async
     * @returns {Promise<BoiteRadar>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (Object.keys(this.#joueurs).length || Object.keys(this.#alliances).length) {
            // Ajoute les flèches de bascule sur le titre de la boîte Compte Plus
            $j("#boiteComptePlus .titre_colonne_cliquable").replaceWith(() => {
                return `<div class='titre_colonne_cliquable'>${IMG_FLECHE} <span class='titre_compte_plus'>Outiiil ${VERSION.substring(0, 2)}<span class='reduce'>${VERSION.substring(2)}</span></span> ${IMG_FLECHE}</div>`;
            });

            /** @sequence Basculer l'affichage entre la boîte Compte Plus et le Radar */
            $j("#boiteComptePlus .titre_colonne_cliquable").click((e) => {
                if ($j(e.currentTarget).next().find("table:visible").attr("id")) {
                    localStorage.setItem("outiiil_boiteActive", "C");
                } else {
                    localStorage.setItem("outiiil_boiteActive", "R");
                }
                $j("#boiteComptePlus .contenu_boite_compte_plus table").toggle();
            });

            await this.actualiser();
        }
        return this;
    }

    /**
     * Rafraîchit le tableau du radar lorsqu'un élément est ajouté, retiré ou mis à jour.
     *
     * @async
     * @returns {Promise<BoiteRadar>} Instance courante pour le chaînage.
     */
    async actualiser() {
        const affiche = localStorage.getItem("outiiil_boiteActive");
        const html = `<table id='o_radar' ${!affiche || affiche == "C" ? `style="display:none"` : ""}><tbody></tbody></table>`;

        // Remplace le tableau existant ou l'insère après la table Compte Plus avec tri glisser-déposer
        if ($j("#o_radar").length) {
            $j("#o_radar").replaceWith(html);
        } else {
            $j("#boiteComptePlus .contenu_boite_compte_plus table").after(html);
            $j("#o_radar tbody").sortable({
                placeholder: "o_radarPlaceholder",
                update: () => {
                    this.#calculeOrdre($j("#o_radar tbody").sortable("serialize"));
                }
            });
        }

        // Réinitialise les anciens écouteurs puis rend les lignes triées par ordre radar
        $j("#o_radar").off();
        let j = 1;
        const elements = [];
        for (const joueur in this.#joueurs) {
            elements.push({ nom: joueur, obj: this.#joueurs[joueur], ordreRadar: await this.#joueurs[joueur].lire('Ordre Radar') });
        }
        for (const alliance in this.#alliances) {
            elements.push({ nom: alliance, obj: this.#alliances[alliance], ordreRadar: this.#alliances[alliance].ordreRadar });
        }

        elements.sort((a, b) => (a.ordreRadar || 0) - (b.ordreRadar || 0));

        for (const el of elements) {
            await el.obj.getLigneRadar(this, "#o_radar", j++);
        }
        return this;
    }
});
