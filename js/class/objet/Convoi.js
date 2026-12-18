/**
 * Convoi.js
 * Définition de l'objet forum Convoi représentant un envoi de ressources lié à une commande.
 */

/**
 * Représente un convoi de ressources enregistré en message dans le sujet d'une Commande.
 *
 * @class Convoi
 * @extends {ObjetForum}
 */
Utils.register(class Convoi extends ObjetForum {
    /**
     * Version logique métier de la classe Convoi.
     * @static
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Colonnes affichées par défaut dans les tableaux de convois.
     * @static
     * @type {string[]}
     */
    static COLONNES_DEFAUT = ['Expéditeur', 'Destinataire', 'Nourriture', 'Matériaux', 'Date Arrivée'];

    /**
     * Historique des jeux de classes de paramètres du convoi par version.
     * @static
     * @type {Array<Array<Function>>}
     */
    static PARAMETRES_OBJET = [
        [
            NourritureEnvoyee,
            MateriauxEnvoyes,
            Ouvrieres,
            Destinataire,
            DateArrivee,
            DateDepart,
            Expediteur,
            IdCommande,
            IdConvoi
        ]
    ];

    /**
     * Historique des emplacements de stockage forum du convoi.
     * @static
     * @type {Array<{section: string, lieu: string, visibilite: string}>}
     */
    static LOCATION_HISTORY = [{ section: 'Commandes Outiiil', lieu: 'message', visibilite: 'caché' }];

    /**
     * Indique si le joueur courant est le destinataire de ce convoi.
     * @async
     * @returns {Promise<boolean>} Vrai si le pseudo du destinataire correspond à celui du joueur courant.
     */
    async estDestinataire() {
        return await this.lire('Destinataire') == await monProfilJoueur.lire('Pseudo');
    }

    /**
     * Indique si le convoi est déjà arrivé à destination.
     * @async
     * @returns {Promise<boolean>} Vrai si la date d'arrivée est antérieure à l'instant courant.
     */
    async estTermine() {
        return moment(await this.lire('Date Arrivée')).diff(moment()) < 0;
    }

    /**
     * Vérifie si le convoi est encore annulable (moins de 2 minutes depuis le départ).
     * @async
     * @param {string|Moment} momentReferent - Le moment du clic d'annulation.
     * @returns {Promise<boolean>} Vrai si le délai de 120 secondes n'est pas dépassé.
     */
    async estAnnulable(momentReferent) {
        const dateDepart = await this.lire('Date Départ');
        const diffSeconds = moment(momentReferent).diff(moment(dateDepart), 'seconds');
        return diffSeconds <= 120;
    }

});