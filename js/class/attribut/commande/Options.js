/*
 * Options.js
 * Attribut calculé générant les actions de modification et de suppression d'une commande.
 **********************************************************************/

/**
 * Attribut calculé générant les boutons d'édition et de suppression d'une commande
 * lorsque l'utilisateur courant en est le demandeur.
 *
 * @class Options
 * @extends AttributObjet
 */
Utils.register(class Options extends AttributObjet {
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
    static NOM_AFFICHAGE = ['Options'];

    /**
     * Génère les boutons de modification et de suppression si l'utilisateur courant
     * est le demandeur de la commande.
     *
     * @async
     * @override
     * @param {boolean} peutVoirDonneesRestreintes - Indique si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<jQuery|string>} Conteneur jQuery des boutons ou chaîne vide si non autorisé.
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        // --- Contrôle d'autorisation : seul le demandeur peut modifier ou supprimer sa commande ---
        const demandeur = await this.objetParent.lire('Demandeur', peutVoirDonneesRestreintes);
        const pseudoActuel = await monProfilJoueur.lire('Pseudo');

        if (demandeur == pseudoActuel) {
            // --- Création des boutons d'action ---
            const $modifier = $j(`<a id='o_modifierCommande${this.objetParent.idSujet}' href=''><img src='${IMG_CRAYON}' alt='modifier'/></a>`);
            const $supprimer = $j(`<a id='o_supprimerCommande${this.objetParent.idSujet}' href=''><img src='${IMG_CROIX}' alt='supprimer'/></a>`);

            /** @sequence Ouvrir la boîte de modification de la commande */
            $modifier.onActionSecurisee('click', this.objetParent.fonctionnaliteCreatrice, async () => {
                // Ouvre la modale d'édition pré-remplie avec l'instance actualisée de la commande
                const boiteCommande = new BoiteCommande(this.objetParent, this.objetParent.fonctionnaliteCreatrice.page);
                await boiteCommande.afficher();
                return false;
            });

            // Demande confirmation avant l'entrée en transaction (interdit dans executerTransaction) ;
            // ignore le second déclenchement synthétique émis par ActionSecurisee (data.isSecured)
            /** @sequence Demander confirmation avant suppression de la commande */
            $supprimer.on('click', (e, data) => {
                if (data && data.isSecured) return;
                if (!confirm("Supprimer cette commande ?")) {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    return false;
                }
            });

            /** @sequence Supprimer la commande après confirmation */
            $supprimer.onActionSecurisee('click', this.objetParent.fonctionnaliteCreatrice, async () => {
                // Passage logique de l'état à Supprimée puis sauvegarde sur le forum
                await this.objetParent.ecrire('État', ETAT_COMMANDE.Supprimée);
                await this.objetParent.enregistrerSurForum();
                $j.toast({ ...TOAST_INFO, text: "Commande supprimée avec succès." });

                // Rafraîchit la liste affichée si la fonctionnalité appelante expose la méthode
                if (this.objetParent.fonctionnaliteCreatrice && typeof this.objetParent.fonctionnaliteCreatrice.actualiserCommandes === 'function') {
                    await this.objetParent.fonctionnaliteCreatrice.actualiserCommandes();
                }
                return false;
            });

            return $j('<span></span>').append($modifier, " ", $supprimer);
        }
        return "";
    }
});
