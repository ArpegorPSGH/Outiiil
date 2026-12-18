/*
 * BoutonLivrer.js
 * Attribut calculé générant le bouton de livraison rapide d'une commande.
 **********************************************************************/

/**
 * Attribut calculé générant le bouton de livraison d'une commande lorsque
 * sa date de disponibilité est atteinte et que son état est « En cours ».
 *
 * @class BoutonLivrer
 * @extends AttributObjet
 */
Utils.register(class BoutonLivrer extends AttributObjet {
    /**
     * Désactive le tri sur cette colonne d'actions dans les tableaux DataTables.
     *
     * @type {boolean}
     * @static
     */
    static SORTABLE_PAR_DEFAUT = false;

    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Livrer'];

    /**
     * Génère le bouton de livraison et attache l'action de pré-remplissage du convoi
     * si la commande est livrable.
     *
     * @async
     * @override
     * @param {boolean} peutVoirDonneesRestreintes - Indique si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<jQuery|string>} Élément jQuery du bouton de livraison ou chaîne vide si non livrable.
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        // --- Vérification de l'éligibilité à la livraison ---
        const params = await this.objetParent.lire(['Date Après', 'État'], peutVoirDonneesRestreintes);
        const dateApres = params['Date Après'];
        const etat = params['État'];
        // Une commande sans date planifiée ou dont la date est échue est immédiatement livrable
        const estDateAtteinte = !dateApres || moment().isSameOrAfter(moment(dateApres));

        if (estDateAtteinte && etat == ETAT_COMMANDE["En cours"]) {
            // --- Création du bouton et attachement du pré-remplissage sécurisé ---
            const $btn = $j(`<a id='o_commande${this.objetParent.idSujet}' href=''><img src='${IMG_LIVRAISON}' alt='livrer'/></a>`);

            /** @sequence Pré-remplir le formulaire de convoi pour la commande */
            $btn.onActionSecurisee('click', this.objetParent.fonctionnaliteCreatrice, async () => {
                // Calcul de la capacité de transport disponible (ouvrières hors terrain de chasse,
                // capacité de base 10 + 0.5 par niveau d'étable à pucerons à l'indice 11)
                const constructions = await monProfilJoueur.lire('Niveaux Constructions');
                const capaciteParOuvriere = 10 + (constructions[11] / 2);
                const capaciteTransport = Math.floor((Utils.ouvrieres - Utils.terrain) * capaciteParOuvriere);

                // Lecture des quantités restantes à livrer sur la commande actualisée
                const materiauxRestants = await this.objetParent.lire('Matériaux Restants');
                const nourritureRestante = await this.objetParent.lire('Nourriture Restante');

                // Priorité aux matériaux, puis complétion avec la nourriture selon la capacité restante
                const materiauxAPreRemplir = Math.min(materiauxRestants, capaciteTransport);
                const nourritureAPreRemplir = Math.min(nourritureRestante, capaciteTransport - materiauxAPreRemplir);

                // Mise à jour des champs visibles (#input_*) et des champs cachés soumis par Fourmizzz
                $j("#input_nbMateriaux").val(numeral(materiauxAPreRemplir).format());
                $j("#nbMateriaux").val(materiauxAPreRemplir);
                $j("#input_nbNourriture").val(numeral(nourritureAPreRemplir).format());
                $j("#nbNourriture").val(nourritureAPreRemplir);

                // Calcul du nombre exact d'ouvrières nécessaires au convoi pré-rempli
                const ouvrieresAPreRemplir = Math.ceil((materiauxAPreRemplir + nourritureAPreRemplir) / capaciteParOuvriere);
                $j("#nbOuvriere").val(ouvrieresAPreRemplir);
                $j("#input_nbOuvriere").val(numeral(ouvrieresAPreRemplir).format());

                // Renseignement du destinataire, de l'ID de commande et remontée vers le formulaire
                $j("#pseudo_convoi").val(await this.objetParent.lire('Demandeur'));
                $j("#o_idCommande").val(this.objetParent.idSujet);
                $j("html").animate({ scrollTop: 0 }, 600);
                // Empêche la navigation vers le href vide du lien
                return false;
            });
            return $btn;
        }
        return "";
    }
});
