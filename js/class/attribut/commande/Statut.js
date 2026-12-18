/*
 * Statut.js
 * Attribut calculé déterminant l'icône d'urgence ou de blocage temporel d'une commande.
 **********************************************************************/

/**
 * Attribut calculé retournant une icône HTML représentative de l'urgence de la commande
 * (rouge si en retard, orange si échéance proche, vert sinon, ou croix si la date de début
 * de livraison n'est pas encore atteinte).
 *
 * @class Statut
 * @extends AttributObjet
 */
Utils.register(class Statut extends AttributObjet {
    /**
     * Désactive le tri sur cette colonne purement visuelle dans les tableaux DataTables.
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
    static NOM_AFFICHAGE = ['Statut'];

    /**
     * Calcule l'icône HTML de statut selon la date de disponibilité et le délai restant.
     *
     * @async
     * @override
     * @param {boolean} peutVoirDonneesRestreintes - Indique si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<string>} Balise image HTML correspondant au statut courant.
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        // --- Récupération des critères temporels de la commande ---
        const dateApres = await this.objetParent.lire('Date Après', peutVoirDonneesRestreintes);
        const attente = await this.objetParent.getAttente();
        const estDateAtteinte = !dateApres || moment().isSameOrAfter(moment(dateApres));

        // --- Sélection de l'icône de statut ---
        let statutHtml;
        if (estDateAtteinte) {
            // Plus de 0 jour de retard -> rouge ; moins de 3 jours avant échéance -> orange ; sinon -> vert
            if (attente > 0) statutHtml = `<img src='images/icone/3rondrouge.gif'/>`;
            else if (attente > -3) statutHtml = `<img src='images/icone/2rondorange.gif'/>`;
            else statutHtml = `<img src='images/icone/1rondvert.gif'/>`;
        } else {
            // Livraison différée : affiche une croix avec la date d'ouverture en infobulle
            statutHtml = `<img src="${IMG_CROIX}" alt='supprimer' title='Ne pas livrer avant le ${moment(dateApres).format("DD-MM-YYYY")}'/>`;
        }
        return statutHtml;
    }
});
