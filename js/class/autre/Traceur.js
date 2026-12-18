/*
 * Traceur.js
 * Hraesvelg
 **********************************************************************/

/**
* Classe de gestion de traceur
*
* @class Traceur
*/
Utils.register(class Traceur {
    /**
     * Construit un traceur.
     * @param {String|number} type - Type du traceur (0 pour joueur, 1 pour alliance).
     * @param {boolean} etat - Indique si le traceur est actif.
     * @param {number} intervalle - Intervalle entre deux releves (en minutes).
     * @param {number} nbPage - Nombre de pages a relever.
     */
    constructor(type, etat, intervalle, nbPage) {
        /**
         * Etat du traceur.
         * @type {boolean}
         */
        this._etat = etat;
        /**
         * Type du traceur.
         * @type {String|number}
         */
        this._type = type;
        /**
         * Intervalle de mise a jour (en minutes).
         * @type {number}
         */
        this._intervalle = intervalle;
        /**
         * Nombre de pages a relever.
         * @type {number}
         */
        this._nbPage = nbPage;
        /**
         * Donnees du traceur.
         * @type {Object}
         */
        this._data = {};
    }
    /**
     * Retourne l'etat du traceur.
     * @returns {boolean}
     */
    get etat() {
        return this._etat;
    }
    /**
     * Definit l'etat du traceur.
     * @param {boolean} newEtat - Nouvel etat.
     */
    set etat(newEtat) {
        this._etat = newEtat;
    }
    /**
     * Retourne l'intervalle de mise a jour.
     * @returns {number}
     */
    get intervalle() {
        return this._intervalle;
    }
    /**
     * Definit l'intervalle de mise a jour.
     * @param {number} newIntervalle - Nouvel intervalle (en minutes).
     */
    set intervalle(newIntervalle) {
        this._intervalle = newIntervalle;
    }
    /**
     * Retourne le nombre de pages a relever.
     * @returns {number}
     */
    get nbPage() {
        return this._nbPage;
    }
    /**
     * Definit le nombre de pages a relever.
     * @param {number} newNbPage - Nouveau nombre de pages.
     */
    set nbPage(newNbPage) {
        this._nbPage = newNbPage;
    }
    /**
     * Retourne les donnees du traceur.
     * @returns {Object}
     */
    get data() {
        return this._data;
    }
    /**
     * Definit les donnees du traceur.
     * @param {Object} newData - Nouvelles donnees.
     */
    set data(newData) {
        this._data = newData;
    }
    /**
     * Envoie les donnees du traceur vers le serveur.
     * @private
     * @returns {Promise} La reponse de la requete.
     */
    #envoyerData() {
        return $j.ajax({
            type: "post",
            url: "http://outiiil.fr/fzzz/traceur",
            data: {
                cle: monProfilUtilisateur.parametre["cleTraceur"].valeur,
                serveur: Utils.serveur,
                type: this._type,
                date: moment().format("DD-MM-YYYY HH:mm:ss"),
                data: this._data
            }
        });
    }
    /**
     * Calcule le temps restant avant la prochaine mise a jour du traceur.
     * @private
     * @returns {number} Secondes restantes avant la mise a jour.
     */
    #getTempsAvantMAJ() {
        // on recupere le datetime dans le storage
        let dateHeureStorage = localStorage.getItem("outiiil_traceur_" + this._type);
        if (dateHeureStorage)
            return moment().isAfter(moment(dateHeureStorage, "DD-MM-YYYY HH:mm:ss")) ? 0 : parseInt(moment(dateHeureStorage, "DD-MM-YYYY HH:mm:ss").diff(moment()) / 1000);
        // si on a pas de dateheure en session on fait une mise à jour
        return 0;
    }
    /**
     * Convertit les balises de pseudo en liens HTML.
     * @private
     * @param {String} texte - Texte du traceur contenant des balises [p]...[/p].
     * @returns {String} Le texte avec les liens.
     */
    #parseJoueur(texte) {
        return texte.replace(/\[p\](.*?)\[\/p\]/g, "<a href='Membre.php?Pseudo=$1'>$1</a>");
    }
    /**
     * Convertit les balises d'alliance en liens HTML.
     * @private
     * @param {String} texte - Texte du traceur contenant des balises [t]...[/t].
     * @returns {String} Le texte avec les liens.
     */
    #parseAlliance(texte) {
        return texte.replace(/\[t\](.*?)\[\/t\]/g, "<a href='classementAlliance.php?alliance=$1'>$1</a>");
    }
});


