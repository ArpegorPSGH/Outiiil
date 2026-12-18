/*
 * EtatJoueur.js
 * Attribut du joueur donnant l'état du joueur sous forme d'images (statut et colonisé).
 **********************************************************************/

/**
 * Attribut du joueur donnant l'état du joueur sous forme d'images (statut et colonisé).
 *
 * @class EtatJoueur
 * @extends AttributObjet
 */
Utils.register(class EtatJoueur extends AttributObjet {
    /**
     * Désactive le tri sur cette colonne dans les tableaux DataTables.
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
    static NOM_AFFICHAGE = ['État'];

    /**
     * Calcule les images d'état (actif/inactif/banni/vacances + colonisé).
     * Retourne un tableau de 2 éléments pour correspondre aux 2 colonnes
     * séparées dans le HTML original de Fourmizzz (statut + colonisé).
     *
     * @async
     * @override
     * @param {boolean} peutVoirDonneesRestreintes - Indique si l'utilisateur peut voir les données restreintes.
     * @returns {Promise<Array<string>>} Tableau de 2 chaînes HTML [imageStatut, imageColonise].
     */
    async calculerValeur(peutVoirDonneesRestreintes) {
        // Lecture groupée de l'activité et du statut de colonisation
        const attributs = await this.objetParent.lire(['Activité', 'Colonisé'], peutVoirDonneesRestreintes);

        let etatImage = '';

        // Mapping des activités sur leurs images d'état
        switch (attributs['Activité']) {
            case 'actif':
                etatImage = IMG_ACTIF;
                break;
            case 'inactif_3_jours':
                etatImage = IMG_INACTIF_3;
                break;
            case 'inactif_10_jours':
                etatImage = IMG_INACTIF_10;
                break;
            case 'vacances':
                etatImage = IMG_VACANCES;
                break;
            case 'banni':
                etatImage = IMG_BANNI;
                break;
            default:
                etatImage = '';
        }

        // Retourne 2 éléments séparés pour correspondre aux 2 colonnes du thead Fourmizzz :
        // colonne "État" (statut d'activité) + colonne "" (icône colonisé)
        return [etatImage, attributs['Colonisé'] ? IMG_COLONISE : ''];
    }
});
