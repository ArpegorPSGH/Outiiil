/*
 * Armee.js
 * Page d'extension pour /Armee.php (statistiques d'armée, antisonde et suivi des attaques).
 **********************************************************************/

/**
 * Classe de page pour `/Armee.php`.
 * Enrichit le tableau des unités (totaux, temps HOF/relatif, placement antisonde,
 * lignes de statistiques et suivi des attaques en cours pour Compte+).
 *
 * @class PageArmee
 * @extends Page
 */
Utils.register(class PageArmee extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {string}
     */
    static URIs = "/Armee.php";

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.recupereArmeeTdc,
        this.prototype.recupereArmeeDome,
        this.prototype.recupereArmeeLoge,
        this.prototype.afficherAttaquesRestantes,
        this.prototype.afficherTotalUnite,
        this.prototype.boutonAntisonde,
        this.prototype.plus,
        this.prototype.afficherHoF,
        this.prototype.afficherStatistique
    ];
    /**
    * Armée stationnée sur le terrain de chasse.
        *
        * @protected
        * @type {Armee|null}
        */
    _armeeTdc = null;
    /**
     * Armée stationnée dans le dôme.
     *
     * @protected
     * @type {Armee|null}
     */
    _armeeDome = null;
    /**
     * Armée stationnée dans la loge impériale.
     *
     * @protected
     * @type {Armee|null}
     */
    _armeeLoge = null;
    /**
     * Nombre d'attaques et de renforts actuellement en cours.
     *
     * @protected
     * @type {number}
     */
    _nbAttaque = null;

    /**
     * Initialise les conteneurs d'armées et compte les attaques ou renforts en cours.
     */
    constructor() {
        super();
        this._nbAttaque = $j("#centre").text().split(/- Vous allez attaquer|- Des renforts arrivent/g).length - 1;
    }

    /**
     * Affiche le nombre d'attaques en cours et le nombre restant selon la vitesse d'attaque.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherAttaquesRestantes() {
        // La recherche d'indice 6 correspond à la vitesse d'attaque (VA + 1 emplacements max)
        let recherche = await monProfilJoueur.lire('Niveaux Recherches');
        $j("h3:eq(2)").append(` ${this._nbAttaque}, reste : ${(recherche[6] + 1 - this._nbAttaque)}.</p>`);
    }

    /**
     * Affiche le nombre total d'unités réparties entre TDC, dôme et loge.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherTotalUnite() {
        $j("h3:first").append(` (${numeral(this._armeeTdc.getSommeUnite() + this._armeeDome.getSommeUnite() + this._armeeLoge.getSommeUnite()).format()})</p>`);
    }

    /**
     * Ajoute le bouton permettant de replacer automatiquement les unités en configuration antisonde.
     *
     * @async
     * @returns {Promise<void>}
     */
    async boutonAntisonde() {
        // Injection du bouton dans l'en-tête du tableau d'armée
        $j(".simulateur:eq(0) tr:eq(0)").after(`<tr><td colspan="10" class='right'><button id='o_replaceArmee' class='o_button f_success'>Replacer l'armée</button></td></tr>`);
        /** @sequence Replacer l'armée avec les antisondes configurées */
        $j("#o_replaceArmee").click(() => {
            if (this._armeeLoge.getSommeUnite() + this._armeeDome.getSommeUnite() + this._armeeTdc.getSommeUnite()) {
                let premiereUnite = this.#indicePremiereUnite();
                let nbUniteDispo = this._armeeLoge.unite[premiereUnite] + this._armeeDome.unite[premiereUnite] + this._armeeTdc.unite[premiereUnite];
                // Cas où l'effectif couvre les seuils d'antisonde configurés par l'utilisateur
                if (nbUniteDispo >= monProfilUtilisateur.parametre["uniteAntisondeDome"].valeur + monProfilUtilisateur.parametre["uniteAntisondeTerrain"].valeur) {
                    if (!this.#estPlacePourAntiSonde(premiereUnite, monProfilUtilisateur.parametre["uniteAntisondeTerrain"].valeur, monProfilUtilisateur.parametre["uniteAntisondeDome"].valeur))
                        this.#placerAntisondeSuffisant(premiereUnite, nbUniteDispo);
                    else
                        $j.toast({ ...TOAST_INFO, text: "Votre armée est déjà placée correctement." });
                } else {
                    // Cas de repli avec 1 unité en TDC et ~30 % en dôme lorsque l'effectif est insuffisant
                    if (!this.#estPlacePourAntiSonde(premiereUnite, 1, nbUniteDispo * 0.3))
                        this.#placerAntisondeInsuffisant(premiereUnite, nbUniteDispo);
                    else
                        $j.toast({ ...TOAST_INFO, text: "Votre armée est déjà placée correctement." });
                }
            } else
                $j.toast({ ...TOAST_ERROR, text: "Aucune unité n'est transférable." });
            return false;
        });
    }

    /**
     * Affiche le temps de ponte HOF (TDP 0) et le temps relatif (au TDP du joueur) de l'armée.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherHoF() {
        $j(".simulateur:first").append("<tr><td colspan=10>Temps <span class='gras' title='Hall Of Fame' >HOF : " + Utils.shortcutTime(this._armeeTdc.getTemps(0) + this._armeeDome.getTemps(0) + this._armeeLoge.getTemps(0)) + "</span>, Temps relatif : <span class='gras'>" + Utils.shortcutTime(this._armeeTdc.getTemps(await monProfilJoueur.getTDP()) + this._armeeDome.getTemps(await monProfilJoueur.getTDP()) + this._armeeLoge.getTemps(await monProfilJoueur.getTDP())) + "</span></td></tr>");
    }

    /**
     * Extrait et initialise l'armée stationnée sur le terrain de chasse.
     *
     * @returns {void}
     */
    recupereArmeeTdc() {
        let unites = {};
        $j(".simulateur tr[align=center]:lt(14)").each((i, elt) => {
            let unite = $j(elt).find(".pas_sur_telephone").text(), nbr = numeral($j(elt).find("td:nth-child(3) span").text()).value();
            if (unite && nbr) unites[unite] = nbr;
        });
        this._armeeTdc = new Armee({ unite: unites });
    }

    /**
     * Extrait et initialise l'armée stationnée dans le dôme.
     *
     * @returns {void}
     */
    recupereArmeeDome() {
        let unites = {};
        $j(".simulateur tr[align=center]:lt(14)").each((i, elt) => {
            let unite = $j(elt).find(".pas_sur_telephone").text();
            $j(elt).find("td").slice(3, ($j(elt).find("td").length - 2)).each((i2, elt2) => {
                let nbr = numeral($j(elt2).text()).value();
                if (unite && nbr) unites[unite] = nbr;
            });
        });
        this._armeeDome = new Armee({ unite: unites });
    }

    /**
     * Extrait et initialise l'armée stationnée dans la loge impériale.
     *
     * @returns {void}
     */
    recupereArmeeLoge() {
        let unites = {};
        $j(".simulateur tr[align=center]:lt(14)").each((i, elt) => {
            let unite = $j(elt).find('.pas_sur_telephone').text(), nbr = numeral($j(elt).find("td:nth-last-child(2)").text()).value();
            if (unite && nbr) unites[unite] = nbr;
        });
        this._armeeLoge = new Armee({ unite: unites });
    }

    /**
     * Retourne l'indice de la première unité disponible (utilisée comme antisonde).
     *
     * @private
     * @returns {number} Indice de la première unité présente, ou `-1` si l'armée est vide.
     */
    #indicePremiereUnite() {
        for (let i = 0; i < this._armeeTdc.unite.length; i++)
            if (this._armeeTdc.unite[i] + this._armeeDome.unite[i] + this._armeeLoge.unite[i])
                return i;
        return -1;
    }

    /**
     * Vérifie si l'armée respecte déjà le placement d'antisonde souhaité.
     *
     * @private
     * @param {number} indUnite - Indice de l'unité servant d'antisonde.
     * @param {number} nbUniteTerrain - Seuil maximal d'antisonde sur le terrain de chasse.
     * @param {number} nbUniteDome - Seuil maximal d'antisonde dans le dôme.
     * @returns {boolean} `true` si aucune unité hors antisonde n'est exposée et que les bornes [90 %, 100 %] sont respectées.
     */
    #estPlacePourAntiSonde(indUnite, nbUniteTerrain, nbUniteDome) {
        if (indUnite != -1) {
            // Aucune autre unité que la première ne doit rester en terrain ou en dôme
            for (let i = 0; i < this._armeeTdc.unite.length; i++) {
                if (this._armeeTdc.unite[i] > 0 && i != indUnite)
                    return false;
                if (this._armeeDome.unite[i] > 0 && i != indUnite)
                    return false;
            }
            // Si l'effectif total dépasse la cible, vérifie la tolérance de -10 % sur chaque emplacement
            if (this._armeeTdc.unite[indUnite] + this._armeeDome.unite[indUnite] + this._armeeLoge.unite[indUnite] > nbUniteTerrain + nbUniteDome) {
                if (this._armeeDome.unite[indUnite] > nbUniteDome || this._armeeDome.unite[indUnite] < nbUniteDome * 0.9 || this._armeeTdc.unite[indUnite] > nbUniteTerrain || this._armeeTdc.unite[indUnite] < nbUniteTerrain * 0.9)
                    return false;
            }
            return true;
        } else
            return false;
    }

    /**
     * Rapatrie l'armée en loge puis déploie aléatoirement entre 90 % et 100 % des seuils d'antisonde configurés.
     *
     * @private
     * @param {number} indUnite - Indice de l'unité servant d'antisonde.
     * @param {number} nbTroupeDispo - Nombre total d'unités disponibles pour cette antisonde.
     * @returns {PageArmee} Instance courante.
     */
    #placerAntisondeSuffisant(indUnite, nbTroupeDispo) {
        let securite = $j("#t").attr("name") + "=" + $j("#t").val();
        // Rapatriement préalable de toutes les troupes en loge avant redistribution séquentielle
        $j.post("https://" + Utils.serveur + ".fourmizzz.fr/Armee.php?deplacement=3&" + securite, (data) => {
            // Table de correspondance entre l'indice logique de l'unité et son identifiant serveur
            let correspondanceUnite = [0, 1, 2, 3, 4, 5, 13, 6, 7, 8, 9, 12, 10, 11];
            // Tirage aléatoire dans [90 %, 100 %] pour éviter un montant fixe prévisible
            let nbTroupes = Math.round(Math.random() * (monProfilUtilisateur.parametre["uniteAntisondeDome"].valeur - monProfilUtilisateur.parametre["uniteAntisondeDome"].valeur * 0.9) + monProfilUtilisateur.parametre["uniteAntisondeDome"].valeur * 0.9);
            if (nbTroupeDispo < nbTroupes) nbTroupes = Math.round(Math.random() * (nbTroupeDispo - nbTroupeDispo * 0.9) + nbTroupeDispo * 0.9);
            // Placement de l'antisonde en dôme puis sur le terrain de chasse
            $j.post("https://" + Utils.serveur + ".fourmizzz.fr/Armee.php?Transferer=Envoyer&LieuOrigine=3&LieuDestination=2&ChoixUnite=unite" + correspondanceUnite[indUnite] + "&nbTroupes=" + nbTroupes + "&" + securite, (data) => {
                nbTroupeDispo -= nbTroupes;
                nbTroupes = Math.round(Math.random() * (monProfilUtilisateur.parametre["uniteAntisondeTerrain"].valeur - monProfilUtilisateur.parametre["uniteAntisondeTerrain"].valeur * 0.9) + monProfilUtilisateur.parametre["uniteAntisondeTerrain"].valeur * 0.9);
                if (nbTroupeDispo < nbTroupes) nbTroupes = Math.round(Math.random() * (nbTroupeDispo - nbTroupeDispo * 0.9) + nbTroupeDispo * 0.9);
                $j.post("https://" + Utils.serveur + ".fourmizzz.fr/Armee.php?Transferer=Envoyer&LieuOrigine=3&LieuDestination=1&ChoixUnite=unite" + correspondanceUnite[indUnite] + "&nbTroupes=" + nbTroupes + "&" + securite, (data) => {
                    location = "/Armee.php";
                });
            });
        });
        return this;
    }

    /**
     * Rapatrie l'armée en loge puis place une antisonde minimale (30 % en dôme, 1 unité en TDC).
     *
     * @private
     * @param {number} indUnite - Indice de l'unité servant d'antisonde.
     * @param {number} nbTroupeDispo - Nombre total d'unités disponibles pour cette antisonde.
     * @returns {PageArmee} Instance courante.
     */
    #placerAntisondeInsuffisant(indUnite, nbTroupeDispo) {
        let securite = $j("#t").attr("name") + "=" + $j("#t").val();
        // Rapatriement préalable de toutes les troupes en loge avant placement minimal
        $j.post("https://" + Utils.serveur + ".fourmizzz.fr/Armee.php?deplacement=3&" + securite, (data) => {
            let correspondanceUnite = [0, 1, 2, 3, 4, 5, 13, 6, 7, 8, 9, 12, 10, 11];
            $j.post("https://" + Utils.serveur + ".fourmizzz.fr/Armee.php?Transferer=Envoyer&LieuOrigine=3&LieuDestination=2&ChoixUnite=unite" + correspondanceUnite[indUnite] + "&nbTroupes=" + Math.round(nbTroupeDispo * 0.3) + "&" + securite, (data) => {
                $j.post("https://" + Utils.serveur + ".fourmizzz.fr/Armee.php?Transferer=Envoyer&LieuOrigine=3&LieuDestination=1&ChoixUnite=unite" + correspondanceUnite[indUnite] + "&nbTroupes=1&" + securite, (data) => {
                    location = "/Armee.php";
                });
            });
        });
        return this;
    }

    /**
     * Ajoute les fonctionnalités de substitution Compte+ : flèches de transfert, lignes de stats et suivi des attaques.
     *
     * @async
     * @returns {Promise<void>}
     */
    async plus() {
        if (Utils.comptePlus) return;
        // Injection des flèches de déplacement rapide entre TDC (1), dôme (2) et loge (3)
        $j(".simulateur td").each((i, elt) => {
            if (/^[0-9,]+$/.test($j(elt).text().replace(/ /g, ''))) {
                let info = $j(elt).find('span').attr('id').replace(/\(|\)/g, '');
                let nbUnit = info.split(',')[0], nomUnit = info.split(',')[1].replace(/\'/g, ''), lieuDep = info.split(',')[2];
                if (lieuDep != 3) {
                    let lien = "Armee.php?Transferer&nbTroupes=" + nbUnit + "&ChoixUnite=" + nomUnit + "&LieuOrigine=" + lieuDep + "&LieuDestination=" + (~~(lieuDep) + 1) + "&" + $("#t").attr('name') + "=" + $("#t").attr('value');
                    $(elt).next().html(`<a href="${lien}" class='cursor'><img width='9' height='15' src='https://img2.fourmizzz.fr/images/bouton/fleche-champs-droite.gif'/></a>`);
                }
                if (lieuDep != 1) {
                    let lien = "Armee.php?Transferer&nbTroupes=" + nbUnit + "&ChoixUnite=" + nomUnit + "&LieuOrigine=" + lieuDep + "&LieuDestination=" + (~~(lieuDep) - 1) + "&" + $j("#t").attr('name') + "=" + $j("#t").attr('value');
                    $j(elt).prev().html(`<a href="${lien}" class='cursor'><img width='9' height='15' src='https://img2.fourmizzz.fr/images/bouton/fleche-champs-gauche.gif'/></a>`);
                }
            }
        });
        // Ajout des lignes récapitulatives (vie, attaque, défense, consommation)
        await this.#afficherLigneVie();
        this.#afficherLigneAttaque();
        await this.#afficherLigneDefense();
        this.#afficherLigneConsommation();
        // Extraction des attaques en cours et affichage de leur heure de retour arrondie à la minute RC
        let listeAttaque = new Array();
        $j("span[id^='attaque_']").each((i, elt) => {
            if ($j(elt).prev().find("a").length) { // attaque normale
                listeAttaque.push({ "cible": $j(elt).prev().text(), "exp": moment().add($j(elt).next().text().split(",")[0].split("(")[1], 's') });
                $j(elt).after(`<span class='small'> - Retour le ${Utils.roundMinute($j(elt).next().text().split(",")[0].split("(")[1]).format("D MMM YYYY à HH[h]mm")}</span>`);
            } else // renfort
                $j(elt).after(`<span class='small'> - Retour le ${Utils.roundMinute($j(elt).next().next().text().split(",")[0].split("(")[1]).format("D MMM YYYY à HH[h]mm")}</span>`);
        });
        // Synchronisation avec la boîte Compte+ si les données ont changé
        this.#saveAttaque(listeAttaque);
    }

    /**
     * Ajoute les lignes de vie (avec et sans bonus) au tableau d'armée, basculables au clic.
     *
     * @private
     * @async
     * @returns {Promise<void>}
     */
    async #afficherLigneVie() {
        let recherche = await monProfilJoueur.lire('Niveaux Recherches');
        let bouclier = recherche[1];
        let line = `<tr align='center' class='vie cursor'>
			 <td>Vie (AB)</td>
			 <td colspan=3>${IMG_VIE} ${numeral(this._armeeTdc.getTotalVie(bouclier)).format()}</td>
			 <td colspan=3>${IMG_VIE} ${numeral(this._armeeDome.getTotalVie(bouclier, LIEU.DOME, ~~($j('span:contains("Dôme")').text().replace(/\D/g, '')))).format()}</td>
			 <td colspan=3>${IMG_VIE} ${numeral(this._armeeLoge.getTotalVie(bouclier, LIEU.LOGE, ~~($j('span:contains("Loge")').text().replace(/\D/g, '')))).format()}</td>
			 </tr>
			 <tr align='center' class='vie cursor' style='display:none;'>
			 <td>Vie (HB)</td>
			 <td colspan=3>${IMG_VIE} ${numeral(this._armeeTdc.getBaseVie()).format()}</td>
			 <td colspan=3>${IMG_VIE} ${numeral(this._armeeDome.getBaseVie()).format()}</td>
			 <td colspan=3>${IMG_VIE} ${numeral(this._armeeLoge.getBaseVie()).format()}</td>
			 </tr>`;
        $j(".simulateur tr[align=center]:last").after(line);
        /** @sequence Basculer l'affichage des vies avec et sans bonus */
        $j(".vie").click(() => { $j(".vie").toggle(); });
    }

    /**
     * Ajoute les lignes de dégâts en attaque (avec et sans bonus) au tableau d'armée, basculables au clic.
     *
     * @private
     * @async
     * @returns {Promise<void>}
     */
    async #afficherLigneAttaque() {
        let recherche = await monProfilJoueur.lire('Niveaux Recherches');
        let armes = recherche[2];
        let line = `<tr align="center" class="att ligne_paire cursor">
			 <td>Dégâts en Attaque (AB)</td>
			 <td colspan=3>${IMG_ATT} ${numeral(this._armeeTdc.getTotalAtt(armes)).format()}</td>
			 <td colspan=3>${IMG_ATT} ${numeral(this._armeeDome.getTotalAtt(armes)).format()}</td>
			 <td colspan=3>${IMG_ATT} ${numeral(this._armeeLoge.getTotalAtt(armes)).format()}</td>
			 </tr>
			 <tr align="center" class="att ligne_paire cursor" style="display:none;">
			 <td>Dégâts en Attaque (HB)</td>
			 <td colspan=3>${IMG_ATT} ${numeral(this._armeeTdc.getBaseAtt()).format()}</td>
			 <td colspan=3>${IMG_ATT} ${numeral(this._armeeDome.getBaseAtt()).format()}</td>
			 <td colspan=3>${IMG_ATT} ${numeral(this._armeeLoge.getBaseAtt()).format()}</td>
			 </tr>`;
        $j(".simulateur tr[align=center]:last").after(line);
        /** @sequence Basculer l'affichage des dégâts d'attaque avec et sans bonus */
        $j(".att").click(() => { $j(".att").toggle(); });
    }

    /**
     * Ajoute les lignes de dégâts en défense (avec et sans bonus) au tableau d'armée, basculables au clic.
     *
     * @private
     * @async
     * @returns {Promise<void>}
     */
    async #afficherLigneDefense() {
        let recherche = await monProfilJoueur.lire('Niveaux Recherches');
        let armes = recherche[2];
        let line = `<tr align="center" class="def cursor">
			 <td>Dégâts en Défense (AB)</td>
			 <td colspan=3>${IMG_DEF} ${numeral(this._armeeTdc.getTotalDef(armes)).format()}</td>
			 <td colspan=3>${IMG_DEF} ${numeral(this._armeeDome.getTotalDef(armes)).format()}</td>
			 <td colspan=3>${IMG_DEF} ${numeral(this._armeeLoge.getTotalDef(armes)).format()}</td>
			 </tr>
			 <tr align="center" class="def cursor" style="display:none;">
			 <td>Dégâts en Défense (HB)</td>
			 <td colspan=3>${IMG_DEF} ${numeral(this._armeeTdc.getBaseDef()).format()}</td>
			 <td colspan=3>${IMG_DEF} ${numeral(this._armeeDome.getBaseDef()).format()}</td>
			 <td colspan=3>${IMG_DEF} ${numeral(this._armeeLoge.getBaseDef()).format()}</td>
			 </tr>`;
        $j(".simulateur tr[align=center]:last").after(line);
        /** @sequence Basculer l'affichage des dégâts de défense avec et sans bonus */
        $j(".def").click(() => { $j(".def").toggle(); });
    }

    /**
     * Ajoute la ligne de consommation journalière par emplacement au tableau d'armée.
     *
     * @private
     * @returns {void}
     */
    #afficherLigneConsommation() {
        let line = `<tr align='center' class='ligne_paire'>
			 <td>Consommation Journalière</td>
			 <td colspan=3>${IMG_POMME} ${numeral(this._armeeTdc.getConsommation(1)).format()}</td>
			 <td colspan=3>${IMG_POMME} ${numeral(this._armeeDome.getConsommation(2)).format()}</td>
			 <td colspan=3>${IMG_POMME} ${numeral(this._armeeLoge.getConsommation(3)).format()}</td>
			 </tr>`;
        $j(".simulateur tr[align=center]:last").after(line);
    }

    /**
     * Affiche un bloc récapitulatif des statistiques globales (non XP et total, hors/avec bonus).
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherStatistique() {
        let recherche = await monProfilJoueur.lire('Niveaux Recherches');
        let bouclier = recherche[1], armes = recherche[2];
        $j(".simulateur:first").after(`<br/><div id="o_statArmee" class="simulateur">
            <h3>Statistiques</h3>
            <table class="centre o_maxWidth" cellspacing=0>
                <tr class="ligne_paire gras"><td></td><td colspan="2">Non XP</td><td colspan="2">Total</td></tr>
                <tr class="gras"><td></td><td>HB</td><td>AB</td><td>HB</td><td>AB</td></tr>
                <tr class="ligne_paire"><td class="left">${IMG_VIE} Vie</td><td>${numeral(this._armeeTdc.getNonXpBaseVie() + this._armeeDome.getNonXpBaseVie() + this._armeeLoge.getNonXpBaseVie()).format()}</td><td>${numeral(this._armeeTdc.getNonXpTotalVie(bouclier) + this._armeeDome.getNonXpTotalVie(bouclier) + this._armeeLoge.getNonXpTotalVie(bouclier)).format()}</td><td>${numeral(this._armeeTdc.getBaseVie() + this._armeeDome.getBaseVie() + this._armeeLoge.getBaseVie()).format()}</td><td>${numeral(this._armeeTdc.getTotalVie(bouclier) + this._armeeDome.getTotalVie(bouclier) + this._armeeLoge.getTotalVie(bouclier)).format()}</td></tr>
                <tr><td class="left">${IMG_ATT} Attaque</td><td>${numeral(this._armeeTdc.getNonXpBaseAtt() + this._armeeDome.getNonXpBaseAtt() + this._armeeLoge.getNonXpBaseAtt()).format()}</td><td>${numeral(this._armeeTdc.getNonXpTotalAtt(armes) + this._armeeDome.getNonXpTotalAtt(armes) + this._armeeLoge.getNonXpTotalAtt(armes)).format()}</td><td>${numeral(this._armeeTdc.getBaseAtt() + this._armeeDome.getBaseAtt() + this._armeeLoge.getBaseAtt()).format()}</td><td>${numeral(this._armeeTdc.getTotalAtt(armes) + this._armeeDome.getTotalAtt(armes) + this._armeeLoge.getTotalAtt(armes)).format()}</td></tr>
                <tr class="ligne_paire"><td class="left">${IMG_DEF} Défense</td><td>${numeral(this._armeeTdc.getNonXpBaseDef() + this._armeeDome.getNonXpBaseDef() + this._armeeLoge.getNonXpBaseDef()).format()}</td><td>${numeral(this._armeeTdc.getNonXpTotalDef(armes) + this._armeeDome.getNonXpTotalDef(armes) + this._armeeLoge.getNonXpTotalDef(armes)).format()}</td><td>${numeral(this._armeeTdc.getBaseDef() + this._armeeDome.getBaseDef() + this._armeeLoge.getBaseDef()).format()}</td><td>${numeral(this._armeeTdc.getTotalDef(armes) + this._armeeDome.getTotalDef(armes) + this._armeeLoge.getTotalDef(armes)).format()}</td></tr>
            </table>
        </div>`);
        $j("#o_statArmee").width($j(".simulateur:first").width());
    }

    /**
     * Compare les attaques en cours à celles sauvegardées et met à jour la boîte Compte+ si nécessaire.
     *
     * @private
     * @param {Array<{cible: string, exp: moment.Moment}>} listeAttaque - Liste des attaques détectées sur la page.
     * @returns {PageArmee} Instance courante.
     */
    #saveAttaque(listeAttaque) {
        // Tolérance d'une seconde sur la date d'arrivée pour éviter les sauvegardes redondantes
        if (!boiteComptePlus.hasOwnProperty("attaque") || boiteComptePlus.attaque.length != listeAttaque.length || boiteComptePlus.attaque[0]["cible"] != listeAttaque[0]["cible"] || listeAttaque[0]["exp"].diff(boiteComptePlus.attaque[0]["exp"], 's') > 1 && !Utils.comptePlus && $j("#boiteComptePlus").length) {
            boiteComptePlus.attaque = listeAttaque;
            boiteComptePlus.startAttaque = moment();
            boiteComptePlus.sauvegarder().majAttaque();
        }
        return this;
    }
})

