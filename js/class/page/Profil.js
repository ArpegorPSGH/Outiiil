/*
 * Profil.js
 * Page d'extension pour /Membre.php (temps de trajet, surveillance radar et historique du joueur).
 **********************************************************************/

/**
 * Classe de page pour `/Membre.php` et `/Membre.php?Pseudo=...`.
 * Extrait les données publiques du joueur consulté, affiche son temps de trajet
 * et ajoute les raccourcis de surveillance radar et d'historique.
 *
 * @class Profil
 * @extends Page
 */
Utils.register(class Profil extends Page {
    /**
     * Motifs d'URL Fourmizzz ciblés par la page.
     *
     * @static
     * @type {Array<string|{href: string}>}
     */
    static URIs = ["/Membre.php", { href: "/Membre.php?Pseudo" }];

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.chargerData,
        this.prototype.afficherTrajet,
        this.prototype.ajouterOptions,
        this.prototype.plus
    ];

    /**
     * Instance du joueur dont le profil est affiché.
     *
     * @protected
     * @type {Joueur|null}
     */
    _profil = null;

    /**
     * Extrait les informations du profil (pseudo, coordonnées, activité, ID et TDC)
     * depuis le DOM de la page pour hydrater `this._profil`.
     *
     * @async
     * @returns {Promise<void>}
     */
    async chargerData() {
        // Initialisation du modèle avec le pseudo affiché en titre
        this._profil = new Joueur(null, { donneesInitiales: { Pseudo: $j("h2").text() } });

        // Extraction des coordonnées géographiques depuis le lien vers la carte
        let href = $j(".boite_membre").find("a[href^='carte.php?']").attr("href");
        const coords = href ? href.match(/x\s*=\s*(\d+)\s*(?:&|\s)*y\s*=\s*(\d+)/i) : null;
        await this._profil.ecrire('X', coords ? parseInt(coords[1], 10) : -1);
        await this._profil.ecrire('Y', coords ? parseInt(coords[2], 10) : -1);

        // Lecture du statut vacances, de l'identifiant joueur et du terrain de chasse
        await this._profil.ecrire('Activité', $j(".boite_membre table:eq(0) tr:eq(0) td:eq(0)").text().includes("Joueur en vacances"));
        await this._profil.ecrire('Id', $j("a[href^='commerce.php?ID=']").attr("href").match(/\d+/g)[0]);
        await this._profil.ecrire('Terrain de Chasse', numeral($j(".tableau_score tr:eq(1) td:eq(1)").text()).value());
    }

    /**
     * Affiche l'heure de retour en temps réel (et l'heure rapportée à la minute)
     * lorsqu'on consulte le profil d'un autre joueur.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherTrajet() {
        // Affiché uniquement lors de la consultation d'un profil tiers
        if (!await this._profil.estJoueurCourant()) {
            // Sans Compte+, on ajoute aussi la durée brute du trajet
            !Utils.comptePlus && await this.plus();

            // Injection et mise à jour dynamique des heures de retour
            const tempsParcours = await monProfilJoueur.getTempsParcours2(this._profil);
            $j(".boite_membre:first div:first table").append(`<tr><td class='right'>Retour le :</td><td id='o_tempsRetour'>${moment().add(tempsParcours, 's').format("D MMM à HH[h]mm[m]ss[s]")}</td></tr><tr><td class='right'>Rapport :</td><td id='o_tempsRetourRapport'>${Utils.roundMinute(tempsParcours).format("D MMM à HH[h]mm")}</td></tr>`);
            Utils.incrementTime(tempsParcours, "o_tempsRetour", "o_tempsRetourRapport");
        }
    }

    /**
     * Ajoute les actions de surveillance dans le radar et d'affichage de l'historique du joueur.
     *
     * @async
     * @returns {Promise<void>}
     */
    async ajouterOptions() {
        // Insertion des liens d'action adaptés à l'état actuel de surveillance radar
        $j(".boite_membre:eq(1) table tr td:eq(0)").append(`${Utils.comptePlus ? "<br/>" : ""}- <span id='o_surveiller' class='cursor gras'>${boiteRadar.joueurs.hasOwnProperty(await this._profil.lire('Pseudo')) ? "Supprimer la surveillance" : "Surveiller ce joueur"}</span><br/>- <span id='o_historique' class='cursor gras'>Historique</span>`);

        /** @sequence Afficher l'historique du joueur */
        $j("#o_historique").click((e) => {
            $j(e.currentTarget).off().css("color", "#555555");
            this.#historique();
        });

        /** @sequence Ajouter ou retirer le joueur de la surveillance du radar */
        $j("#o_surveiller").click(async (e) => {
            if (!boiteRadar.joueurs.hasOwnProperty(await this._profil.lire('Pseudo'))) {
                $j(e.currentTarget).text("Supprimer la surveillance");
                await boiteRadar.ajouteJoueur(this._profil);
            } else {
                $j(e.currentTarget).text("Surveiller ce joueur");
                await boiteRadar.supprimeJoueur(this._profil);
            }
            await boiteRadar.sauvegarder();
            boiteRadar.actualiser();
        });
    }

    /**
     * Insère le conteneur du graphique et charge l'historique du joueur consulté.
     *
     * @private
     * @returns {Profil} Instance courante pour le chaînage.
     */
    #historique() {
        $j("#centre center .boite_membre:eq(1)").after(`<div class='boite_membre' id='o_boiteHistorique'>
            <div id='o_bouton_range' class='o_group_bouton'><span id='o_selectHisto_1' class='active option_gestion ligne_paire' data='30'>30J</span><span id='o_selectHisto_2' class='option_gestion' data='90'>90J</span><span id='o_selectHisto_3' class='option_gestion' data='180'>180J</span><span id='o_selectHisto_4' class='option_gestion' data='all'>Tout</span></div>
            <div id='o_chartJoueur'></div></div>`);
        this._profil.getHistorique("o_chartJoueur");
        return this;
    }

    /**
     * Ajoute la ligne de durée de trajet vers le joueur consulté dans l'en-tête du profil.
     *
     * @async
     * @returns {Promise<Profil>} Instance courante pour le chaînage.
     */
    async plus() {
        $j(".boite_membre:first div:first table").append(`<tr><td style='text-align:right'>Temps de trajet :</td><td>${Utils.intToTime(await monProfilJoueur.getTempsParcours2(this._profil))}</td></tr>`);
        return this;
    }
});
