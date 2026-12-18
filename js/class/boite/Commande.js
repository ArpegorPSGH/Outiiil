/*
 * Commande.js
 * Boîte de dialogue permettant d'ajouter ou de modifier une commande de ressources.
 * Hraesvelg
 **********************************************************************/

/**
 * Classe permettant d'ajouter et modifier une commande.
 *
 * @class BoiteCommande
 * @extends Boite
 */
Utils.register(class BoiteCommande extends Boite {
    /**
     * Instance de la commande associée à la boîte.
     *
     * @private
     * @type {Commande}
     */
    #commande;

    /**
     * Indique si la commande est nouvelle (pas encore enregistrée sur le forum).
     *
     * @private
     * @type {boolean}
     */
    #estNouvelle;

    /**
     * Initialise la boîte de création/édition de commande.
     *
     * @param {Commande} commande - Instance de la commande à créer ou modifier.
     */
    constructor(commande) {
        super("o_boiteCommande" + commande.idSujet, "Commander des ressources");
        this.#commande = commande;
        this.#estNouvelle = !commande.idSujet;
    }

    // --- Cycle de vie et affichage ---

    /**
     * Affiche la boîte, génère le formulaire et attache les événements à la création.
     *
     * @override
     * @async
     * @returns {Promise<BoiteCommande>} Instance courante pour le chaînage.
     */
    async afficher() {
        if (await super.afficher()) {
            await this.#getForm();
            await this.css().event();
        }
        return this;
    }

    /**
     * Ajoute les événements propres à la boîte (sélecteurs de dates, formatage et soumission sécurisée).
     *
     * @override
     * @async
     * @returns {Promise<BoiteCommande>} Instance courante pour le chaînage.
     */
    async event() {
        super.event();
        const idSujet = await this.#commande.idSujet;
        $j("input[name='o_dateCommande'], input[name='o_dateApres']").datepicker({ ...DATEPICKER_OPTION, minDate: new Date(), dateFormat: "dd-mm-yy" });

        // Pré-remplissage automatique des quantités selon l'évolution choisie (nouvelle commande uniquement)
        if (this.#estNouvelle) {
            /** @sequence Pré-remplir les quantités selon l'évolution choisie */
            $j("#o_form" + idSujet + " select[name='o_evolution']").change(async (e) => {
                const qte = await Utils.calculQuantite(parseInt(e.currentTarget.value));
                $j("#o_form" + idSujet + " input[name='o_quantiteNou']").val(numeral(qte[0]).format());
                $j("#o_form" + idSujet + " input[name='o_quantiteMat']").val(numeral(qte[1]).format());
            });
        }

        // Formatage numérique à la volée des champs de quantité
        /** @sequence Formater la quantité saisie à la volée */
        $j("#o_form" + idSujet + " input[name^='o_quantite']").on("input", (e) => {
            $j(e.currentTarget).val(numeral($j(e.currentTarget).val()).format());
        });

        /** @sequence Valider et enregistrer la commande sur le forum */
        $j("#o_commander" + idSujet).onActionSecurisee('click', this.#commande.fonctionnaliteCreatrice, async (e) => {
            e.preventDefault();

            // Lecture des valeurs saisies dans le formulaire
            const evolution = parseInt($j("#o_form" + idSujet + " select[name='o_evolution']").val());
            const nourritureDemandee = numeral($j("#o_form" + idSujet + " input[name='o_quantiteNou']").val()).value();
            const materiauxDemandes = numeral($j("#o_form" + idSujet + " input[name='o_quantiteMat']").val()).value();
            const dateSouhaiteeStr = $j("#o_form" + idSujet + " input[name='o_dateCommande']").val();
            const dateApresStr = $j("#o_form" + idSujet + " input[name='o_dateApres']").val();

            // Mise à jour des paramètres de l'objet commande
            await this.#commande.ecrire({
                'Évolution': evolution,
                'Nourriture Demandée': nourritureDemandee,
                'Matériaux Demandés': materiauxDemandes,
                'Date Souhaitée': moment(dateSouhaiteeStr, "DD-MM-YYYY"),
                'Date Après': dateApresStr ? moment(dateApresStr, "DD-MM-YYYY") : null
            });

            // Renseigne l'auteur et la date de création lors d'une nouvelle commande
            if (this.#estNouvelle) {
                await this.#commande.ecrire({
                    'Demandeur': await monProfilJoueur.lire('Pseudo'),
                    'Date Commande': moment()
                });
            }

            // Validation métier puis enregistrement sur le forum
            const message = await this.#commande.estValide();
            if (!message) {
                try {
                    await this.#commande.enregistrerSurForum();
                    if (this.#estNouvelle) {
                        $j.toast({ ...TOAST_SUCCESS, text: "Commande ajoutée avec succès." });
                    } else {
                        $j.toast({ ...TOAST_SUCCESS, text: "Commande mise à jour avec succès." });
                    }

                    // Rafraîchit le tableau des commandes dans la fonctionnalité parente
                    const gestionCommandes = this.#commande.fonctionnaliteCreatrice;
                    if (gestionCommandes) {
                        await gestionCommandes.actualiserCommandes();
                    }

                    this.masquer();
                } catch (error) {
                    console.error("[BoiteCommande] Erreur lors de l'enregistrement:", error);
                    $j.toast({
                        ...TOAST_ERROR,
                        text: `Une erreur est survenue lors de ${this.#estNouvelle ? "l'ajout" : "la mise à jour"} de la commande.`
                    });
                    throw error;
                }
            } else {
                $j.toast({ ...TOAST_ERROR, text: message });
            }
            return false;
        });
        return this;
    }

    // --- Génération du formulaire ---

    /**
     * Génère et injecte le formulaire HTML pré-rempli avec les données de la commande.
     *
     * @private
     * @async
     * @returns {Promise<BoiteCommande>} Instance courante pour le chaînage.
     */
    async #getForm() {
        // Récupération des valeurs actuelles de la commande
        const donneesCommande = await this.#commande.lire([
            'Évolution',
            'Nourriture Demandée',
            'Matériaux Demandés',
            'Date Souhaitée',
            'Date Après'
        ]);

        const idSujet = await this.#commande.idSujet;
        const evolution = donneesCommande['Évolution'] || 0;
        const nourritureDemandee = donneesCommande['Nourriture Demandée'] || 0;
        const materiauxDemandes = donneesCommande['Matériaux Demandés'] || 0;
        const dateSouhaite = moment.isMoment(donneesCommande['Date Souhaitée']) ? donneesCommande['Date Souhaitée'].format("DD-MM-YYYY") : (donneesCommande['Date Souhaitée'] || "");
        const dateApres = moment.isMoment(donneesCommande['Date Après']) ? donneesCommande['Date Après'].format("DD-MM-YYYY") : (donneesCommande['Date Après'] || "");

        // Construction des options de la liste des évolutions
        let select = "";
        for (let i = 0; i < EVOLUTION.length; i++) {
            select += `<option value="${i}" ${i == evolution ? "selected" : ""}>${EVOLUTION[i]}</option>`;
        }

        $j("#" + this._id).append(`<div class="o_commandeForm"><form id="o_form${idSujet}">
            <div class="group"><select name="o_evolution" class="o_input" required>${select}</select><span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>Evolution</label></div>
            <div class="group"><input name="o_quantiteNou" class="o_input" type="text" value="${nourritureDemandee}" required/><span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>Nourriture</label></div>
            <div class="group"><input name="o_quantiteMat" class="o_input" type="text" value="${materiauxDemandes}" required/><span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>Materiaux</label></div>
            <div class="group"><input name="o_dateCommande" class="o_input" type="text" value="${dateSouhaite}" required/><span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>Pour le*</label></div>
            <div class="group"><input name="o_dateApres" class="o_input" type="text" value="${dateApres}" required/><span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>&Agrave; Partir du</label></div>
            <br/><button type="button" id="o_commander${idSujet}" name="o_btnCommande" class="o_button f_success">Commander</button>
            </form></div>`);
        return this;
    }
});
