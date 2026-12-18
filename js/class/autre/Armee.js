/*
* Armee.js
* Hraesvelg
**********************************************************************/

/**
 * Classe de gestion de l'armée.
 *
 * @class Armee
 */
Utils.register(class Armee {

	/**
	 * Sauvegarde du nombre de JSN pour le lancement des chasses.
	 *
	 * @private
	 * @type {Integer}
	 */
	#nbrJSN = 0;

	/**
	 * Construit l'armée à partir des données initiales.
	 * @param {Object} parametres - Données de l'armée (unite, floods, repartition).
	 */
	constructor(parametres = {}) {
		/**
		 * Tableau du nombre des unités.
		 * @type {Array}
		 */
		this._unite = new Array(15).fill(0);
		if (parametres.hasOwnProperty("unite"))
			for (let i = 0; i < 15; i++)
				if (parametres.unite.hasOwnProperty(NOM_UNITE[i]))
					this._unite[i] = parametres.unite[NOM_UNITE[i]];
		/**
		 * Tableau de la répartition des floods.
		 * @type {Array}
		 */
		this._floods = new Array();
		/**
		 * Répartition de l'armée en fonction des floods ou des chasses.
		 * @type {Array}
		 */
		this._repartition = new Array();
	}
	/**
	 * Retourne le tableau du nombre des unités.
	 * @returns {Array} Le tableau du nombre des unités.
	 */
	get unite() {
		return this._unite;
	}
	/**
	 * Définit le tableau du nombre des unités.
	 * @param {Array} newUnite - Nouveau tableau de quantités par unité.
	 */
	set unite(newUnite) {
		this._unite = newUnite;
	}
	/**
	 * Retourne le nombre de JSN sauvegardé pour le lancement des chasses.
	 * @returns {Integer} Le nombre de JSN.
	 */
	get nbrJSN() {
		return this.#nbrJSN;
	}
	/**
	 * Définit le nombre de JSN sauvegardé pour le lancement des chasses.
	 * @param {Integer} nbr - Nouveau nombre de JSN.
	 */
	set nbrJSN(nbr) {
		this.#nbrJSN = nbr;
	}
	/**
	 * Retourne le tableau des floods.
	 * @returns {Array} Le tableau des floods.
	 */
	get floods() {
		return this._floods;
	}
	/**
	 * Définit le tableau des floods.
	 * @param {Array} newFloods - Nouveau tableau des floods.
	 */
	set floods(newFloods) {
		this._floods = newFloods;
	}
	/**
	 * Retourne la répartition des unités par chasse ou par flood.
	 * @returns {Array} La répartition des unités.
	 */
	get repartition() {
		return this._repartition;
	}
	/**
	 * Définit la répartition des unités par chasse ou par flood.
	 * @param {Array} val - Nouvelle répartition.
	 */
	set repartition(val) {
		this._repartition = val;
	}
	/**
	 * Récupère l'armée du joueur via un appel ajax.
	 * @returns {Object} La requête ajax vers Armee.php.
	 */
	getArmee() {
		return $j.ajax({ url: "https://" + Utils.serveur + ".fourmizzz.fr/Armee.php" });
	}
	/**
	 * Charge l'armée à partir du HTML de la page Armee.php.
	 * @param {String|Object} html - HTML (ou élément) contenant le simulateur de l'armée.
	 * @returns {Armee} Cette armée avec les unités chargées.
	 */
	chargeData(html) {
		this._unite.fill(0);
		let $html = $j(typeof html === 'string' ? $j.parseHTML(html) : html);
		$html.find(".simulateur tr[align='center']:lt(15)").each((i, elt) => {
			let label = $j(elt).find(".pas_sur_telephone").text().replace(/\s/g, ' ').trim();
			if (label) {
				let index = NOM_UNITE.indexOf(label);
				if (index != -1) {
					$j(elt).find("td span").each((i2, elt2) => {
						var val = parseInt($j(elt2).text().replace(/[^0-9]/g, ''));
						if (!isNaN(val))
							this._unite[index] += val;
					});
				}
			}
		});
		this.#nbrJSN = this._unite[1];
		return this;
	}
	/**
	 * Donne le compte rendu de l'armée sous forme de chaîne.
	 * @returns {String} La chaîne de rendu des unités.
	 */
	toString() {
		let s = "";
		this._unite.forEach((elt, ind) => { return s += (elt ? numeral(elt).format() + " " + (elt > 1 ? NOM_UNITES[ind] : NOM_UNITE[ind]) + ", " : ""); });
		return s.slice(0, -2) + ".";
	}
	/**
	 * Convertit une armée sous forme de chaîne de caractères en l'objet Armee.
	 * @param {String} texte - L'armée sous forme de texte.
	 * @returns {Armee} Cette armée avec les unités parsées.
	 */
	parseArmee(texte) {
		let RegExpToutSaufChiffre = new RegExp("[^0-9]", "g"); //Capture tout sauf les chiffres
		let r0 = new RegExp("(Ouvrières?)", "gi");
		let r1 = new RegExp("(\\bgs\\b)|(Goules? Sauvages?)|(\\bjsn\\b)|(Jeunes? Soldates? Naines?)|(Young dwarf)|(Young dwarves)", "gi");
		let r2 = new RegExp("(\\bg\\b)|(Goules?)|(\\bsn\\b)|(Soldates? Naines?)|(Dwarf)|(Dwarves)", "gi");
		let r3 = new RegExp("(\\bcd?g\\b)|(Chefs? des Goules?)|(\\bne\\b)|(Naines? d')|(Naines? d’)|(Top dwarf)|(Top dwarves)", "gi");
		let r4 = new RegExp("(\\bmer?\\b)|(Mercenaires?)|(\\bjs\\b)|(Jeunes? Soldates?)|(Young soldiers?)", "gi");
		let r5 = new RegExp("(\\bpil?\\b)|(Pillards?)|(\\bs\\b)|(Soldates?)|(Soldiers?)", "gi");
		let r6 = new RegExp("(\\pro?\\b)|(Protectrons?)|(\\bc\\b)|(Concierges?)|(doorkeepers?)", "gi");
		let r7 = new RegExp("(\\bce\\b)|(Concierges? d')|(Concierges? d’)|(Top doorkeepers?)", "gi");
		let r8 = new RegExp("(\\bmut?\\b)|(Mutants?)|(\\ba\\b)|(Artilleuses?)|(Fire ants?)", "gi");
		let r9 = new RegExp("(\\bsm\\b)|(\\bsmut?\\b)|(Supers? Mutants?)|(\\bae\\b)|(Artilleuses? d')|(Artilleuses? d’)|(Top fire ants?)", "gi");
		let r10 = new RegExp("(\\bcom?\\b)|(Commandos?)|(\\bse\\b)|(Soldates? d')|(Soldates? d’)|(Top soldiers?)", "gi");
		let r11 = new RegExp("(\\bnu?\\b)|(Nucleotrons?)|(\\bta\\b)|(\\btk\\b)|(Tanks?)", "gi");
		let r12 = new RegExp("(\\btae\\b)|(\\btke\\b)|(Tanks? d')|(Tanks? d’)|(Top tanks?)", "gi");
		let r13 = new RegExp("(\\bche?\\b)|(Chevaliers?)(\\btu\\b)|(Tueuses?)|(Killers?)", "gi");
		let r14 = new RegExp("(\\bpa?\\b)|(Paladins?)|(\\btue\\b)|(Tueuses? d'?)|(Tueuses? d’?)|(Top killers?)", "gi");
		let unite = new Array(r0, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14);
		let interdit = new RegExp("(Vos raiders.*secondes?)|(Vos chasseuses.*secondes?)|(Vous allez attaquer.*secondes?)|(inflige.*\.)|(Arriv.*[0-9]{2}h[0-9]{2})|(\\(s\\))", "gi");
		let kilo = new RegExp("([0-9]+)k\\b|(kilos?)", "gi");
		let mega = new RegExp("([0-9]+)m\\b|(megas?)", "gi");
		let giga = new RegExp("([0-9]+)g\\b|(gigas?)", "gi");
		let tera = new RegExp("([0-9]+)t\\b|(teras?)", "gi");
		// L'ordre est important pour éviter les correspondances partielles
		let ordre = new Array(0, 1, 3, 2, 4, 10, 5, 9, 8, 7, 6, 12, 11, 14, 13);
		// initialisation du nombre d'unité
		this._unite = new Array(15).fill(0);
		// on match le texte d'entrée
		texte = texte.replace(interdit, "");
		for (let i = 0; i < unite.length; i++)
			texte = texte.replace(unite[ordre[i]], "{separateur}unite" + ordre[i] + "{separateur}");
		texte = texte.replace(kilo, "$1 000");
		texte = texte.replace(mega, "$1 000 000");
		texte = texte.replace(giga, "$1 000 000 000");
		texte = texte.replace(tera, "$1 000 000 000 000");

		let texteSplit = texte.split("{separateur}");
		// On regarde si il y a des chiffres dans le premier split
		let decalage = texteSplit[0].replace(RegExpToutSaufChiffre, '').length > 0 ? -1 : 1;

		let temp = "";
		for (let i = 0; i < texteSplit.length; i++) {
			for (let j = unite.length - 1; j >= 0; j--) {
				if (texteSplit[i].indexOf("unite" + j) >= 0) {
					if (texteSplit[i + decalage].indexOf('\t') < 0) {
						temp = parseInt(texteSplit[i + decalage].replace(RegExpToutSaufChiffre, ''));
						if (isNaN(temp)) temp = 0;
						this._unite[j] += temp;
					} else {
						let splitQuantite = texteSplit[i + decalage].split('\t');
						for (let k = 0; k < splitQuantite.length; k++) {
							temp = parseInt(splitQuantite[k].replace(RegExpToutSaufChiffre, ''), 10);
							if (isNaN(temp)) temp = 0;
							this._unite[j] += temp;
						}
					}
					break;
				}
			}
		}
		return this;
	}
	/**
	 * Calcule la somme des unités de l'armée.
	 * @returns {Integer} La somme des quantités d'unités.
	 */
	getSommeUnite() {
		return this._unite.reduce((acc, val) => { return acc + Math.ceil(val); }, 0);
	}
	/**
	 * Calcule le temps de ponte de l'armée en fonction de la vitesse de ponte.
	 * @param {Integer} tdp - Vitesse de ponte (nombre de tours de pont).
	 * @returns {Integer} Nombre de secondes.
	 */
	getTemps(tdp) {
		return this._unite.reduce((acc, val, i) => { return acc + (val * TEMPS_UNITE[i] * Math.pow(0.9, tdp)) }, 0);
	}
	/**
	 * Calcule le nombre de points de vie de base.
	 * @returns {Integer} Points de vie hors bonus.
	 */
	getBaseVie() {
		return this._unite.reduce((acc, val, i) => { return acc + (val * VIE_UNITE[i]) }, 0);
	}
	/**
	 * Calcule le nombre de points de vie bonus.
	 * @param {Integer} bonus - Bonus de vie (en pourcentage).
	 * @returns {Integer} Points de vie avec bonus.
	 */
	getBonusVie(bonus) {
		return Math.round(this.getBaseVie() * bonus / 10);
	}
	/**
	 * Calcule le nombre de points de vie bonus du lieu.
	 * @private
	 * @param {Integer} bonus - Bonus de vie (en pourcentage).
	 * @param {Integer} lieu - Lieu (domicile ou loge).
	 * @returns {Integer} Points de vie avec bonus du lieu.
	 */
	#getBonusLieuVie(bonus, lieu) {
		if (lieu == LIEU.DOME)
			return Math.round(this.getBaseVie() * ((bonus + 2) / 20));
		if (lieu == LIEU.LOGE)
			return Math.round(this.getBaseVie() * (((bonus + 2) * 3) / 20));
		else
			return 0;
	}
	/**
	 * Calcule le nombre total de points de vie de l'armée.
	 * @param {Integer} bonus - Bonus de vie (en pourcentage).
	 * @param {Integer} [lieu=LIEU.TERRAIN] - Lieu appliquant un bonus de vie.
	 * @param {Integer} [bonusLieu=0] - Bonus du lieu.
	 * @returns {Integer} Somme des points de vie de l'armée.
	 */
	getTotalVie(bonus, lieu = LIEU.TERRAIN, bonusLieu = 0) {
		return this.getBaseVie() + this.getBonusVie(bonus) + this.#getBonusLieuVie(bonusLieu, lieu);
	}
	/**
	 * Calcule le nombre de points de vie de base hors XP.
	 * @returns {Integer} Somme des points de vie des unités sans XP.
	 */
	getNonXpBaseVie() {
		let tabNonXp = [1, 2, 4, 5, 6, 8, 11, 13];
		return this._unite.reduce((acc, val, i) => { return tabNonXp.includes(i) ? acc + val * VIE_UNITE[i] : acc }, 0);
	}
	/**
	 * Calcule le nombre de points de vie bonus hors XP.
	 * @private
	 * @param {Integer} bonus - Bonus de vie (en pourcentage).
	 * @returns {Integer} Points de vie avec bonus hors XP.
	 */
	#getNonXPBonusVie(bonus) {
		return Math.round(this.getNonXpBaseVie() * bonus / 10);
	}
	/**
	 * Calcule le nombre total de points de vie hors XP.
	 * @param {Integer} bonus - Bonus de vie (en pourcentage).
	 * @returns {Integer} Somme des points de vie hors XP.
	 */
	getNonXpTotalVie(bonus) {
		return this.getNonXpBaseVie() + this.#getNonXPBonusVie(bonus);
	}
	/**
	 * Calcule le nombre de points d'attaque de base.
	 * @returns {Integer} Points d'attaque hors bonus.
	 */
	getBaseAtt() {
		return this._unite.reduce((acc, val, i) => { return acc + (val * ATT_UNITE[i]) }, 0);
	}
	/**
	 * Calcule le nombre de points d'attaque avec bonus.
	 * @private
	 * @param {Integer} bonus - Bonus d'attaque (en pourcentage).
	 * @returns {Integer} Points d'attaque avec bonus.
	 */
	#getBonusAtt(bonus) {
		return Math.round(this.getBaseAtt() * bonus / 10);
	}
	/**
	 * Calcule le nombre total de points d'attaque de l'armée.
	 * @param {Integer} bonus - Bonus d'attaque (en pourcentage).
	 * @returns {Integer} Somme des points d'attaque de l'armée.
	 */
	getTotalAtt(bonus) {
		return this.getBaseAtt() + this.#getBonusAtt(bonus);
	}
	/**
	 * Calcule le nombre de points d'attaque de base hors XP.
	 * @returns {Integer} Somme des points d'attaque des unités sans XP.
	 */
	getNonXpBaseAtt() {
		let tabNonXp = [1, 2, 4, 5, 6, 8, 11, 13];
		return this._unite.reduce((acc, val, i) => { return tabNonXp.includes(i) ? acc + val * ATT_UNITE[i] : acc }, 0);
	}
	/**
	 * Calcule le nombre de points d'attaque avec bonus hors XP.
	 * @private
	 * @param {Integer} bonus - Bonus d'attaque (en pourcentage).
	 * @returns {Integer} Points d'attaque avec bonus hors XP.
	 */
	#getNonXPBonusAtt(bonus) {
		return Math.round(this.getNonXpBaseAtt() * bonus / 10);
	}
	/**
	 * Calcule le nombre total de points d'attaque hors XP.
	 * @param {Integer} bonus - Bonus d'attaque (en pourcentage).
	 * @returns {Integer} Somme des points d'attaque hors XP.
	 */
	getNonXpTotalAtt(bonus) {
		return this.getNonXpBaseAtt() + this.#getNonXPBonusAtt(bonus);
	}
	/**
	 * Calcule le nombre de points de défense de base.
	 * @returns {Integer} Points de défense hors bonus.
	 */
	getBaseDef() {
		return this._unite.reduce((acc, val, i) => { return acc + (val * DEF_UNITE[i]) }, 0);
	}
	/**
	 * Calcule le nombre de points de défense avec bonus.
	 * @private
	 * @param {Integer} bonus - Bonus de défense (en pourcentage).
	 * @returns {Integer} Points de défense avec bonus.
	 */
	#getBonusDef(bonus) {
		return Math.round(this.getBaseDef() * bonus / 10);
	}
	/**
	 * Calcule le nombre total de points de défense de l'armée.
	 * @param {Integer} bonus - Bonus de défense (en pourcentage).
	 * @returns {Integer} Somme des points de défense de l'armée.
	 */
	getTotalDef(bonus) {
		return this.getBaseDef() + this.#getBonusDef(bonus);
	}
	/**
	 * Calcule le nombre de points de défense de base hors XP.
	 * @returns {Integer} Somme des points de défense des unités sans XP.
	 */
	getNonXpBaseDef() {
		let tabNonXp = [1, 2, 4, 5, 6, 8, 11, 13];
		return this._unite.reduce((acc, val, i) => { return tabNonXp.includes(i) ? acc + val * DEF_UNITE[i] : acc }, 0);
	}
	/**
	 * Calcule le nombre de points de défense avec bonus hors XP.
	 * @private
	 * @param {Integer} bonus - Bonus de défense (en pourcentage).
	 * @returns {Integer} Points de défense avec bonus hors XP.
	 */
	#getNonXPBonusDef(bonus) {
		return Math.round(this.getNonXpBaseDef() * bonus / 10);
	}
	/**
	 * Calcule le nombre total de points de défense hors XP.
	 * @param {Integer} bonus - Bonus de défense (en pourcentage).
	 * @returns {Integer} Somme des points de défense hors XP.
	 */
	getNonXpTotalDef(bonus) {
		return this.getNonXpBaseDef() + this.#getNonXPBonusDef(bonus);
	}
	/**
	 * Calcule la consommation en nourriture de l'armée.
	 * @param {Integer} lieu - Lieu (domicile, loge ou terrain).
	 * @returns {Integer} Consommation de l'armée.
	 */
	getConsommation(lieu) {
		return this._unite.reduce((acc, val, i) => { return acc + (val * COUT_UNITE[i] * 0.05 * lieu) }, 0);
	}
	/**
	 * Modifie le nombre de JSN de l'armée.
	 * @param {Integer} nbr - Nombre de JSN à soustraire.
	 */
	setJSN(nbr) {
		this._unite[1] = this.#nbrJSN - nbr;
	}

	/* ------------------------------------------------------------------ */
	/* ---- Méthode pour chasser ---------------------------------------- */
	/* ------------------------------------------------------------------ */

	/**
	 * Calcule le nombre de chasse et le terrain par chasse en fonction de la difficulté du terrain de départ et du nombre de chasse restante.
	 * @private
	 * @async
	 * @param {Integer} tdcDep - Terrestre de départ.
	 * @param {Float} diffChasse - Difficulté cible de la chasse.
	 * @param {Integer} [fixNB] - Nombre de chasse fixé (si non défini, calculé).
	 * @param {Integer} [fixHF] - Terrain de chasse fixé (si non défini, calculé).
	 * @param {Integer} reste - Nombre de chasses maximum.
	 * @returns {Promise<Object>} Objet avec le nombre de chasse et le terrain par chasse.
	 */
	async #calculChasse(tdcDep, diffChasse, fixNB, fixHF, reste) {
		let iHuntCm2 = fixHF ? fixHF : Math.round(tdcDep * 3 / 10);
		let iHuntNb = fixNB ? fixNB : 1;
		// Essayer de fixer le nombre de chasse.
		if (!fixNB)
			while (await this.#calculRatio(tdcDep, iHuntNb + 1, iHuntCm2) >= diffChasse && iHuntNb < reste)
				iHuntNb += 1;
		// Si la chasse est trop difficile, essayer de réduire le nombre de chasse.
		if (!fixHF) {
			let bBoucle = (iHuntCm2 > 500000000000);
			for (let j = 500000000000; j > 4; j = j / 10) {
				bBoucle = (iHuntCm2 > j);
				if (bBoucle)
					bBoucle = (await this.#calculRatio(tdcDep, iHuntNb, iHuntCm2 - j) < diffChasse && iHuntCm2 > 1);
				while (bBoucle) {
					iHuntCm2 -= j;
					bBoucle = iHuntCm2 > j;
					if (bBoucle)
						bBoucle = (await this.#calculRatio(tdcDep, iHuntNb, iHuntCm2 - j) < diffChasse && iHuntCm2 > 1);
				}
			}
			bBoucle = iHuntCm2 > 1;
			if (bBoucle)
				bBoucle = (await this.#calculRatio(tdcDep, iHuntNb, iHuntCm2 - 1) < diffChasse && iHuntCm2 > 1);
			while (bBoucle) {
				iHuntCm2 -= 1;
				bBoucle = iHuntCm2 > 1;
				if (bBoucle)
					bBoucle = (await this.#calculRatio(tdcDep, iHuntNb, iHuntCm2 - 1) < diffChasse && iHuntCm2 > 1);
			}
			// Si la chasse est plus facile que spécifié, essayer d'augmenter le nombre de chasse.
			for (let j = 5000000000000; j > 4; j = j / 10)
				while (await this.#calculRatio(tdcDep, iHuntNb, iHuntCm2 + j) >= diffChasse)
					iHuntCm2 += j;
			while (await this.#calculRatio(tdcDep, iHuntNb, iHuntCm2 + 1) >= diffChasse)
				iHuntCm2 += 1;
		}
		return { "NB": iHuntNb, "HF": iHuntCm2 };
	}
	/**
	 * Calcule le ratio de force entre la force de frappe et la difficulté.
	 * @private
	 * @async
	 * @param {Integer} tdcDep - Terrestre de départ.
	 * @param {Integer} nbChasse - Nombre de chasses.
	 * @param {Integer} terrainChasse - Terrain de chasse.
	 * @returns {Promise<Float>} Ratio de la chasse.
	 */
	async #calculRatio(tdcDep, nbChasse, terrainChasse) {
		let recherches = await monProfilJoueur.lire('Niveaux Recherches');
		return this.getTotalAtt(recherches[2]) / this.#calculDifficulte(tdcDep, nbChasse, terrainChasse);
	}
	/**
	 * Calcule la référence du ratio donné en paramètre si la chasse est paramétrée manuellement.
	 * @private
	 * @param {Float} ratio - Ratio de la chasse.
	 * @returns {Float} Indice du ratio.
	 */
	#calculRefRatio(ratio) {
		return RATIO_CHASSE.reduce((prev, curr) => { return (Math.abs(curr - ratio) < Math.abs(prev - ratio) ? curr : prev); });
	}
	/**
	 * Calcule la difficulté de la chasse.
	 * @private
	 * @param {Integer} tdcDep - Terrestre de départ.
	 * @param {Integer} nbChasse - Nombre de chasses.
	 * @param {Integer} terrainChasse - Terrain de chasse.
	 * @returns {Float} Difficulté de la chasse.
	 */
	#calculDifficulte(tdcDep, nbChasse, terrainChasse) {
		let dDiff = 0, dStart;
		for (let iIter = 0; iIter < nbChasse; iIter++) {
			dStart = tdcDep + terrainChasse * iIter;
			dDiff += ((terrainChasse + dStart * 0.01) * (Math.pow(1.04, (Math.round(Math.log(dStart / 50) / Math.log(Math.pow(10, 0.1)))))) * 3);
		}
		return dDiff;
	}
	/**
	 * Calcule la difficulté de la chasse par chasse.
	 * @private
	 * @param {Integer} tdcDep - Terrestre de départ.
	 * @param {Integer} nbChasse - Nombre de chasses.
	 * @param {Integer} terrainChasse - Terrain de chasse.
	 * @returns {Array} Tableau des difficultés par chasse.
	 */
	#calculDifficultes(tdcDep, nbChasse, terrainChasse) {
		let dTabDiff = new Array(), dStart;
		for (let iIter = 0; iIter < nbChasse; iIter++) {
			dStart = tdcDep + terrainChasse * iIter;
			dTabDiff[iIter] = (terrainChasse + dStart * 0.01) * (Math.pow(1.04, (Math.round(Math.log(dStart / 50) / Math.log(Math.pow(10, 0.1)))))) * 3;
		}
		return dTabDiff;
	}
	/**
	 * Calcule les pertes minimales, maximales et moyennes en fonction de la difficulté de la chasse.
	 * @private
	 * @async
	 * @param {Float} ratioIndex - Indice du ratio.
	 * @param {Float} diff - Différence de difficulté.
	 * @returns {Promise<Object>} Les pertes MIN, MAX et AVG.
	 */
	async #calculPerte(ratioIndex, diff) {
		let recherches = await monProfilJoueur.lire('Niveaux Recherches');
		return { "MIN": (PERTE_MIN_CHASSE[ratioIndex]) * diff / (10 + recherches[1]) * 10, "MAX": (PERTE_MAX_CHASSE[ratioIndex]) * diff / (10 + recherches[1]) * 10, "AVG": (PERTE_MOY_CHASSE[ratioIndex]) * diff / (10 + recherches[1]) * 10 };
	}
	/**
	 * Répartit l'armée sur les chasses souhaitées.
	 * @private
	 * @param {Integer} nbChasse - Nombre de chasses.
	 * @param {Float} diff - Différence de difficulté.
	 * @param {Array} tabDiff - Difficultés par chasse.
	 * @param {Float} refMaxLoss - Perte maximale de référence.
	 * @param {Float} securityFactor - Facteur de sécurité.
	 */
	async #repartirUniteChasse(nbChasse, diff, tabDiff, refMaxLoss, securityFactor) {
		this.repartition = new Array();
		// Unités disponibles.
		let iTabAvailableUnits = this._unite.slice();

		for (let iHuntNum = nbChasse - 1; iHuntNum >= 0; iHuntNum--) {
			// Initialise unit array for this hunt.
			this.repartition[iHuntNum] = new Array(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
			// Base attack of units to send for this hunt.
			let iHuntBaseAtt = (tabDiff[iHuntNum] / diff) * this.getBaseAtt();
			// Check for available Xp-able units.
			let bXp = false;
			for (let j = 0; j < ORDRE_XP_CHASSE.length; j++)
				bXp = bXp || ((iTabAvailableUnits[ORDRE_XP_CHASSE[j]]) > 0);
			// Calculer le nombre YD. Si Xp : Max * facteur, sinon répartir
			// between lasting hunts according to difficulty.
			if (bXp) {
				let recherches = await monProfilJoueur.lire('Niveaux Recherches');
				this.repartition[iHuntNum][1] = Math.round(refMaxLoss * tabDiff[iHuntNum] / (10 + recherches[1]) * 10 * securityFactor);
			} else {
				let iDiffLet = tabDiff[iHuntNum];
				for (let iHL = iHuntNum - 1; iHL >= 0; iHL--)
					iDiffLet += tabDiff[iHL];
				this.repartition[iHuntNum][1] = Math.round(iTabAvailableUnits[1] * tabDiff[iHuntNum] / iDiffLet);
			}
			// Gérer la dernière chasse et vérifier que le tour ne donne pas plus d'unités que disponible
			// than available.
			if (!iHuntNum || this.repartition[iHuntNum][1] > iTabAvailableUnits[1] || this.repartition[iHuntNum][1] < 0)
				this.repartition[iHuntNum][1] = iTabAvailableUnits[1];
			// Diminuer la YD restante du montant alloué à cette chasse.
			iTabAvailableUnits[1] -= this.repartition[iHuntNum][1];
			// Diminuer aussi les Att requis pour cette chasse
			iHuntBaseAtt -= (this.repartition[iHuntNum][1] * ATT_UNITE[1]);
			// Répartir les autres unités.
			for (let j = 0; j < 13; j++) {
				// Obtenir l'index de l'unité dans l'ordre de dispatch.
				let u = ORDRE_UNITE_CHASSE[j];
				if (iTabAvailableUnits[u] > 0 && iHuntBaseAtt > 0) {
					if (iTabAvailableUnits[u] * ATT_UNITE[u] > iHuntBaseAtt)
						this.repartition[iHuntNum][u] = Math.round(iHuntBaseAtt / ATT_UNITE[u]);
					else
						this.repartition[iHuntNum][u] = iTabAvailableUnits[u];
					// Gérer la dernière chasse et vérifier que le tour ne donne pas plus
					// more unit than available.
					if (!iHuntNum || this.repartition[iHuntNum][u] > iTabAvailableUnits[u] || this.repartition[iHuntNum][u] < 0)
						this.repartition[iHuntNum][u] = iTabAvailableUnits[u];
					// Diminuer les unités restantes
					iTabAvailableUnits[u] -= this.repartition[iHuntNum][u];
					// Diminuer aussi les Att requis pour cette chasse
					iHuntBaseAtt -= (this.repartition[iHuntNum][u] * ATT_UNITE[u]);
				}
			}
			// Si il maque de la force de frappe, malgré le placement des unités on utilise des JSN
			//			if(iHuntBaseAtt > 0){
			//				this.repartition[iHuntNum][0] += Math.round(iHuntBaseAtt / ATT_UNITE[1]);
			//                if(!iHuntNum || this.repartition[iHuntNum][0] > iTabAvailableUnits[0] || this.repartition[iHuntNum][0] < 0)
			//				    this.repartition[iHuntNum][0] = iTabAvailableUnits[0];
			//				iTabAvailableUnits[0] -= this.repartition[iHuntNum][0];
			//			}
		}
	}
	/**
	 * Simule la répartition de l'armée sur les chasses demandées.
	 * @async
	 * @param {Integer} tdcDep - Terrestre de départ.
	 * @param {Integer} nbChasse - Nombre de chasses.
	 * @param {Integer} terrainChasse - Terrain de chasse.
	 * @param {Float} diffChasse - Difficulté cible de la chasse.
	 * @param {Integer} [fixNB] - Nombre de chasse fixé (si non défini, calculé).
	 * @param {Integer} [fixHF] - Terrain de chasse fixé (si non défini, calculé).
	 * @param {Integer} reste - Nombre de chasses maximum.
	 * @returns {Promise<Object>} Résultat de la simulation (repartition, nbChasse, terrainChasse, ratio, ratioRef, iTabPerte).
	 */
	async simulerChasse(tdcDep, nbChasse, terrainChasse, diffChasse, fixNB, fixHF, reste) {
		let iTabChasse = await this.#calculChasse(tdcDep, diffChasse, fixNB, fixHF, reste), dDiff = this.#calculDifficulte(tdcDep, iTabChasse["NB"], iTabChasse["HF"]), iTabPerte = await this.#calculPerte(RATIO_CHASSE.indexOf(parseFloat(diffChasse)), dDiff);
		if ($j("#o_chasseNbrAuto").is(':checked')) {
			$j("#o_chasseNbr").spinner("value", iTabChasse["NB"]);
			nbChasse = iTabChasse["NB"];
		}
		if ($j("#o_chasseTDCRepAuto").is(':checked')) {
			$j("#o_chasseTDCRep").spinner("value", iTabChasse["HF"]);
			terrainChasse = iTabChasse["HF"];
		}
		let ratio = await this.#calculRatio(tdcDep, nbChasse, terrainChasse);
		await this.#repartirUniteChasse(nbChasse, this.#calculDifficulte(tdcDep, nbChasse, terrainChasse), this.#calculDifficultes(tdcDep, nbChasse, terrainChasse), PERTE_MAX_CHASSE[RATIO_CHASSE.indexOf(this.#calculRefRatio(ratio))], 1.0);
		return { repartition: this.repartition, nbChasse: nbChasse, terrainChasse: terrainChasse, ratio: ratio, ratioRef: this.#calculRefRatio(ratio).toFixed(1), iTabPerte: iTabPerte };
	}
	/**
	 * Envoie une chasse sur le forum.
	 * @param {Integer} terrainChasse - Terrain de la chasse.
	 * @param {Integer} nbChasse - Nombre de chasses.
	 * @param {Integer} indice - Index de la chasse à envoyer.
	 * @param {Integer} intervalle - Intervalle (ms) entre deux envois.
	 * @param {String} securite - Sécurité de l'envoi (clé=valeur).
	 */
	envoyerChasse(terrainChasse, nbChasse, indice, intervalle, securite) {
		if (indice < nbChasse) {
			let donnees = {};
			donnees["" + securite.split("=")[0]] = securite.split("=")[1];
			donnees["ChoixArmee"] = "1";
			donnees["AcquerirTerrain"] = terrainChasse;
			donnees["unite1"] = this.repartition[indice][1];
			donnees["unite2"] = this.repartition[indice][2];
			donnees["unite3"] = this.repartition[indice][3];
			donnees["unite4"] = this.repartition[indice][4];
			donnees["unite5"] = this.repartition[indice][5];
			donnees["unite6"] = this.repartition[indice][6];
			donnees["unite7"] = this.repartition[indice][8];
			donnees["unite8"] = this.repartition[indice][9];
			donnees["unite9"] = this.repartition[indice][10];
			donnees["unite10"] = this.repartition[indice][11];
			donnees["unite11"] = this.repartition[indice][13];
			donnees["unite12"] = this.repartition[indice][14];
			donnees["unite13"] = this.repartition[indice][12];
			donnees["unite14"] = this.repartition[indice][7];
			// Requête
			$j.post("https://" + Utils.serveur + ".fourmizzz.fr/AcquerirTerrain.php", donnees, (data) => {
				if (data.indexOf("La chasse est lancée.") > -1)
					$j("#o_simulationChasse tr:eq(" + (indice + 1) + ")").html(`<td class='green'>${indice + 1}</td><td colspan='14' class='green'>La chasse est lancée.</td>`);
				else
					$j("#o_simulationChasse tr:eq(" + (indice + 1) + ")").html(`<td class='red'>${indice + 1}</td><td colspan='14' class='red'>La chasse n'a pas pu être lancée.</td>`);
				setTimeout(() => { this.envoyerChasse(terrainChasse, nbChasse, ++indice, intervalle, securite); }, intervalle);
			});
		} else // On a fini, on recharge la page
			location.reload();
	}

	/* ------------------------------------------------------------------ */
	/* ---- Méthode pour Flooder ---------------------------------------- */
	/* ------------------------------------------------------------------ */

	/**
	 * Place l'antisonde sur la cible lors d'une simulation de flood.
	 * @private
	 * @param {Object} donneesFlood - Données de la simulation de flood.
	 */
	#placeAntisonde(donneesFlood) {
		if (donneesFlood.attaques[0]) {
			let priseMax = Math.floor(donneesFlood.tdcCible * 0.2);
			priseMax = donneesFlood.attaques[0] > priseMax ? priseMax : donneesFlood.attaques[0];
			donneesFlood.tdcAtt += priseMax;
			donneesFlood.tdcCible -= priseMax;
			donneesFlood.unite -= donneesFlood.attaques[0];
			donneesFlood.reste--;
		}
		// on place l'antisonde quand même pour garder l'ordre
		this.floods.push(donneesFlood.attaques[0]);
	}
	/**
	 * Place les unités selon la méthode standard (prise par unité).
	 * @private
	 * @param {Object} donneesFlood - Données de la simulation de flood.
	 */
	#standardFlood(donneesFlood) {
		let prise = 0, priseMax = 0;
		for (let i = 1; i < donneesFlood.attaques.length; i++) {
			prise = donneesFlood.unite >= donneesFlood.attaques[i] ? donneesFlood.attaques[i] : donneesFlood.unite;
			priseMax = Math.floor(donneesFlood.tdcCible * 0.2);
			priseMax = prise > priseMax ? priseMax : prise;
			this.floods.push(prise);
			donneesFlood.tdcAtt += priseMax;
			donneesFlood.tdcCible -= priseMax;
			donneesFlood.unite -= prise;
			donneesFlood.reste--;
			if (donneesFlood.unite <= 0 || donneesFlood.reste == 0) break;
		}
	}
	/**
	 * Place les unités selon la méthode optimisée (20% du disponible par vague).
	 * @private
	 * @param {Object} donneesFlood - Données de la simulation de flood.
	 */
	#optimiserFlood(donneesFlood) {
		let prise = 0;
		// -20% -20% -20%
		while (donneesFlood.tdcAtt < Math.floor(donneesFlood.tdcCible * 1.4) && donneesFlood.reste > 0) {
			prise = Math.floor(donneesFlood.tdcCible * 0.2);
			prise = donneesFlood.unite >= prise ? prise : donneesFlood.unite;
			this.floods.push(prise);
			donneesFlood.tdcAtt += prise;
			donneesFlood.tdcCible -= prise;
			donneesFlood.unite -= prise;
			donneesFlood.reste--;
			if (donneesFlood.unite <= 0) return;
		}
		if (donneesFlood.reste > 1) { // limite
			let limite = Math.floor((donneesFlood.tdcCible * 2 - donneesFlood.tdcAtt) / 3) - 1;
			limite = limite && donneesFlood.unite >= limite ? limite : donneesFlood.unite;
			this.floods.push(limite);
			donneesFlood.tdcAtt += limite;
			donneesFlood.tdcCible -= limite;
			donneesFlood.unite -= limite;
			donneesFlood.reste--;
			if (donneesFlood.unite <= 0) return;
		}
		if (donneesFlood.reste > 0) { // dernier
			prise = Math.floor(donneesFlood.tdcCible * 0.2);
			prise = donneesFlood.unite >= prise ? prise : donneesFlood.unite;
			this.floods.push(prise);
			donneesFlood.tdcAtt += prise;
			donneesFlood.tdcCible -= prise;
			donneesFlood.unite -= prise;
			donneesFlood.reste--;
		}
	}
	/**
	 * Place les unités selon la méthode dégressive (20% du disponible par vague).
	 * @private
	 * @param {Object} donneesFlood - Données de la simulation de flood.
	 */
	#degressifFlood(donneesFlood) {
		let prise = 0, nbFlood = donneesFlood.reste;
		for (let i = 0; i < nbFlood; i++) {
			prise = Math.floor(donneesFlood.tdcCible * 0.2);
			prise = donneesFlood.unite >= prise ? prise : donneesFlood.unite;
			this.floods.push(prise);
			donneesFlood.tdcAtt += prise;
			donneesFlood.tdcCible -= prise;
			donneesFlood.unite -= prise;
			donneesFlood.reste--;
			if (donneesFlood.unite <= 0) break;
		}
	}
	/**
	 * Place les unités selon la méthode uniforme (même quantité par vague).
	 * @private
	 * @param {Object} donneesFlood - Données de la simulation de flood.
	 */
	#uniformeFlood(donneesFlood) {
		let prise = 0, priseMax = 0, nbFlood = donneesFlood.reste;
		for (let i = 0; i < nbFlood; i++) {
			prise = donneesFlood.unite >= donneesFlood.tdcUniforme ? donneesFlood.tdcUniforme : donneesFlood.unite;
			priseMax = Math.floor(donneesFlood.tdcCible * 0.2);
			priseMax = prise > priseMax ? priseMax : prise;
			this.floods.push(prise);
			donneesFlood.tdcAtt += priseMax;
			donneesFlood.tdcCible -= priseMax;
			donneesFlood.unite -= prise;
			donneesFlood.reste--;
			if (donneesFlood.unite <= 0) break;
		}
	}
	/**
	 * Répartit l'armée selon la répartition des floods.
	 * @private
	 */
	#repartirUniteFlood() {
		this.repartition = new Array();
		// Unités disponibles.
		let iTabAvailableUnits = this._unite.slice(), floods = this.floods.slice();
		floods.forEach((f, i, tabFloods) => {
			this.repartition[i] = new Array(15).fill(0);
			iTabAvailableUnits.forEach((unite, j, tabUnite) => {
				if (j === 0) return; // on ne flood pas avec des ouvrières
				if (unite) {
					this.repartition[i][j] = tabUnite[j] >= tabFloods[i] ? tabFloods[i] : tabUnite[j];
					tabFloods[i] -= this.repartition[i][j];
					tabUnite[j] -= this.repartition[i][j];
					if (!tabFloods[i]) return false;
				}
			});
		});
	}
	/**
	 * Simule le placement des unités pour une méthode de flood choisie.
	 * @param {Integer} tdcAtt - Temps actuel de l'armée attaquant.
	 * @param {Integer} tdcCible - Temps de la cible.
	 * @param {String} methode - Méthode de flood (0 manuel, 1 opti, 2 uniforme, 3 dégressive).
	 * @param {Array} attaques - Attaques prévues.
	 * @param {Integer} tdcUniforme - Quantité uniforme par flood.
	 * @param {Integer} reste - Nombre de floods.
	 * @param {Integer} indSupp - Index des unités supplémentaires, -1 si aucune.
	 * @returns {Array} La répartition des unités pour les floods.
	 */
	simulerFlood(tdcAtt, tdcCible, methode, attaques, tdcUniforme, reste, indSupp) {
		this.floods = new Array();
		// On a besoin d'un objet pour les différentes fonctions
		let data = { "attaques": attaques, "tdcUniforme": tdcUniforme, "tdcAtt": tdcAtt, "tdcCible": tdcCible, "unite": this.getSommeUnite(), "reste": reste }
		// Placement de l'antisonde
		this.#placeAntisonde(data);
		if (data.unite <= 0) return this.floods;
		// Placement selon la méthode
		switch (methode) {
			case "0": // defini manuellement
				this.#standardFlood(data);
				break;
			case "1": // Opti
				this.#optimiserFlood(data);
				break;
			case "2": // uniforme
				this.#uniformeFlood(data);
				break;
			case "3": // Degressive
				this.#degressifFlood(data);
				break;
			default:
				break;
		}
		// Placement de toute les unités si il en reste
		if (indSupp != -1 && data.unite > 0) this.floods[indSupp] += data.unite;
		// Dès qu'on simule, on prépare la répartition des unités pour le lancement
		this.#repartirUniteFlood();
		return this.floods;
	}
	/**
	 * Envoie un flood sur le forum.
	 * @param {Integer} idCible - Identifiant de la cible.
	 * @param {Integer} indice - Index du flood à envoyer.
	 * @param {String} securite - Sécurité de l'envoi (clé=valeur).
	 */
	envoyerFlood(idCible, indice, securite) {
		// On a encore des attaques à lancer
		if (indice < this.floods.length) {
			// Si l'attaque est différente de 0
			if (this.floods[indice]) {
				let donnees = {};
				donnees["" + securite.split("=")[0]] = securite.split("=")[1];
				donnees["ChoixArmee"] = "1";
				donnees["lieu"] = "1"; //$("input[name=o_domeFlood]:checked").val() == "Oui" ? "2" : "1";
				donnees["pseudoCible"] = $j("input[name=pseudoCible]").val();
				donnees["unite1"] = this.repartition[indice][1];
				donnees["unite2"] = this.repartition[indice][2];
				donnees["unite3"] = this.repartition[indice][3];
				donnees["unite4"] = this.repartition[indice][4];
				donnees["unite5"] = this.repartition[indice][5];
				donnees["unite6"] = this.repartition[indice][6];
				donnees["unite7"] = this.repartition[indice][8];
				donnees["unite8"] = this.repartition[indice][9];
				donnees["unite9"] = this.repartition[indice][10];
				donnees["unite10"] = this.repartition[indice][11];
				donnees["unite11"] = this.repartition[indice][13];
				donnees["unite12"] = this.repartition[indice][14];
				donnees["unite13"] = this.repartition[indice][12];
				donnees["unite14"] = this.repartition[indice][7];
				// Requête
				$j.post("https://" + Utils.serveur + ".fourmizzz.fr/ennemie.php?Attaquer=" + idCible, donnees, (data) => {
					let res = $j("<div/>").append(data).find("center:last").text();
					$j("#o_simulationFlood tr:eq(" + (indice + 2) + ")").addClass(res.indexOf("Vos troupes sont en marche") == -1 ? "red" : "green");
					setTimeout(() => { this.envoyerFlood(idCible, ++indice, securite); }, 1000);
				});
			} else // On passe à l'attaque suivante
				this.envoyerFlood(idCible, ++indice, securite);
		} else // On a fini, on recharge la page
			location.reload();
	}

	/* ------------------------------------------------------------------ */
	/* ---- Méthode pour les combats ------------------------------------ */
	/* ------------------------------------------------------------------ */

	/**
	 * Retire les unités du début de l'armée selon le nombre de pertes.
	 * @private
	 * @param {Integer} nbUnite - Nombre total d'unités à retirer.
	 */
	#retirerPerte(nbUnite) {
		// Tant que le total n'est pas 0, on retire les unités.
		this._unite.every((elt, ind) => {
			if (ind === 0) return true; // on ne perd pas d'ouvrières en combat
			if (elt >= nbUnite) {
				this._unite[ind] -= nbUnite;
				return false;
			} else {
				nbUnite -= elt;
				this._unite[ind] = 0;
				return true;
			}
		});
		return this;
	}

	/**
	 * Parse le HTML de la page Armee.php pour extraire les totaux d'unités (TDC + Dôme + Loge).
	 * @private
	 * @static
	 * @param {String} html - Contenu HTML de la page /Armee.php.
	 * @returns {Object} Un objet où les clés sont les noms des unités et les valeurs les quantités.
	 */
	static #parseHtml(html) {
		let unitesTotales = {};
		// Initialiser avec toutes les unités à 0 (y compris Ouvrière)
		NOM_UNITE.forEach(nom => {
			unitesTotales[nom] = 0;
		});

		let parsedHtml = $j("<div/>").append(html);
		parsedHtml.find(".simulateur tr[align='center']:lt(14)").each((i, elt) => {
			let nomUnite = $j(elt).find(".pas_sur_telephone").text();
			if (nomUnite && unitesTotales.hasOwnProperty(nomUnite)) {
				// Somme des unités TDC (col 3), Dôme (cols 4 à n-2), Loge (col n-1)
				// TDC
				unitesTotales[nomUnite] += numeral($j(elt).find("td:nth-child(3) span").text()).value() || 0;
				// Dôme (plus complexe car nombre variable de colonnes)
				$j(elt).find("td").slice(3, -2).each((i2, elt2) => {
					unitesTotales[nomUnite] += numeral($j(elt2).text()).value() || 0;
				});
				// Loge
				unitesTotales[nomUnite] += numeral($j(elt).find("td:nth-last-child(2)").text()).value() || 0;
			}
		});
		// Retourner seulement les unités qui ont une quantité > 0 pour alléger
		let unitesFinales = {};
		for (const [nom, qte] of Object.entries(unitesTotales)) {
			if (qte > 0) {
				unitesFinales[nom] = qte;
			}
		}
		return unitesFinales;
	}
});
