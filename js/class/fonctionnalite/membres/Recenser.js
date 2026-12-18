/**
 * Recenser.js
 * Fonctionnalité d'alliance pour le recensement des données du joueur sur le forum.
 */
/**
 * Fonctionnalité d'alliance : Recensement des données du joueur sur le forum.
 *
 * @class Recenser
 * @extends FonctionnaliteAlliance
 */
Utils.register(class Recenser extends FonctionnaliteAlliance {
    /**
     * Historique des abréviations de la fonctionnalité.
     * @type {Array<string>}
     * @static
     */
    static ABREVIATIONS_HISTORY = ['REC'];

    /**
     * Exécute la fonctionnalité.
     * @override
     * @async
     * @returns {Promise<void>}
     */
    async run() {
        const dtButtonsContainer = $j("#tabMembresAlliance_wrapper .dt-buttons");
        if (dtButtonsContainer.length > 0) {
            const bouton = $j(`<a id="o_recensementButton" class="dt-button" href="#"><span>Recensement</span></a>`);
            /** @sequence Effectuer le recensement des données du joueur sur le forum */
            bouton.onActionSecurisee('click', this, this.effectuerRecensement.bind(this));
            dtButtonsContainer.append(bouton);
        }
    }

    /**
     * Gère le clic sur le bouton de recensement.
     * @async
     * @param {Event} e - L'événement de clic.
     * @returns {Promise<void>}
     */
    async effectuerRecensement(e) {
        e.preventDefault();
        const bouton = $j(e.currentTarget);
        bouton.addClass('processing').css('pointer-events', 'none');

        try {
            let recensementReussi;
            recensementReussi = await monProfilJoueur.effectuerRecensement();

            if (recensementReussi) {
                $j.toast({ ...TOAST_SUCCESS, text: "Recensement effectué et posté sur le forum." });
            } else {
                throw new Error("Échec de l'opération de recensement.");
            }
        } catch (error) {
            console.error("Erreur lors du recensement:", error);
            $j.toast({ ...TOAST_ERROR, heading: "Erreur Recensement", text: `${error.message || 'Une erreur est survenue.'}` });
        } finally {
            bouton.removeClass('processing').css('pointer-events', 'auto');
        }
    }
});
