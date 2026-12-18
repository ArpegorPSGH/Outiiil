/*
 * ParametreUI.js
 * Hraesvelg
 **********************************************************************/

/**
 * Classe permettant la gestion des paramètres de l'interface (paramètres UI).
 *
 * @class ParametreUI
 */
Utils.register(class ParametreUI {
    /**
     * Construit un paramètre UI.
     * @param {String} id - Identifiant du paramètre.
     * @param {String} libelle - Libellé du paramètre.
     * @param {String} [type=""] - Type du paramètre (input, select, checkbox, color ou number).
     * @param {String|Array|Boolean} [valeur=""] - Valeur initiale du paramètre.
     * @param {Array} [valeurPossible=[]] - Valeurs possibles (cas d'un select).
     */
    constructor(id, libelle, type = "", valeur = "", valeurPossible = []) {
        /**
         * Identifiant du paramètre.
         * @type {String}
         */
        this._id = id;
        /**
         * Libellé du paramètre.
         * @type {String}
         */
        this._libelle = libelle;
        /**
         * Type du paramètre : input, select, checkbox, color ou number.
         * @type {String}
         */
        this._type = type;
        /**
         * Valeur du paramètre.
         * @type {String|Array|Boolean}
         */
        this._valeur = valeur;
        /**
         * Valeurs possibles dans le cas d'un select.
         * @type {Array}
         */
        this._valeurPossible = valeurPossible;
    }
    /**
     * Retourne l'identifiant du paramètre.
     * @returns {String}
     */
    get id() {
        return this._id;
    }
    /**
     * Retourne le libellé du paramètre.
     * @returns {String}
     */
    get libelle() {
        return this._libelle;
    }
    /**
     * Définit le libellé du paramètre.
     * @param {String} newLibelle - Nouveau libellé.
     */
    set libelle(newLibelle) {
        this._libelle = newLibelle;
    }
    /**
     * Retourne le type du paramètre.
     * @returns {String}
     */
    get type() {
        return this._type;
    }
    /**
     * Définit le type du paramètre.
     * @param {String} newType - Nouveau type.
     */
    set type(newType) {
        this._type = newType;
    }
    /**
     * Retourne la valeur du paramètre.
     * @returns {String|Array|Boolean}
     */
    get valeur() {
        return this._valeur;
    }
    /**
     * Définit la valeur du paramètre.
     * @param {String|Array|Boolean} newValeur - Nouvelle valeur.
     */
    set valeur(newValeur) {
        this._valeur = newValeur;
    }
    /**
     * Retourne les valeurs possibles du paramètre.
     * @returns {Array}
     */
    get valeurPossible() {
        return this._valeurPossible;
    }
    /**
     * Définit les valeurs possibles du paramètre.
     * @param {Array} newPossible - Nouvelles valeurs possibles.
     */
    set valeurPossible(newPossible) {
        this._valeurPossible = newPossible;
    }
    /**
     * Renvoie la valeur du paramètre (override de toJSON).
     * @returns {String|Array|Boolean} La valeur du paramètre.
     */
    toJSON() {
        return this._valeur;
    }
    /**
     * Sauvegarde le paramètre dans la configuration du profil utilisateur.
     * @returns {ParametreUI} L'instance.
     */
    sauvegarde() {
        localStorage.setItem("outiiil_parametre", JSON.stringify(monProfilUtilisateur.parametre));
        return this;
    }
    /**
     * Génère le HTML de rendu du formulaire du paramètre.
     * @returns {String} Le HTML du formulaire.
     */
    getForm() {
        let html = `<div class="group">`;
        switch (this._type) {
            case "color":
                html += `<input id="${this._id}" class="o_input" type="text" value="${this._valeur}" required/><input id="${this._id}Picker" class="o_inputColor" type="color" value="${this._valeur}"/>`;
                break;
            case "number":
                html += `<input class="o_input" type="text" value="0" style="display:none;" required/><input id="${this._id}" value="${this._valeur}" />`;
                break;
            case "input":
                html += `<input id="${this._id}" class="o_input" type="text" value="${this._valeur}" required/>`;
                break;
            case "checkbox":
                return `<div class="group left"><label for="${this._id}">${this._libelle}</label><input id="${this._id}" class="o_checkbox" type="checkbox" ${this._valeur ? "checked" : ""}/></div>`;
                break;
            case "select":
                html += `<select id="${this._id}" class="o_input" required>`;
                this._valeurPossible.forEach((item, index, array) => { html += `<option value="${index}" ${index == this._valeur ? "selected" : ""}>${item}</option>`; });
                html += `</select>`;
                break;
            default:
                break;
        }
        html += `<span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>${this._libelle}</label></div>`;
        return html;
    }
});
