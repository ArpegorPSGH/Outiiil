/*
 * Rapport.js
 * Boîte de dialogue permettant d'afficher un rapport de combat formaté.
 * Hraesvelg
 **********************************************************************/

/**
 * Classe permettant d'afficher un rapport de combat.
 *
 * @class BoiteRapport
 * @extends Boite
 */
Utils.register(class BoiteRapport extends Boite {
    /**
     * Initialise la boîte d'affichage d'un rapport de combat.
     *
     * @param {string|number} id - Identifiant unique du rapport pour l'ID DOM.
     * @param {string} contenu - Contenu HTML formaté du rapport de combat.
     */
    constructor(id, contenu) {
        super("o_boiteRapport" + id, "Rapport de combat", "<div class='o_contentRapport'>" + contenu + "</div>");
    }

    // --- Cycle de vie et affichage ---

    /**
     * Affiche la boîte et applique les styles et événements à la première création.
     *
     * @override
     * @async
     * @returns {Promise<BoiteRapport>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (await super.afficher()) {
            this.css().event();
        }
        return this;
    }
});
