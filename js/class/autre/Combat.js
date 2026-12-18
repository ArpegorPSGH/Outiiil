/*
 * Combat.js
 * Hraesvelg
 **********************************************************************/

/**
 * Classe de fonction pour l'analyse d'un rapport de combat (RC).
 * Fournit l'analyse d'un RC Fourmizzz, la simulation de combats et la génération de rapports HTML.
 *
 * @class Combat
 */
Utils.register(class Combat {
    /**
     * Construit un analyseur de rapport de combat à partir des données fournies.
     * @param {Object} parametres - Données du rapport (id, RC, lieu, dateHeure, pointDeVue, attaquant, defenseur).
     */
    constructor(parametres = {}) {
        /**
         * Identifiant du RC dans la messagerie, sinon un datetime pour l'analyse dans la boite ou la simulation.
         * @type {Integer}
         */
        this._id = parametres["id"] || -1;
        /**
         * Texte correspondant au RC pour l'analyse.
         * @type {String}
         */
        this._rc = parametres["RC"] || "";
        /**
         * Lieu du combat (0 terrain, 1 fourmilière, 2 loge).
         * @type {Integer}
         */
        this._lieu = parametres["lieu"] || 0;
        /**
         * Date et heure du RC, uniquement pour l'analyse dans la messagerie.
         * @type {Integer}
         */
        this._dateHeure = parametres["dateHeure"] || -1;
        /**
         * 0 si on est attaquant, 1 si on est defenseur.
         * @type {Integer}
         */
        this._pointDeVue = parametres["pointDeVue"] || 0;
        /**
         * Attaquant dans le combat.
         * @type {Joueur}
         */
        this._attaquant = new Joueur(null, { donneesInitiales: { Pseudo: "Attaquant" } });
        /**
         * Solutions de bonus de lieu pouvant être calculées pour l'analyse.
         * @type {Array}
         */
        this._attaquantBonusLieu = new Array();
        /**
         * Armée du joueur 1 (vous) avant combat.
         * @type {Armee}
         */
        this._armeeAv = parametres["attaquant"] || new Armee();
        /**
         * Armée du joueur 1 après combat.
         * @type {Armee}
         */
        this._armeePe = null;
        /**
         * Armée du joueur 1 après combat, avec XP.
         * @type {Armee}
         */
        this._armeeAp = null;
        /**
         * Defenseur dans le combat.
         * @type {Joueur}
         */
        this._defenseur = new Joueur(null, { donneesInitiales: { Pseudo: "Défenseur" } });
        /**
         * Solutions de bonus de lieu pouvant être calculées pour la défense.
         * @type {Array}
         */
        this._defenseurBonusLieu = new Array();
        /**
         * Indices des unités dont le temps de pont est proche de 0 ou de 60.
         * @type {Array}
         */
        this._defenseurTDP = new Array();
        /**
         * Armée du joueur 2 (ennemi) avant combat.
         * @type {Armee}
         */
        this._armeeEnnemieAv = parametres["defenseur"] || new Armee();
        /**
         * Armée du joueur 2 après combat.
         * @type {Armee}
         */
        this._armeeEnnemieAp = null;
        /**
         * Détails des tours de combat.
         * @type {Array}
         */
        this._tour = new Array();
    }
    /**
     * Retourne le lieu du combat.
     * @returns {Integer} Le lieu du combat (0 terrain, 1 fourmilière, 2 loge).
     */
    get lieu() {
        return this._lieu;
    }
    /**
     * Définit le lieu du combat.
     * @param {Integer} newLieu - Nouveau lieu (0 terrain, 1 fourmilière, 2 loge).
     */
    set lieu(newLieu) {
        this._lieu = newLieu;
    }
    /**
     * Retourne la position (point de vue) du combat.
     * @returns {Integer} 0 si on est attaquant, 1 si on est defenseur.
     */
    get position() {
        return this._pointDeVue;
    }
    /**
     * Définit la position (point de vue) du combat.
     * @param {Integer} newPosition - Nouvelle position (0 attaquant, 1 defenseur).
     */
    set position(newPosition) {
        this._pointDeVue = newPosition;
    }
    /**
     * Retourne l'attaquant du combat.
     * @returns {Joueur} L'attaquant du combat.
     */
    get attaquant() {
        return this._attaquant;
    }
    /**
     * Définit l'attaquant du combat.
     * @param {Joueur} newJoueur - Nouvel attaquant.
     */
    set attaquant(newJoueur) {
        this._attaquant = newJoueur;
    }
    /**
     * Retourne le defenseur du combat.
     * @returns {Joueur} Le defenseur du combat.
     */
    get defenseur() {
        return this._defenseur;
    }
    /**
     * Définit le defenseur du combat.
     * @param {Joueur} newDefenseur - Nouvel defenseur.
     */
    set defenseur(newDefenseur) {
        this._defenseur = newDefenseur;
    }
    /**
     * Retourne l'armée du joueur 1 (vous) avant combat.
     * @returns {Armee} L'armée du joueur 1 avant combat.
     */
    get armee1() {
        return this._armeeAv;
    }
    /**
     * Définit l'armée du joueur 1 (vous) avant combat.
     * @param {Armee} newArmee - Nouvelle armée.
     */
    set armee1(newArmee) {
        this._armeeAv = newArmee;
    }
    /**
     * Retourne l'armée du joueur 1 après combat, avec XP.
     * @returns {Armee} L'armée du joueur 1 après combat, avec XP.
     */
    get armee1Ap() {
        return this._armeeAp;
    }
    /**
     * Définit l'armée du joueur 1 après combat, avec XP.
     * @param {Armee} newArmee - Nouvelle armée.
     */
    set armee1Ap(newArmee) {
        this._armeeAp = newArmee;
    }
    /**
     * Retourne l'armée du joueur 2 (ennemi) avant combat.
     * @returns {Armee} L'armée du joueur 2 avant combat.
     */
    get armee2() {
        return this._armeeEnnemieAv;
    }
    /**
     * Définit l'armée du joueur 2 (ennemi) avant combat.
     * @param {Armee} newArmee - Nouvelle armée.
     */
    set armee2(newArmee) {
        this._armeeEnnemieAv = newArmee;
    }
    /**
     * Retourne l'armée du joueur 2 après combat.
     * @returns {Armee} L'armée du joueur 2 après combat.
     */
    get armee2Ap() {
        return this._armeeEnnemieAp;
    }
    /**
     * Définit l'armée du joueur 2 après combat.
     * @param {Armee} newArmee - Nouvelle armée.
     */
    set armee2Ap(newArmee) {
        this._armeeEnnemieAp = newArmee;
    }
    /**
     * Retourne les solutions de bonus de lieu de l'attaquant.
     * @returns {Array} Les solutions de bonus de lieu.
     */
    get bonusAttaquant() {
        return this._attaquantBonusLieu;
    }
    /**
     * Définit les solutions de bonus de lieu de l'attaquant.
     * @param {Array} newBonus - Nouvelle liste de solutions.
     */
    set bonusAttaquant(newBonus) {
        this._attaquantBonusLieu = newBonus;
    }
    /**
     * Retourne les solutions de bonus de lieu de la défense.
     * @returns {Array} Les solutions de bonus de lieu.
     */
    get bonusDefenseur() {
        return this._defenseurBonusLieu;
    }
    /**
     * Définit les solutions de bonus de lieu de la défense.
     * @param {Array} newBonus - Nouvelle liste de solutions.
     */
    set bonusDefenseur(newBonus) {
        this._defenseurBonusLieu = newBonus;
    }
    /**
     * Calcule le niveau d'armes en fonction des dégâts.
     * @private
     * @param {Integer} base - Base d'armes.
     * @param {Integer} bonus - Bonus d'armes.
     * @returns {Integer} Le niveau d'armes.
     */
    #calculerArmes(base, bonus) {
        return Math.round(bonus / base * 10);
    }
    /**
     * Calcule le niveau de bouclier.
     * @private
     * @param {Integer} degat - Dégâts infligés.
     * @param {Armee} armee1 - Armée de référence.
     * @param {Armee} armee2 - Armée de référence.
     * @returns {Integer} Le niveau de bouclier.
     */
    #calculerBouclier(degat, armee1, armee2) {
        let viePerdue = armee1.getBaseVie() - armee2.getBaseVie();
        return viePerdue ? Math.round(((degat - viePerdue) / viePerdue) * 10) : -1;
    }
    /**
     * Calcule les solutions de bouclier selon le lieu.
     * @private
     * @param {Integer} lieu - Lieu (0 terrain, 1 fourmilière, 2 loge).
     * @param {Integer} degat - Dégâts infligés.
     * @param {Armee} armee1 - Armée de référence.
     * @param {Armee} armee2 - Armée de référence.
     * @param {Integer} armes - Nombre d'armes.
     * @returns {Array} Les solutions possibles sous forme "bouclier/niveau".
     */
    #calculerBouclierLieu(lieu, degat, armee1, armee2, armes) {
        let solution = new Array(), viePerdue = armee1.getBaseVie() - armee2.getBaseVie(), tmpLieu = -1;
        switch (lieu) {
            case 1:
                for (let bouclier = armes - 3; bouclier <= armes + 2; bouclier++) {
                    tmpLieu = (((degat - viePerdue) / viePerdue) * 20 - 2) - (2 * bouclier);
                    if (tmpLieu <= 45 && tmpLieu >= 0)
                        solution.push(bouclier + '/' + Math.round(tmpLieu));
                }
                break;
            case 2:
                for (let bouclier = armes - 3; bouclier <= armes + 2; bouclier++) {
                    tmpLieu = (((degat - viePerdue) / viePerdue) * 20 / 3 - 2) - (2 * bouclier / 3);
                    if (Math.abs(tmpLieu - Math.round(tmpLieu)) < 0.2 && tmpLieu <= 45 && tmpLieu >= 0)
                        solution.push(bouclier + '/' + Math.round(tmpLieu));
                }
                break;
            default:
                break;
        }
        return solution;
    }
    /**
     * Calcule les indices des unités dont le temps de pont est proche de 0 ou de 60.
     * @private
     * @param {Armee} armee - Armée analysée.
     * @returns {Array} Les indices des unités avec tempéraments de pont.
     */
    #calculerTDP(armee) {
        let tmpTDP = new Array();
        for (let i = 0; i < 140; i++) {
            let tempsPonte = armee.getTemps(i) % 60;
            // si le nombre est trés proche de 60 ou de 0
            if (Math.abs(tempsPonte - 60) < 0.01 || tempsPonte < 0.01)
                tmpTDP.push(i);
        }
        return tmpTDP;
    }
    /**
     * Analyse un rapport de combat sous forme de chaîne.
     * @async
     * @returns {Promise<boolean>} Vrai si le RC contient bien les mots-clés attendus.
     */
    async analyse() {
        let motCle = new Array("Troupes en défense : ", "Troupes en attaque : ", "Vous infligez", "ennemie inflige", "et en tue", "et tuez", "dégâts");
        // si le RC contient bien les mots clés
        if (motCle.some((substring) => { return this._rc.includes(substring); })) {
            let tmpPseudo = new Array();
            // recup du lieu
            this._lieu = this._rc.includes("Loge") ? 2 : (this._rc.includes("fourmilière") ? 1 : 0);
            await this._attaquant.ecrire('Pseudo', "Vous");
            // Récuperation des armées si on nous attaque on est en défense
            if (this._rc.includes("attaque votre") || this._rc.includes("attaque une de vos colonies")) {
                this._pointDeVue = 1;
                this._armeeAv.parseArmee(this._rc.split("Troupes en défense : ")[1].split(".")[0]);
                this._armeeEnnemieAv.parseArmee(this._rc.split("Troupes en attaque : ")[1].split(".")[0]);
                tmpPseudo = this._rc.split(" attaque")[0].split(" ");
                await this._defenseur.ecrire('Pseudo', tmpPseudo.length > 1 ? tmpPseudo[tmpPseudo.length - 1] : tmpPseudo[0]);
            } else { // sinon en attaque
                this._armeeAv.parseArmee(this._rc.split("Troupes en attaque : ")[1].split(".")[0]);
                this._armeeEnnemieAv.parseArmee(this._rc.split("Troupes en défense : ")[1].split(".")[0]);
                // attaque attaque sur colonisateur
                if (this._rc.includes("mais une armée d'occupation est déjà présente")) {
                    await this._defenseur.ecrire('Pseudo', this._rc.split("e de ")[1].split(",")[0]);
                    // attaque normale
                } else if (this._rc.includes("Vous attaquez l")) {
                    await this._defenseur.ecrire('Pseudo', this._rc.split("e de ")[1].split("\nTroupes")[0]);
                    this._defenseurTDP = this.#calculerTDP(this._armeeEnnemieAv);
                    // rebellion
                } else {
                    await this._defenseur.ecrire('Pseudo', this._rc.split("contre ")[1].split("\nTroupes")[0]);
                }
            }
            let recherchesAttaquant = await this._attaquant.lire('Niveaux Recherches');
            let recherchesDefenseur = await this._defenseur.lire('Niveaux Recherches');
            // On calcule l'armée du joueur 1 en sortie
            this._armeePe = this.#retirerPerte(this._armeeAv, "et en tue");
            this._armeeAp = this.#ajouterXP(this._armeePe);
            // On calcule l'armée du joueur 2 en sortie
            this._armeeEnnemieAp = this.#retirerPerte(this._armeeEnnemieAv, "et tuez");
            // Calcule du niveau d'arme du "Vous"
            if (this._pointDeVue == 1) {
                let tmp1 = this._rc.split("Vous infligez")[1].split("dégâts")[0], base1 = parseInt(tmp1.split("(")[0].replace(/ /g, "")), bonus1 = parseInt(tmp1.split("+")[1].split(")")[0].replace(/ /g, ""));
                recherchesDefenseur[2] = this.#calculerArmes(base1, bonus1);
                // Calcule du niveau d'arme de "l'ennemie"
                let tmp2 = this._rc.split("ennemie inflige")[1].split("dégâts")[0], base2 = parseInt(tmp2.split("(")[0].replace(/ /g, "")), bonus2 = parseInt(tmp2.split("+")[1].split(")")[0].replace(/ /g, ""));
                recherchesAttaquant[2] = this.#calculerArmes(base2, bonus2);
                // On peut calculer le bouclier du joueur 2 ("ennemie") si on n'est pas en OS ou qu'on à perdu
                if (this._rc.split("et tuez").length > 2 || this._rc.indexOf("Vous avez gagné") == -1) {
                    if (this._rc.includes("attaque votre") || this._lieu == LIEU.TERRAIN)
                        recherchesAttaquant[1] = this.#calculerBouclier(base1 + bonus1, this._armeeEnnemieAv, this.#retirerPerte(this._armeeEnnemieAv, "et tuez", 2));
                    else
                        this._attaquantBonusLieu = this.#calculerBouclierLieu(this._lieu, base1 + bonus1, this._armeeEnnemieAv, this.#retirerPerte(this._armeeEnnemieAv, "et tuez", 2), recherchesDefenseur[2]);
                }
                // On peut calculer le bouclier du joueur 1 ("vous") si on n'est pas en OS ou qu'on à gagner
                if (this._rc.split("et en tue").length > 2 || this._rc.includes("Vous avez gagné")) {
                    if (!this._rc.includes("attaque votre") || this._lieu == LIEU.TERRAIN)
                        recherchesDefenseur[1] = this.#calculerBouclier(base2 + bonus2, this._armeeAv, this.#retirerPerte(this._armeeAv, "et en tue", 2));
                    else
                        this._defenseurBonusLieu = this.#calculerBouclierLieu(this._lieu, base2 + bonus2, this._armeeAv, this.#retirerPerte(this._armeeAv, "et en tue", 2), recherchesAttaquant[2]);
                }
            } else {
                let tmp1 = this._rc.split("Vous infligez")[1].split("dégâts")[0], base1 = parseInt(tmp1.split("(")[0].replace(/ /g, "")), bonus1 = parseInt(tmp1.split("+")[1].split(")")[0].replace(/ /g, ""));
                recherchesAttaquant[2] = this.#calculerArmes(base1, bonus1);
                // Calcule du niveau d'arme de "l'ennemie"
                let tmp2 = this._rc.split("ennemie inflige")[1].split("dégâts")[0], base2 = parseInt(tmp2.split("(")[0].replace(/ /g, "")), bonus2 = parseInt(tmp2.split("+")[1].split(")")[0].replace(/ /g, ""));
                recherchesDefenseur[2] = this.#calculerArmes(base2, bonus2);
                // On peut calculer le bouclier du joueur 2 ("ennemie") si on n'est pas en OS ou qu'on à perdu
                if (this._rc.split("et tuez").length > 2 || this._rc.indexOf("Vous avez gagné") == -1) {
                    if (this._rc.includes("attaque votre") || this._lieu == LIEU.TERRAIN)
                        recherchesDefenseur[1] = this.#calculerBouclier(base1 + bonus1, this._armeeEnnemieAv, this.#retirerPerte(this._armeeEnnemieAv, "et tuez", 2));
                    else
                        this._defenseurBonusLieu = this.#calculerBouclierLieu(this._lieu, base1 + bonus1, this._armeeEnnemieAv, this.#retirerPerte(this._armeeEnnemieAv, "et tuez", 2), recherchesDefenseur[2]);
                }
                // On peut calculer le bouclier du joueur 1 ("vous") si on n'est pas en OS ou qu'on à gagner
                if (this._rc.split("et en tue").length > 2 || this._rc.includes("Vous avez gagné")) {
                    if (!this._rc.includes("attaque votre") || this._lieu == LIEU.TERRAIN)
                        recherchesAttaquant[1] = this.#calculerBouclier(base2 + bonus2, this._armeeAv, this.#retirerPerte(this._armeeAv, "et en tue", 2));
                    else
                        this._attaquantBonusLieu = this.#calculerBouclierLieu(this._lieu, base2 + bonus2, this._armeeAv, this.#retirerPerte(this._armeeAv, "et en tue", 2), recherchesAttaquant[2]);
                }
            }
            return true;
        }
        return false;
    }
    /**
     * Retire d'une armée les unités perdues selon le rapport.
     * @private
     * @param {Armee} armee - Armée d'origine.
     * @param {String} separateur - Séparateur de texte du rapport.
     * @param {Integer} [nbTour=100000] - Nombre de tours de pertes à traiter.
     * @returns {Armee} L'armée avec les unités retirées.
     */
    #retirerPerte(armee, separateur, nbTour = 100000) {
        let res = new Armee(), total = 0;
        res.unite = armee.unite.slice(0);
        // Si le rc à plusieurs tours on additionne d'abord les pertes.
        for (let i = 1, tmp = this._rc.split(separateur); i < Math.min(tmp.length, nbTour); total += parseInt(tmp[i++].split('.')[0].replace(/ /g, '')));
        // Tant que le total n'est pas 0 on retire les unités
        return res.#retirerPerte(total);
    }
    /**
     * Ajoute l'expérience des unités du rapport à l'armée.
     * @private
     * @param {Armee} armee - Armée d'origine.
     * @returns {Armee} L'armée avec les XP ajoutés.
     */
    #ajouterXP(armee) {
        let res = new Armee();
        res.unite = armee.unite.slice(0);
        let tableXP = [-1, 2, 3, -1, 5, 10, 7, -1, 9, -1, -1, 12, -1, 14, -1];
        // Pour chaques types d'unités qui ont XP.
        for (let i = 1, tmp = this._rc.split("- "); i < tmp.length; i++) {
            let uniteXP = NOM_UNITE.indexOf(tmp[i].replace(/[0-9]/g, '').split("sont")[0].replace(/s /g, ' ').trim()), qteXP = parseInt(tmp[i].replace(/ /g, ''));
            if (uniteXP > 0) {
                res.unite[uniteXP] -= qteXP;
                res.unite[tableXP[uniteXP]] += qteXP;
            }
        }
        return res;
    }
    /**
     * Génère le HTML de l'analyse du rapport de combat pour la messagerie.
     * @async
     * @returns {Promise<String>} Le HTML de l'analyse.
     */
    async toHTMLMessagerie() {
        let bonusEnnemie = "";
        let recherchesAttaquant = await this._attaquant.lire('Niveaux Recherches');
        let recherchesDefenseur = await this._defenseur.lire('Niveaux Recherches');
        if (this._pointDeVue == 1)
            bonusEnnemie = `${this._attaquantBonusLieu.length ? "Bouclier (/ " + LIBELLE_LIEU[this._lieu] + ") : " + this._attaquantBonusLieu.join(" - ") + " | " : (recherchesAttaquant[1] != -1 ? "Bouclier : " + recherchesAttaquant[1] + " | " : "")}Armes : ${recherchesAttaquant[2]}`;
        else
            bonusEnnemie = `${this._defenseurBonusLieu.length ? "Bouclier (/ " + LIBELLE_LIEU[this._lieu] + ") : " + this._defenseurBonusLieu.join(" - ") + " | " : (recherchesDefenseur[1] != -1 ? "Bouclier : " + recherchesDefenseur[1] + " | " : "")}Armes : ${recherchesDefenseur[2]}`;
        let html = `<p class='small'>HoF : <span id="temps_hof_total_${this._id}">${Utils.intToTime((this._armeeAv.getTemps(0) - this._armeePe.getTemps(0)) + (this._armeeEnnemieAv.getTemps(0) - this._armeeEnnemieAp.getTemps(0)))}</span><br/>Ennemie : <span id="temps_hof_ennemie_${this._id}">${Utils.intToTime(this._armeeEnnemieAv.getTemps(0) - this._armeeEnnemieAp.getTemps(0))}</span> - Vous : <span id="temps_hof_vous_${this._id}">${Utils.intToTime(this._armeeAv.getTemps(0) - this._armeePe.getTemps(0))}</span></p>
            <span style='text-decoration:underline;' class='gras'>Niveau(x)</span><br/>
            <p id="bonus_ennemie_${this._id}">${bonusEnnemie}`;
        if (this._armeeAv.getSommeUnite() < 1000 || this._armeeEnnemieAv.getSommeUnite() < 1000)
            html += ` <img src='images/attention.gif' alt='attention' title='les unités sont peut être insuffisantes pour être sur' class='o_vAlign'/> `;
        html += `</p>`;
        // Affichage des TDP possibles
        if (this._defenseurTDP.length) {
            html += `<table class='o_tabTDP centre' cellspacing="0"><tr class="gras"><td>TDP</td><td>Temps ponte</td><td>Heure de départ</td></tr>`;
            for (let i = 0; i < this._defenseurTDP.length; i++) {
                let tempsPonte = Math.round(this._armeeEnnemieAv.getTemps(this._defenseurTDP[i]));
                html += `<tr><td>${this._defenseurTDP[i]}</td><td class="right">${Utils.intToTime(tempsPonte)}</td><td>${moment(this._dateHeure, "D[/]M[/]YY[ à ]HH[h]mm").subtract(tempsPonte, 's').format("D MMM YYYY à HH[h]mm")}</td></tr>`;
            }
            html += `</table><br/>`;
        }
        let recherches = await monProfilJoueur.lire('Niveaux Recherches');
        // Affichage des infos sur l'armée restante de l'ennemie
        if (this._armeeEnnemieAp.getSommeUnite()) {
            html += `<span style='text-decoration:underline;' class='gras'>Armee (après combat, sans XP)</span><br/><table class='o_tabAnalyse' cellspacing='0'>
				<tr><td><img width='35' src='images/icone/icone_ouvriere.png' alt='nb_unite' class='o_vAlign'/></td><td class='right'>${numeral(this._armeeEnnemieAp.getSommeUnite()).format()}</td>
				<td class='right' style='width:30px;'>${IMG_VIE}</td><td class='right'>${numeral(this._armeeEnnemieAp.getBaseVie()).format()} (HB)</td>`;
            if (recherchesDefenseur[1] != -1)
                html += `<td class='right'>${numeral(this._armeeEnnemieAp.getTotalVie(recherchesDefenseur[1])).format()} (AB)<img src='images/attention.gif' alt='attention' title='Vie sans le bonus lieu !' class='o_vAlign'/></td></tr>`;
            else if (this._defenseurBonusLieu.length)
                html += `<td class='right'>${numeral(this._armeeEnnemieAp.getTotalVie(parseInt(this._defenseurBonusLieu[0].split("/")[0]), this._lieu, parseInt(this._defenseurBonusLieu[0].split("/")[1]))).format()} (AB) <img src='images/attention.gif' alt='attention' title='vie en ${LIBELLE_LIEU[this._lieu]}' class='o_vAlign'/></td></tr>`;
            else
                html += `<td></td></tr>`;
            html += `<tr><td><img width='18' height='18' src='images/icone/horloge.png' class='o_vAlign'/></td><td class='right'>${Utils.intToTime(this._armeeEnnemieAp.getTemps(0))}</td>
                <td class='right' style='width:30px;'>${IMG_ATT}</td><td class='right'>${numeral(this._armeeEnnemieAp.getBaseAtt()).format()} (HB)</td><td class='right'>${numeral(this._armeeEnnemieAp.getTotalAtt(recherchesDefenseur[2])).format()} (AB)</td></tr>
				<tr><td>Perte JSN 10%</td><td class='right'>${numeral(Math.round(this._armeeEnnemieAp.getTotalDef(recherchesDefenseur[2]) / 10 / (8 + 8 * recherches[1] / 10))).format()} <img src='images/attention.gif' alt='attention' title='Avec votre bonus Bouclier de : ${recherches[1]}' class='o_vAlign'/></td>
				<td class='right' style='width:30px;'>${IMG_DEF}</td><td class='right'>${numeral(this._armeeEnnemieAp.getBaseDef()).format()} (HB)</td><td class='right'>${numeral(this._armeeEnnemieAp.getTotalDef(recherchesDefenseur[2])).format()} (AB)</td></tr>
				</table><br/>`;
        }
        // Affichage des infos sur "votre" armée avec l'XP
        if (this._armeePe.getSommeUnite()) {
            let nbUnite = this._armeeAp.getSommeUnite() - this._armeeAv.getSommeUnite(),
                attHB = this._armeeAp.getBaseAtt() - this._armeeAv.getBaseAtt(),
                defHB = this._armeeAp.getBaseDef() - this._armeeAv.getBaseDef(),
                vieHB = this._armeeAp.getBaseVie() - this._armeeAv.getBaseVie();
            html += `<span style='text-decoration:underline;' class='gras'>Bilan après combat</span><br/><table class='o_tabAnalyse right' cellspacing='0'>
				<tr><td><img width='35' src='images/icone/icone_ouvriere.png' alt='nb_unite' class='o_vAlign'/></td><td colspan='2' style='padding-left:10px'>${numeral(nbUnite).format()}</td><td style='padding-left:10px'>${(nbUnite * 100 / this._armeeAv.getSommeUnite()).toFixed(2)}%</td></tr>
				<tr><td>${IMG_VIE}</td><td class='right'>${(vieHB > 0 ? '+' : '') + numeral(vieHB).format()}(HB)</td><td class='right'>${(vieHB > 0 ? '+' : '') + numeral(this._armeeAp.getTotalVie(recherches[1]) - this._armeeAv.getTotalVie(recherches[1])).format()}(AB)</td><td style='padding-left:10px'>${(vieHB > 0 ? '+' : '') + (vieHB * 100 / this._armeeAv.getBaseVie()).toFixed(2)}%</td></tr>
				<tr><td>${IMG_ATT}</td><td style='padding-left:10px' class='right'>${(attHB > 0 ? '+' : '') + numeral(attHB).format()}(HB)</td><td style='padding-left:10px' class='right'>${(attHB > 0 ? '+' : '') + numeral(this._armeeAp.getTotalAtt(recherches[2]) - this._armeeAv.getTotalAtt(recherches[2])).format()}(AB)</td><td style='padding-left:10px'>${(attHB > 0 ? '+' : '') + (attHB * 100 / this._armeeAv.getBaseAtt()).toFixed(2)}%</td></tr>
				<tr><td>${IMG_DEF}</td><td class='right'>${(defHB > 0 ? '+' : '') + numeral(defHB).format()}(HB)</td><td class='right'>${(defHB > 0 ? '+' : '') + numeral(this._armeeAp.getTotalDef(recherches[2]) - this._armeeAv.getTotalDef(recherches[2])).format()}(AB)</td></td><td style='padding-left:10px'>${(defHB > 0 ? '+' : '') + (defHB * 100 / this._armeeAv.getBaseDef()).toFixed(2)}%</td></tr>
				</table><br/>`;
        }
        html += "</div>";
        return html;
    }
    /**
     * Génère le HTML du rapport de combat pour une boîte.
     * @async
     * @returns {Promise<String>} Le HTML du rapport.
     */
    async toHTMLBoite() {
        let bonusAtt = "", bonusDef = "";
        let recherchesAttaquant = await this._attaquant.lire('Niveaux Recherches');
        let recherchesDefenseur = await this._defenseur.lire('Niveaux Recherches');
        if (this._pointDeVue == 0) {
            bonusAtt = `${(this._attaquantBonusLieu.length ? this._attaquantBonusLieu.join(" - ") : (recherchesAttaquant[1] != -1 ? recherchesAttaquant[1] : "N/A"))}`;
            bonusDef = `${(this._defenseurBonusLieu.length ? this._defenseurBonusLieu.join(" - ") : (recherchesDefenseur[1] != -1 ? recherchesDefenseur[1] : "N/A"))}`;
        } else {
            bonusAtt = `${(this._defenseurBonusLieu.length ? this._defenseurBonusLieu.join(" - ") : (recherchesDefenseur[1] != -1 ? recherchesDefenseur[1] : "N/A"))}`;
            bonusDef = `${(this._attaquantBonusLieu.length ? this._attaquantBonusLieu.join(" - ") : (recherchesAttaquant[1] != -1 ? recherchesAttaquant[1] : "N/A"))}`;
        }
        let html = `<tr class='gras'><td></td><td style='width:38%'>${await this._attaquant.lire('Pseudo')}</td><td style='width:38%'>${await this._defenseur.getLienFourmizzz()}</td></tr>
			<tr><td>Bouclier (/ ${LIBELLE_LIEU[this._lieu]})</td><td>${bonusAtt}</td><td>${bonusDef}</td></tr>
			<tr><td>Armes</td><td>${this._pointDeVue == 0 ? recherchesAttaquant[2] : recherchesDefenseur[2]}</td><td>${this._pointDeVue == 0 ? recherchesDefenseur[2] : recherchesAttaquant[2]}</td></tr>
			<tr><td></td><td colspan='2' class='gras'>Bilan unités</td></tr>`;
        for (let i = 0; i < 15; i++) {
            if (this._armeeAv.unite[i] || this._armeeEnnemieAv.unite[i] || this._armeeAp.unite[i]) {
                let diff1 = this._armeeAp.unite[i] - this._armeeAv.unite[i];
                html += `<tr><td>${NOM_UNITE[i]}</td><td>${numeral(this._armeeAp.unite[i]).format()} (${(diff1 > 0 ? "+" : "") + numeral(diff1).format()})</td><td>${numeral(this._armeeEnnemieAp.unite[i]).format()} (${numeral(this._armeeEnnemieAp.unite[i] - this._armeeEnnemieAv.unite[i]).format()})</td></tr>`;
            }
        }
        html += `<tr><td></td><td colspan='2' class='gras'>Bilan Perte</td></tr>
			<tr><td><img width='35' class='o_vAlign' src='images/icone/icone_ouvriere.png' alt='nb_unite'/></td><td>${numeral(this._armeePe.getSommeUnite()).format()} (${numeral(this._armeePe.getSommeUnite() - this._armeeAv.getSommeUnite()).format()})</td><td>${numeral(this._armeeEnnemieAp.getSommeUnite()).format()} (${numeral(this._armeeEnnemieAp.getSommeUnite() - this._armeeEnnemieAv.getSommeUnite()).format()})</td></tr>
			<tr><td>${IMG_VIE}</td><td>${numeral(this._armeePe.getBaseVie()).format()} (${numeral(this._armeePe.getBaseVie() - this._armeeAv.getBaseVie()).format()})</td><td>${numeral(this._armeeEnnemieAp.getBaseVie()).format()} (${numeral(this._armeeEnnemieAp.getBaseVie() - this._armeeEnnemieAv.getBaseVie()).format()})</td></tr>
			<tr><td>${IMG_ATT}</td><td>${numeral(this._armeePe.getBaseAtt()).format()} (${numeral(this._armeePe.getBaseAtt() - this._armeeAv.getBaseAtt()).format()})</td><td>${numeral(this._armeeEnnemieAp.getBaseAtt()).format()} (${numeral(this._armeeEnnemieAp.getBaseAtt() - this._armeeEnnemieAv.getBaseAtt()).format()})</td></tr>
			<tr><td>${IMG_DEF}</td><td>${numeral(this._armeePe.getBaseDef()).format()} (${numeral(this._armeePe.getBaseDef() - this._armeeAv.getBaseDef()).format()})</td><td>${numeral(this._armeeEnnemieAp.getBaseDef()).format()} (${numeral(this._armeeEnnemieAp.getBaseDef() - this._armeeEnnemieAv.getBaseDef()).format()})</td></tr>
			<tr><td><img width='18' class='o_vAlign' src='images/icone/horloge.png'/></td><td>${Utils.intToTime(this._armeeAv.getTemps(0) - this._armeePe.getTemps(0))}</td><td>${Utils.intToTime(this._armeeEnnemieAv.getTemps(0) - this._armeeEnnemieAp.getTemps(0))}</td></tr>
			<tr><td>Temps HOF</td><td colspan='2'>${Utils.intToTime((this._armeeAv.getTemps(0) - this._armeePe.getTemps(0)) + (this._armeeEnnemieAv.getTemps(0) - this._armeeEnnemieAp.getTemps(0)))}</td></tr>`;
        if (this._armeePe.getBaseAtt() != this._armeeAp.getBaseAtt()) {
            let diff1 = this._armeeAp.getBaseVie() - this._armeeAv.getBaseVie(), diff2 = this._armeeAp.getBaseAtt() - this._armeeAv.getBaseAtt(), diff3 = this._armeeAp.getBaseDef() - this._armeeAv.getBaseDef();
            html += `<tr><td colspan='3' class='gras'>Bilan XP</td></tr>
				<tr><td colspan='3'>${IMG_VIE} ${(diff1 > 0 ? "+" : "") + numeral(diff1).format()}</td></tr>
				<tr><td colspan='3'>${IMG_ATT} ${(diff2 > 0 ? "+" : "") + numeral(diff2).format()}</td></tr>
				<tr><td colspan='3'>${IMG_DEF} ${(diff3 > 0 ? "+" : "") + numeral(diff3).format()}</td></tr>`;
        }
        return html;
    }
    /**
     * Simule un combat.
     * @async
     * @returns {Promise<Combat>} Cette instance, avec les armées après combat.
     */
    async simuler() {
        let recherchesAttaquant = await this._attaquant.lire('Niveaux Recherches');
        let recherchesDefenseur = await this._defenseur.lire('Niveaux Recherches');
        let constructionsDefenseur = await this._defenseur.lire('Niveaux Constructions');
        let baseDegatAtt = 0, bonusDegatAtt = 0, baseDegatDef = 0, bonusDegatDef = 0, retourVieTmp = null, armeeAttTmp = null, armeeDefTmp = null;
        // initialisation des armées pour le combat
        this._armeeAp = new Armee();
        this._armeeAp.unite = this._armeeAv.unite.slice(0);
        this._armeeEnnemieAp = new Armee();
        this._armeeEnnemieAp.unite = this._armeeEnnemieAv.unite.slice(0);
        // variable de vie du combat
        let vieAttaquant = new Array(15).fill(0), vieDefenseur = new Array(15).fill(0);
        this._armeeAv.unite.forEach((elt, i) => { vieAttaquant[i] = this.#calculerVieUnite(elt, i, recherchesAttaquant[1], 0, 0); });
        this._armeeEnnemieAv.unite.forEach((elt, i) => { vieDefenseur[i] = this.#calculerVieUnite(elt, i, recherchesDefenseur[1], this._lieu, this._lieu == LIEU.TERRAIN ? 0 : (this._lieu == LIEU.DOME ? constructionsDefenseur[9] : constructionsDefenseur[10])); });
        // on repique à 10% si l'attaque est strictement supérieur à la vie en def
        let replique = this.#calculerReplique(this._armeeAv.getTotalAtt(recherchesAttaquant[2]), vieDefenseur);
        // tant qu'il rete de la vie sur la defense ou l'attaque on enchaine les tours
        while (vieAttaquant.reduce((acc, val) => { return acc + val; }, 0) > 0 && vieDefenseur.reduce((acc, val) => { return acc + val; }, 0) > 0) {
            baseDegatAtt = recherchesAttaquant[2] ? this._armeeAp.getBaseAtt() : Math.ceil(this._armeeAp.getBaseAtt());
            bonusDegatAtt = baseDegatAtt * recherchesAttaquant[2] / 10;
            // le defenseur replique à 10% si l'attauant inglige suffisament de degat
            baseDegatDef = recherchesDefenseur[2] ? this._armeeEnnemieAp.getBaseDef() * replique : Math.ceil(this._armeeEnnemieAp.getBaseDef() * replique);
            bonusDegatDef = baseDegatDef * recherchesDefenseur[2] / 10;
            // l'attaquant inflige les degats en premier, on calcule l'armée aprés les degats et on met à jour la vie restante
            retourVieTmp = this.#retirerVie(this._armeeEnnemieAp, vieDefenseur, baseDegatAtt + bonusDegatAtt);
            armeeDefTmp = retourVieTmp.armeeFinale;
            vieDefenseur = retourVieTmp.vieFinale;
            // le defenseur inflige les degats on calcule l'armée de l'attaquant puis on met a jour sa vie restante
            retourVieTmp = this.#retirerVie(this._armeeAp, vieAttaquant, baseDegatDef + bonusDegatDef);
            armeeAttTmp = retourVieTmp.armeeFinale;
            vieAttaquant = retourVieTmp.vieFinale;
            // ajoute des infos sur le tour pour le rapport
            this._tour.push([Math.ceil(baseDegatAtt), Math.ceil(bonusDegatAtt), this._armeeEnnemieAp.getSommeUnite() - armeeDefTmp.getSommeUnite(), Math.ceil(baseDegatDef), Math.ceil(bonusDegatDef), this._armeeAp.getSommeUnite() - armeeAttTmp.getSommeUnite()]);
            // mise à jour des armées finales
            this._armeeAp = armeeAttTmp;
            this._armeeEnnemieAp = armeeDefTmp;
        }
        // le combat est terminé on remet le nombre d'unité sous forme d'entier
        for (let i = 0; i < 15; i++) {
            this._armeeAp.unite[i] = Math.ceil(this._armeeAp.unite[i]);
            this._armeeEnnemieAp.unite[i] = Math.ceil(this._armeeEnnemieAp.unite[i]);
        }
        //alert(this.#calculeUniteXP(this._armeeAp, this.#calculeRatioXPAttaquant()).unite);
        return this;
    }
    /**
     * Calcule le pourcentage de réplique du défenseur.
     * @private
     * @param {Integer} pointAtt - Points d'attaque de l'attaquant.
     * @param {Array} pointVie - Vies restantes par unité du défenseur.
     * @returns {Float} Le pourcentage de réplique (0.1 ou 1).
     */
    #calculerReplique(pointAtt, pointVie) {
        if (pointAtt > pointVie)
            return 0.1;
        return 1;
    }
    /**
     * Retire les unités de l'armée selon les dégâts infligés.
     * @private
     * @param {Armee} armee - Armée d'origine.
     * @param {Array} vieUnite - Vies restantes par unité.
     * @param {Integer} degatInflige - Dégâts infligés.
     * @returns {Object} L'armée finale et les vies restantes.
     */
    #retirerVie(armee, vieUnite, degatInflige) {
        let armeePerdu = new Armee();
        armeePerdu.unite = armee.unite.slice(0);
        for (let i = 0; i < armeePerdu.unite.length; i++) {
            if (armeePerdu.unite[i]) { // si on a des unités
                if (vieUnite[i] >= degatInflige) { // est ce que la vie de cette unité suffit pour couvrir les degats
                    armeePerdu.unite[i] = (armee.unite[i] * (vieUnite[i] - degatInflige)) / vieUnite[i];
                    vieUnite[i] -= degatInflige;
                    break;
                } else {
                    armeePerdu.unite[i] = 0;
                    degatInflige -= vieUnite[i];
                    vieUnite[i] = 0;
                }
            }
        }
        return { armeeFinale: armeePerdu, vieFinale: vieUnite };
    }
    /**
     * Calcule la vie d'une unité en fonction de son nombre, du bonus et du lieu.
     * @private
     * @param {Integer} nombre - Nombre de l'unité.
     * @param {Integer} unite - Index de l'unité.
     * @param {Integer} bonusBouclier - Bonus de bouclier (en pourcentage).
     * @param {Integer} lieu - Lieu (domicile, loge ou terrain).
     * @param {Integer} bonusLieu - Bonus du lieu.
     * @returns {Integer} La vie de l'unité.
     */
    #calculerVieUnite(nombre, unite, bonusBouclier, lieu, bonusLieu) {
        let vie = nombre * VIE_UNITE[unite] + Math.round(nombre * VIE_UNITE[unite] * bonusBouclier / 10);
        switch (parseInt(lieu)) {
            case LIEU.DOME:
                vie += Math.round(nombre * VIE_UNITE[unite] * ((bonusLieu + 2) / 20));
                break;
            case LIEU.LOGE:
                vie += Math.round(nombre * VIE_UNITE[unite] * (((bonusLieu + 2) * 3) / 20));
                break;
            default:
                break;
        }
        return vie;
    }
    /**
     * Calcule le ratio d'XP de l'attaquant (non implémenté).
     * @private
     * @returns {Integer} Le ratio d'XP (0).
     */
    #calculeRatioXPAttaquant() {
        //let coeff = new Array(0, 0.05, 0.15);
        //return Math.pow(this._armeeEnnemieAv.getPotentielXP() / this._armeeAv.getPotentielXP() * 0.66, 2) * (1 + 0.1 * EtableATT) * 1 / (1 + 0.1 * armesATT) * (1 + armesDef * 0.1) * 1 / (1 + 0.1 * bouclierAtt) * (1 + bouclierDef * 0.1 + (niveauLieuDef + 2) * coeff[this._lieu]);
        return 0;
    }
    /**
     * Calcule le ratio d'XP du défenseur (ancienne implémentation commentée, non utilisée).
     */
    //    calculeRatioXPDefenseur()
    //    {
    //        let coef = new Array(0, 0.05, 0.15);
    //        return Math.pow(this._armeeAv.getPotentielXP() / this._armeeEnnemieAv.getPotentielXP() * 0.66, 2) * (1 + 0.1 * etableDef) * 1 / (1 + 0.1 * armesDef) * (1 + armesAtt * 0.1) * 1 / (1 + 0.1 * niveauBouclier + (niveauLieu + 2) * coef[this._lieu]) *  (1 + ennemieBouclier * 0.1);
    //    }
    //    $nous = $this->defenseur_RC;
    //    $lui = $this->attaquant_RC;
    //    $this->ratio_XP = pow($lui->get_PuissanceXP()/$nous->get_PuissanceXP()*0.66,2);
    // $this->ratio_XP *= 1/(1 + 0.1*$nous->niveaux['bouclier'] + ($this->defenseur->niveaux['niveau_lieu'] + 2)*$coeffs[$this->defenseur->niveaux['lieu']]) *  (1 + $lui->niveaux['bouclier']*0.1);
    /**
     * Calcule l'armée après attribution du XP.
     * @private
     * @param {Armee} armee - Armée d'origine.
     * @param {Float} ratio - Ratio d'XP.
     * @returns {Armee} L'armée avec le XP distribué.
     */
    #calculeUniteXP(armee, ratio) {
        let ordreXP = new Array(1, 2, 4, 5, 6, 8, 11, 13), armeeXP = new Armee();
        ordreXP.forEach((val, i) => { armeeXP.unite[val] = Math.round(armee.unite[val] * ratio); });
        return armee;
    }
    /**
     * Génère une boîte de rapport de combat.
     * @async
     * @returns {Promise<Combat>} Cette instance, avec le rapport généré.
     */
    async genererRC() {
        let boiteRC = new BoiteRapport(this._id, this._pointDeVue == 0 ? this.#genererRCAttaquant() : this.#genererRCDefenseur());
        await boiteRC.afficher();
        return this;
    }
    /**
     * Génère le RC pour un combat où vous êtes l'attaquant.
     * @private
     * @returns {String} Le texte du RC.
     */
    #genererRCAttaquant() {
        this._rc = `<span class="gras">Vous attaquez ${parseInt(this._lieu) ? "la " + LIBELLE_LIEU[this._lieu] : "le " + LIBELLE_LIEU[this._lieu]} de Inconnu :</span><br/><br/>`;
        // troupe en attaques
        this._rc += `Troupes en attaque : ${this._armeeAv.toString()}<br/>`;
        // troupe en défenses
        this._rc += `Troupes en défense : ${this._armeeEnnemieAv.toString()}<br/><br/>`;
        // on affiche les tours
        for (let i = 0; i < this._tour.length; i++) {
            this._rc += `Vous infligez <span class="gras">${numeral(this._tour[i][0]).format()} (+${numeral(this._tour[i][1]).format()})</span> dégats et tuez <span class="gras">${numeral(this._tour[i][2]).format()}</span> ennemies.<br/>`;
            this._rc += `L'ennemie inflige <span class="gras">${numeral(this._tour[i][3]).format()} (+${numeral(this._tour[i][4]).format()})</span> dégâts à vos fourmis et en tue <span class="gras">${numeral(this._tour[i][5]).format()}</span>.<br/><br/>`;
        }
        // j'ai gagné
        if (this._armeeAp.getBaseVie()) {
            if (this._tour.length > 1)
                this._rc += `L’adversaire y a cru, mais vous sortez victorieux de ce combat acharné.<br/>Vous avez gagné cette bataille !<br/>`;
            else
                this._rc += `Ecrasante victoire !<br/>A peine le temps de se dégourdir les pattes qu'ils étaient tous morts ...<br/>Vous avez gagné cette bataille !<br/>`;
            // j'ai perdu
        } else {
            if (this._tour.length > 1)
                this._rc += `Vos troupes ont été courageuses et combattantes, mais pas assez. L’ennemi se souviendra toutefois de votre passage.<br/>Vos troupes ont échoué.<br/>`;
            else
                this._rc += `Vous avez infiltré l’ennemi. Les informations sont bien rentrées ... mais pas vos soldates !<br/>Vos troupes ont échoué.<br/>`;
        }
        return this._rc;
    }
    /**
     * Génère le RC pour un combat où l'ennemi attaque votre position.
     * @private
     * @returns {String} Le texte du RC.
     */
    #genererRCDefenseur() {
        this._rc = `<span class="gras">Inconnu attaque votre ${LIBELLE_LIEU[this._lieu]} :</span><br/><br/>`;
        // troupe en attaques
        this._rc += `Troupes en attaque : ${this._armeeAv.toString()}<br/>`;
        // troupe en défenses
        this._rc += `Troupes en défense : ${this._armeeEnnemieAv.toString()}<br/><br/>`;
        // on affiche les tours
        for (let i = 0; i < this._tour.length; i++) {
            this._rc += `L'ennemie inflige <span class="gras">${numeral(this._tour[i][0]).format()} (+${numeral(this._tour[i][1]).format()})</span> dégâts à vos fourmis et en tue <span class="gras">${numeral(this._tour[i][2]).format()}</span>.<br/><br/>`;
            this._rc += `Vous infligez <span class="gras">${numeral(this._tour[i][3]).format()} (+${numeral(this._tour[i][4]).format()})</span> dégâts et tuez <span class="gras">${numeral(this._tour[i][5]).format()}</span> ennemies.<br/>`;
        }
        // j'ai perdu
        if (this._armeeAp.getBaseVie()) {
            if (this._tour.length > 1)
                this._rc += `Les troupes étaient de force égale, cependant il manqua aux nôtres ce petit plus qui fait gagner la bataille.<br/>Vos troupes ont échoué, l’ennemi pénètre vos défenses.<br/>`;
            else
                this._rc += `Vous venez de subir une cuisante défaite.<br/>Vos troupes ont échoué, l’ennemi pénètre vos défenses.<br/>`;
            // j'ai gagné
        } else {
            if (this._tour.length > 1)
                this._rc += `Le combat était difficile, l’ennemi était résistant, mais votre stratégie l’a emporté.<br/>Vous avez gagné cette bataille ! L’ennemi est repoussé.<br/>`;
            else
                this._rc += `Vous n’avez fait qu’une bouchée des espions de l’ennemi ... Restez vigilant, le gros de ses troupes est sûrement déjà en route.<br/>Vous avez gagné cette bataille ! L’ennemi est repoussé.<br/>`;
        }
        return this._rc;
    }
});
