/*
 * Grade.js
 * Boîte de dialogue permettant de modifier le grade et la priorité d'un membre.
 * Hraesvelg
 **********************************************************************/

/**
 * Classe permettant de modifier le grade d'un membre sur l'utilitaire.
 *
 * @class BoiteGrade
 * @extends Boite
 */
Utils.register(class BoiteGrade extends Boite {
    /**
     * Instance du joueur dont le grade est modifié.
     *
     * @private
     * @type {Joueur}
     */
    #joueur;

    /**
     * Instance de la page courante (utilisée pour rafraîchir les données privées après sauvegarde).
     *
     * @private
     * @type {Page}
     */
    #page;

    /**
     * Initialise la boîte de modification de grade pour un membre donné.
     *
     * @param {Joueur} joueur - Instance du joueur ciblé.
     * @param {Page} page - Page courante hébergeant la fonctionnalité.
     * @param {string|number} joueurId - Identifiant du joueur utilisé pour rendre l'ID DOM unique.
     */
    constructor(joueur, page, joueurId) {
        super("o_boiteGrade" + joueurId, "Attribuer un grade", "");
        this.#joueur = joueur;
        this.#page = page;
    }

    // --- Cycle de vie et affichage ---

    /**
     * Construit le formulaire avec les valeurs actuelles du joueur et affiche la boîte.
     *
     * @override
     * @async
     * @returns {Promise<BoiteGrade>} Instance courante pour le chaînage.
     */
    async afficher() {
        const idJoueur = await this.#joueur.lire('Id');
        const grade = await this.#joueur.lire('Grade');
        const ordreGrade = await this.#joueur.lire('Ordre Grade');
        const pseudo = await this.#joueur.lire('Pseudo');

        this._content = `<form id="o_form${idJoueur}" class="o_rangForm">
            <div class="group"><input id="o_libGrade${idJoueur}" name="o_rang" type="text" class="o_input" value="${grade}" required/><span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>Grade de ${pseudo}</label></div>
            <div class="group"><input id="o_ordGrade${idJoueur}" name="o_ordre" class="o_input" type="text" value="${ordreGrade}" required/><span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>Priorité du grade</label></div><br/>
            <button type="button" name="o_btnGrade" class="o_button f_success">Valider</button>
            </form>`;

        if (await super.afficher()) {
            await this.css().event();
        }
        return this;
    }

    /**
     * Attache l'événement de validation sécurisée pour enregistrer le grade sur le forum.
     *
     * @override
     * @async
     * @returns {Promise<BoiteGrade>} Instance courante pour le chaînage.
     */
    async event() {
        super.event();
        const idJoueur = await this.#joueur.lire('Id');

        /** @sequence Valider et enregistrer le grade du membre sur le forum */
        $j("#o_form" + idJoueur + " button[name='o_btnGrade']").onActionSecurisee('click', this.#joueur.fonctionnaliteCreatrice, async (e) => {
            e.preventDefault();
            try {
                // Mise à jour des paramètres de grade sur l'objet joueur puis persistance forum
                await this.#joueur.ecrire('Grade', $j("#o_libGrade" + idJoueur).val());
                await this.#joueur.ecrire('Ordre Grade', $j("#o_ordGrade" + idJoueur).val());
                await this.#joueur.enregistrerSurForum();

                // Réinitialisation du tableau des données privées pour refléter le nouveau grade
                const fonctionnaliteDonneesPrivees = new DonneesPrivees(this.#page);
                await fonctionnaliteDonneesPrivees.init();
                $j.toast({ ...TOAST_INFO, text: "Mise à jour correctement effectuée." });
            } catch (err) {
                $j.toast({ ...TOAST_ERROR, text: "Une erreur réseau a été rencontrée lors de la mise à jour des membres de l'alliance." });
                console.error("[BoiteGrade] Erreur lors de la mise à jour du grade :", err);
            }
            this.masquer();
            return false;
        });
        return this;
    }
});
