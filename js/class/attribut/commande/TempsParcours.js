/*
 * TempsParcours.js
 * Attribut calculé donnant le temps de trajet entre le joueur courant et le demandeur.
 **********************************************************************/

/**
 * Attribut calculé déterminant la durée de trajet aller vers le joueur demandeur
 * d'une commande à partir des coordonnées en cache.
 *
 * @class TempsParcours
 * @extends AttributObjet
 */
Utils.register(class TempsParcours extends AttributObjet {
    /**
     * Type d'affichage DataTables pour le tri chronologique de durées formatées.
     *
     * @type {string}
     * @static
     */
    static TYPE_AFFICHAGE = 'time-unformat';

    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Temps de trajet'];

    /**
     * Calcule le temps de parcours jusqu'au demandeur de la commande.
     *
     * @async
     * @override
     * @param {boolean} peutVoirDonneesRestreintes - Indique si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<string|null>} Temps de trajet formaté, ou null si le demandeur est introuvable.
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        // --- Recherche du joueur demandeur dans le cache sans charger ses sous-objets ---
        const demandeur = await this.objetParent.lire('Demandeur', peutVoirDonneesRestreintes);
        if (!this.objetParent.fonctionnaliteCreatrice) {
            return null;
        }

        const joueurs = await this.objetParent.fonctionnaliteCreatrice.chargerObjetsForum(Joueur, false);
        let joueurDemandeur = null;
        for (const joueur of joueurs) {
            const pseudo = await joueur.lire('Pseudo');
            if (pseudo === demandeur) {
                joueurDemandeur = joueur;
                break;
            }
        }

        // Retourne null si le demandeur n'existe plus dans l'alliance (AttributObjet affiche 'Incalculable')
        if (!joueurDemandeur) {
            return null;
        }

        // --- Calcul et formatage du temps de parcours depuis le profil utilisateur ---
        const tempsParcours = await monProfilJoueur.getTempsParcours2(joueurDemandeur);
        return Utils.intToTime(tempsParcours);
    }
});
