/*
 * Chasse.js
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour l'analyse d'un rapport de chasse.
*
* @class Chasse
*/
Utils.register(class Chasse {


	constructor(rc) {
		/**
		 * Le texte du rapport de chasse.
		 * @type {String}
		 */
		this._rc = rc;
		/**
		 * Armée adverse (toutes les armées du rapport).
		 * @type {Armee}
		 */
		this._armeeAv = new Armee();
		/**
		 * Armée adverse après le rapport.
		 * @type {Armee}
		 */
		this._armeePe = new Armee();
		/**
		 * Armée adverse après le rapport avec XP.
		 * @type {Armee}
		 */
		this._armeeAp = new Armee();
	}
	/**
	 * Retourne l'armée adverse (avant le rapport).
	 * @returns {Armee}
	 */
	get armeeAv() {
		return this._armeeAv;
	}
	/**
	 * Retourne l'armée adverse après le rapport.
	 * @returns {Armee}
	 */
	get armeePe() {
		return this._armeePe;
	}
	/**
	 * Retourne l'armée adverse après le rapport avec XP.
	 * @returns {Armee}
	 */
	get armeeAp() {
		return this._armeeAp;
	}
	/**
	 * Calcule le niveau d'armes en fonction des degats.
	 * @private
	 * @param {Integer} base - Points de base des armées.
	 * @param {Integer} bonus - Points de bonus des armées.
	 * @returns {Integer} Le niveau d'armes.
	 */
	#calculArmes(base, bonus) {
		return Math.round(bonus / base * 10);
	}
	/**
	 * Calcule le niveau du bouclier.
	 * @private
	 * @param {Integer} degat - Dégâts infligés.
	 * @param {Object} armee1 - Première armée.
	 * @param {Object} armee2 - Deuxième armée.
	 * @returns {Integer} Le niveau de bouclier.
	 */
	#calculBouclier(degat, armee1, armee2) {
		let viePerdue = armee1.getBaseVie() - armee2.getBaseVie();
		return Math.round(((degat - viePerdue) / viePerdue) * 10);
	}
	/**
	 * Retourne l'armée en retirant d'après le rapport les unités perdues suivant le texte.
	 * @private
	 * @param {Object} armee - L'armée à filtrer.
	 * @returns {Object} armee perdue
	 */
	#retirePerte(armee) {
		let res = new Armee(), tmp = this._rc.split("et en tue"), total = 0;
		res.unite = armee.unite.slice(0);
		// Si le rc à plusieurs tours on additionne d'abord les pertes.
		for (let i = 1; i < tmp.length; total += parseInt(tmp[i++].split('.')[0].replace(/ /g, '')));
		// Tant que le total n'est pas 0 on retire les unités
		for (let i = 1; i < 15; i++) {
			if (res.unite[i] >= total) {
				res.unite[i] -= total;
				break;
			} else {
				total -= res.unite[i];
				res.unite[i] = 0;
			}
		}
		return res;
	}
	/**
	 * Retourne l'armée en ajoutant l'xp.
	 * @private
	 * @param {Object} armee - L'armée à enrichir.
	 * @returns {Object} armee avec XP
	 */
	#ajouteXP(armee) {
		let res = new Armee(), tmp = this._rc.split("- "), tableXP = [-1, 2, 3, -1, 5, 10, 7, -1, 9, -1, -1, 12, -1, 14, -1];
		res.unite = armee.unite.slice(0);
		// Pour chaque type d'unités qui a du XP.
		for (let i = 1, l = tmp.length; i < l; i++) {
			let uniteXP = NOM_UNITE.indexOf(tmp[i].replace(/[0-9]/g, '').split("sont")[0].replace(/s /g, ' ').trim()), qteXP = parseInt(tmp[i].replace(/ /g, ''));
			if (uniteXP > 0) {
				res.unite[uniteXP] -= qteXP;
				res.unite[tableXP[uniteXP]] += qteXP;
			}
		}
		return res;
	}
	/**
	 * Récupère l'armée, les pertes et l'xp d'un rapport de chasse.
	 * @returns {boolean} Vrai si le rapport a bien été analysé.
	 */
	analyse() {
		let motCle = new Array("Troupes en attaque : ", "et en tue");
		if (motCle.some((substring) => { return this._rc.includes(substring); })) {
			this._armeeAv.parseArmee(this._rc.split("Troupes en attaque : ")[1].split(".")[0]);
			this._armeePe = this.#retirePerte(this._armeeAv);
			this._armeeAp = this.#ajouteXP(this._armeePe);
			return true;
		}
		return false;
	}
	/**
	 * Ajoute les données des chasses pour faire un bilan.
	 * @param {Object} chasse - La chasse à ajouter.
	 * @returns {Chasse} L'instance.
	 */
	ajoute(chasse) {
		for (let i = 0; i < 15; i++) {
			this._armeeAv.unite[i] += chasse.armeeAv.unite[i];
			this._armeePe.unite[i] += chasse.armeePe.unite[i];
			this._armeeAp.unite[i] += chasse.armeeAp.unite[i];
		}
		return this;
	}
	/**
	 * Génère le HTML de la messagerie pour le bilan des chasses.
	 * @returns {Promise<String>} Le HTML de la messagerie.
	 */
	async toHTMLMessagerie() {
		let recherches = await monProfilJoueur.lire('Niveaux Recherches');
		let tdp = await monProfilJoueur.getTDP(),
			sommeUnite = this._armeePe.getSommeUnite() - this._armeeAv.getSommeUnite(),
			baseAtt = this._armeeAp.getBaseAtt() - this._armeeAv.getBaseAtt(),
			baseDef = this._armeeAp.getBaseDef() - this._armeeAv.getBaseDef(),
			baseVie = this._armeeAp.getBaseVie() - this._armeeAv.getBaseVie(),
			bonusAtt = this._armeeAp.getTotalAtt(recherches[2]) - this._armeeAv.getTotalAtt(recherches[2]),
			bonusDef = this._armeeAp.getTotalDef(recherches[2]) - this._armeeAv.getTotalDef(recherches[2]),
			bonusVie = this._armeeAp.getTotalVie(recherches[1]) - this._armeeAv.getTotalVie(recherches[1]),
			pAtt = (baseAtt * 100 / this._armeeAv.getBaseAtt()).toFixed(2),
			pDef = (baseDef * 100 / this._armeeAv.getBaseDef()).toFixed(2),
			pVie = (baseVie * 100 / this._armeeAv.getBaseVie()).toFixed(2);
		return `<p class='retour'>Perte HOF : ${Utils.intToTime(this._armeeAv.getTemps(0) - this._armeePe.getTemps(0))} - Perte (TDP ${tdp}) : ${Utils.intToTime(this._armeeAv.getTemps(tdp) - this._armeePe.getTemps(tdp))}</p>
            <table class='o_tabAnalyse right' cellspacing='0'>
			<tr><td><img width='35' src='images/icone/icone_ouvriere.png' alt='nb_unite'/></td><td colspan='2' style='padding-left:10px'>${numeral(sommeUnite).format()}</td><td style='padding-left:10px'>${(sommeUnite * 100 / this._armeeAv.getSommeUnite()).toFixed(2)}%</td></tr>
			<tr><td>${IMG_VIE}</td><td class='right'>${(baseVie > 0 ? "+" : "") + numeral(baseVie).format()}(HB)</td><td class='right'>${(bonusVie > 0 ? "+" : "") + numeral(bonusVie).format()}(AB)</td><td style='padding-left:10px'>${(pVie > 0 ? "+" : "") + pVie}%</td></tr>
			<tr><td>${IMG_ATT}</td><td style='padding-left:10px' class='right'>${(baseAtt > 0 ? "+" : "") + numeral(baseAtt).format()}(HB)</td><td style='padding-left:10px' class='right'>${(bonusAtt > 0 ? "+" : "") + numeral(bonusAtt).format()}(AB)</td><td style='padding-left:10px'>${(pAtt > 0 ? "+" : "") + pAtt}%</td></tr>
			<tr><td>${IMG_DEF}</td><td class='right'>${(baseDef > 0 ? "+" : "") + numeral(baseDef).format()}(HB)</td><td class='right'>${(bonusDef > 0 ? "+" : "") + numeral(bonusDef).format()}(AB)</td></td><td style='padding-left:10px'>${(pDef > 0 ? "+" : "") + pDef}%</td></tr>
			</table>`;
	}
	/**
	 * Génère le HTML de la boîte pour le bilan des chasses.
	 * @param {boolean} bVisible - Indique si le contenu est visible.
	 * @returns {Promise<String>} Le HTML de la boîte.
	 */
	async toHTMLBoite(bVisible) {
		const recherches = await monProfilJoueur.lire('Niveaux Recherches');
		const diffNbr = this._armeeAp.getSommeUnite() - this._armeeAv.getSommeUnite();
		const diffVie = this._armeeAp.getTotalVie(recherches[1]) - this._armeeAv.getTotalVie(recherches[1]);
		const diffAtt = this._armeeAp.getTotalAtt(recherches[2]) - this._armeeAv.getTotalAtt(recherches[2]);
		const diffDef = this._armeeAp.getTotalDef(recherches[2]) - this._armeeAv.getTotalDef(recherches[2]);

		const sommeAv = this._armeeAv.getSommeUnite() || 1;
		const vieAv = this._armeeAv.getTotalVie(recherches[1]) || 1;
		const attAv = this._armeeAv.getTotalAtt(recherches[2]) || 1;
		const defAv = this._armeeAv.getTotalDef(recherches[2]) || 1;

		let html = `<tr ${bVisible ? "" : "style='display:none'"}><td><img height='20' src='images/icone/fourmi.png'/></td><td>${numeral(this._armeeAv.getSommeUnite()).format()}</td><td><img height='20' src='images/icone/fourmi.png'/></td><td>${numeral(diffNbr).format("+0,0")} (${numeral(diffNbr / sommeAv).format("+0.00%")})</td><td><img height='20' src='images/icone/fourmi.png'/></td><td>${numeral(this._armeeAp.getSommeUnite()).format()}</td></tr>
            <tr ${bVisible ? "" : "style='display:none'"}><td>${IMG_VIE}</td><td>${numeral(this._armeeAv.getTotalVie(recherches[1])).format()}</td><td>${IMG_VIE}</td><td>${numeral(diffVie).format("+0,0")} (${numeral(diffVie / vieAv).format("+0.00%")})</td><td>${IMG_VIE}</td><td>${numeral(this._armeeAp.getTotalVie(recherches[1])).format()}</td></tr>
			<tr ${bVisible ? "" : "style='display:none'"}><td>${IMG_ATT}</td><td>${numeral(this._armeeAv.getTotalAtt(recherches[2])).format()}</td><td>${IMG_ATT}</td><td>${numeral(diffAtt).format("+0,0")} (${numeral(diffAtt / attAv).format("+0.00%")})</td><td>${IMG_ATT}</td><td>${numeral(this._armeeAp.getTotalAtt(recherches[2])).format()}</td></tr>
			<tr ${bVisible ? "" : "style='display:none'"}><td>${IMG_DEF}</td><td>${numeral(this._armeeAv.getTotalDef(recherches[2])).format()}</td><td>${IMG_DEF}</td><td>${numeral(diffDef).format("+0,0")} (${numeral(diffDef / defAv).format("+0.00%")})</td><td>${IMG_DEF}</td><td>${numeral(this._armeeAp.getTotalDef(recherches[2])).format()}</td></tr>`;
		return html;
	}
});
