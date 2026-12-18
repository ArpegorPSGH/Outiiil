/**
 * Actualiser.js
 * Fonctionnalité d'alliance pour l'actualisation des données de l'alliance.
 */
/**
 * Fonctionnalité d'alliance : Actualisation des données de l'alliance.
 *
 * @class Actualiser
 * @extends FonctionnaliteAlliance
 */
Utils.register(class Actualiser extends FonctionnaliteAlliance {
    /**
     * Historique des abréviations de la fonctionnalité.
     * @type {Array<string>}
     * @static
     */
    static ABREVIATIONS_HISTORY = ['ACT'];

    /**
     * Niveau de droit Outiiil requis pour cette fonctionnalité.
     * @type {string}
     * @static
     */
    static NIVEAU_DROIT_OUTIIIL_REQUIS = 'A';

    /**
     * Indique si la vérification d'appartenance à l'alliance est requise pour cette fonctionnalité.
     * @type {boolean}
     * @static
     */
    static VERIFICATION_MEMBRE_REQUIS = false;

    /**
     * Exécute la fonctionnalité.
     * @override
     * @async
     * @returns {Promise<void>}
     */
    async run() {
        const dtButtonsContainer = $j("#tabMembresAlliance_wrapper .dt-buttons");
        if (dtButtonsContainer.length > 0) {
            const bouton = $j(`<a id="o_actualiserAlliance" class="dt-button" href="#"><span>Actualiser l'alliance</span></a>`);
            /** @sequence Actualiser les données de tous les membres de l'alliance */
            bouton.onActionSecurisee('click', this, this.actualiserAlliance.bind(this));
            dtButtonsContainer.prepend(bouton);
        }
    }

    /**
     * Gère le clic sur le bouton d'actualisation.
     * @async
     * @param {Event} e - L'événement de clic.
     * @returns {Promise<void>}
     */
    async actualiserAlliance(e) {
        e.preventDefault();

        try {
            await this.page.synchroniserJoueursDepuisDOM();

            const membresForum = await this.chargerObjetsForum(Joueur, false);
            const membresForumMap = new Map();
            for (const m of membresForum) {
                membresForumMap.set(await m.lire('Pseudo'), m);
            }

            const promessesProfil = [];
            for (const pseudo in this.page._alliance.joueurs) {
                let joueurForum = membresForumMap.get(pseudo);

                if (!joueurForum) {
                    joueurForum = new Joueur(this, { donneesInitiales: { 'Pseudo': pseudo, 'Alliance Rattachement': this.page._alliance.tag } });
                    if (await joueurForum.estJoueurCourant()) {
                        joueurForum.ecrire('Version Extension', VERSION);
                    }
                    promessesProfil.push(joueurForum.enregistrerSurForum());
                }

            }
            await Promise.all(promessesProfil);

            if (promessesProfil.length > 0) {
                const fonctionnaliteModifierGrade = new ModifierGrade(this.page);
                await fonctionnaliteModifierGrade.init();
            }

            $j.toast({ ...TOAST_SUCCESS, text: "L'alliance a été mise à jour avec succès." });
        } catch (error) {
            console.error("Erreur lors de l'actualisation de l'alliance:", error);
            $j.toast({ ...TOAST_ERROR, heading: "Erreur Actualisation", text: `${error.message || 'Une erreur est survenue.'}` });
        }
    }
});
