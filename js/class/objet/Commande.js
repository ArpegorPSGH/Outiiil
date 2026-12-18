/**
 * Commande.js
 * Définition de l'objet forum Commande représentant une demande de ressources.
 */

/**
 * Représente une commande de ressources enregistrée sur le forum de l'alliance.
 * Un sujet de commande contient des sous-objets Convoi en messages.
 *
 * @class Commande
 * @extends {ObjetForum}
 */
Utils.register(class Commande extends ObjetForum {
    /**
     * Version logique métier de la classe Commande.
     * @static
     * @type {string}
     */
    static VERSION_LOGIQUE = '1.0';

    /**
     * Colonnes affichées par défaut dans les tableaux de commandes.
     * @static
     * @type {string[]}
     */
    static COLONNES_DEFAUT = ['Demandeur', 'Date Commande', 'Évolution', 'Nourriture Demandée', 'Matériaux Demandés', 'Nourriture Restante', 'Matériaux Restants', 'Date Souhaitée', 'Statut', 'État', 'Temps de trajet', 'Livrer', 'Options'];

    /**
     * Historique des jeux de classes de paramètres de la commande par version.
     * @static
     * @type {Array<Array<Function>>}
     */
    static PARAMETRES_OBJET = [[
        EtatCommande,
        Demandeur,
        Evolution,
        MateriauxDemandes,
        MateriauxLivres,
        NourritureDemandee,
        NourritureLivree,
        DateSouhaitee,
        DateApres,
        DateCommande
    ]];

    /**
     * Historique des emplacements de stockage forum de la commande.
     * @static
     * @type {Array<{section: string, lieu: string, visibilite: string}>}
     */
    static LOCATION_HISTORY = [{ section: 'Commandes Outiiil', lieu: 'titre', visibilite: 'caché' }];

    /**
     * Classe des sous-objets stockés dans les messages du sujet de la commande.
     * @static
     * @type {Function}
     */
    static classeObjetsForumContenus = Convoi;

    /**
     * Liste des classes d'attributs associés à la commande.
     * @static
     * @type {Array<Function>}
     */
    static ATTRIBUTS_OBJET = [
        NourritureRestante,
        MateriauxRestants,
        Statut,
        TempsParcours,
        BoutonLivrer,
        Options
    ];

    /**
     * Indique si la date souhaitée de la commande est dépassée d'au moins un jour.
     * @async
     * @returns {Promise<boolean>} Vrai si la commande est en retard.
     */
    async estEnRetard() {
        return moment().diff(moment(await this.lire('Date Souhaitée')), "days") > 0;
    }

    /**
     * Calcule le nombre de jours écoulés depuis la date souhaitée (négatif si future).
     * @async
     * @returns {Promise<number>} Nombre de jours d'écart par rapport à aujourd'hui.
     */
    async getAttente() {
        return moment().diff(moment(await this.lire('Date Souhaitée')), "days");
    }

    /**
     * Indique si la totalité de la nourriture et des matériaux demandés a été livrée.
     * @async
     * @returns {Promise<boolean>} Vrai si plus aucune ressource ne reste à livrer.
     */
    async estTermine() {
        const params = await this.lire(['Nourriture Restante', 'Matériaux Restants']);
        return params['Nourriture Restante'] === 0 && params['Matériaux Restants'] === 0;
    }

    /**
     * Indique si la dernière mise à jour de la commande date de moins de 24 heures.
     * @returns {boolean} Vrai si la commande a été mise à jour récemment.
     */
    estTermineRecent() {
        return this._derniereMiseAJour.isAfter(moment().subtract(1, 'days'));
    }

    /**
     * Indique si la commande doit apparaître dans la liste des commandes actives.
     * Une commande nouvelle n'est visible que par son demandeur.
     * @async
     * @returns {Promise<boolean>} Vrai si la commande est active pour l'utilisateur courant.
     */
    async estAFaire() {
        const params = await this.lire(['État', 'Demandeur']);
        // Exclusion des états clôturés et des brouillons ("Nouvelle") appartenant à un autre joueur
        return !(params['État'] == ETAT_COMMANDE["Supprimée"] || params['État'] == ETAT_COMMANDE["Annulée"] || params['État'] == ETAT_COMMANDE["Terminée"] || (params['État'] == ETAT_COMMANDE["Nouvelle"] && params['Demandeur'] != await monProfilJoueur.lire('Pseudo')));
    }

    /**
     * Vérifie la cohérence des quantités demandées/livrées et des dates de la commande.
     * @async
     * @returns {Promise<string>} Message d'erreur descriptif, ou chaîne vide si la commande est valide.
     */
    async estValide() {
        const params = await this.lire(['Nourriture Demandée', 'Matériaux Demandés', 'Nourriture Livrée', 'Matériaux Livrés', 'Date Souhaitée', 'Date Après']);
        // Au moins une ressource doit être demandée
        if (params['Nourriture Demandée'] <= 0 && params['Matériaux Demandés'] <= 0)
            return "La quantité totale de nourriture ou de matériaux demandée doit être supérieure à zéro.";
        if (params['Nourriture Demandée'] < 0)
            return "Quantité totale de nourriture demandée incorrecte.";
        if (params['Matériaux Demandés'] < 0)
            return "Quantité totale de materiaux demandés incorrecte.";
        // Les quantités livrées ne doivent ni être négatives ni dépasser la demande
        if (params['Nourriture Livrée'] < 0 || params['Nourriture Livrée'] > params['Nourriture Demandée'])
            return "Quantité de nourriture livrée incorrecte.";
        if (params['Matériaux Livrés'] < 0 || params['Matériaux Livrés'] > params['Matériaux Demandés'])
            return "Quantité de materiaux livrés incorrecte.";
        // Validation des dates obligatoires et optionnelles
        if (!params['Date Souhaitée'].isValid())
            return "Date de la demande invalide.";
        if (params['Date Après'] && !moment(params['Date Après'], "YYYY-MM-DD").isValid())
            return "Date de commencement livraison invalide.";
        return "";
    }

    /**
     * Rattache un convoi à la commande, met à jour les quantités livrées et clôture
     * la commande si tout est livré, puis enregistre l'état sur le forum.
     * @async
     * @param {Convoi} convoi - Instance du convoi à ajouter à la commande.
     * @returns {Promise<Commande>} L'instance courante de la commande mise à jour.
     */
    async ajouterConvoi(convoi) {
        const params = await this.lire(['Nourriture Livrée', 'Nourriture Demandée', 'Matériaux Livrés', 'Matériaux Demandés', 'État']);
        const convoiParams = await convoi.lire(['Nourriture', 'Matériaux']);

        // Cumul de la nourriture livrée avec plafonnement au montant demandé
        params['Nourriture Livrée'] += convoiParams['Nourriture'];
        if (params['Nourriture Livrée'] > params['Nourriture Demandée']) {
            console.log(`[Commande][ajouteConvoi] Nourriture livrée(${params['Nourriture Livrée']}) dépasse la demande(${params['Nourriture Demandée']}).Ajustement.`);
            params['Nourriture Livrée'] = params['Nourriture Demandée'];
        }
        // Cumul des matériaux livrés avec plafonnement au montant demandé
        params['Matériaux Livrés'] += convoiParams['Matériaux'];
        if (params['Matériaux Livrés'] > params['Matériaux Demandés']) {
            console.log(`[Commande][ajouteConvoi] Matériaux livrés(${params['Matériaux Livrés']}) dépasse la demande(${params['Matériaux Demandés']}).Ajustement.`);
            params['Matériaux Livrés'] = params['Matériaux Demandés'];
        }

        const nouveauxParametres = {
            'Nourriture Livrée': params['Nourriture Livrée'],
            'Matériaux Livrés': params['Matériaux Livrés']
        };

        // Passage automatique en "Terminée" dès que toutes les ressources sont couvertes
        if (params['Nourriture Livrée'] === params['Nourriture Demandée'] && params['Matériaux Livrés'] === params['Matériaux Demandés']) {
            nouveauxParametres['État'] = ETAT_COMMANDE.Terminée;
        }

        await this.ecrire(nouveauxParametres);

        // Rattachement logique et persistance du convoi et de la commande sur le forum
        convoi.objetParent = this;
        this.objetsForumContenus.push(convoi);

        await this.enregistrerSurForum();

        return this;
    }

    /**
     * Annule un convoi en supprimant son message du forum s'il n'est ni arrivé ni hors délai,
     * puis déduit ses ressources des totaux livrés de la commande.
     * @async
     * @param {number} idAnnulation - Identifiant du convoi à annuler.
     * @param {string|Moment} timestampClic - Instant de référence du clic d'annulation.
     * @returns {Promise<{trouve: boolean, modifie?: boolean, resurrection?: boolean}>} Résultat du traitement.
     */
    async annulerConvoi(idAnnulation, timestampClic) {
        // Recherche du convoi ciblé parmi les sous-objets de cette commande
        let convoiTrouve = null;
        for (const convoi of this.objetsForumContenus) {
            const idAnnulationConvoi = await convoi.lire('Id Convoi');
            if (idAnnulationConvoi === idAnnulation) {
                convoiTrouve = convoi;
                break;
            }
        }

        if (!convoiTrouve) {
            return { trouve: false };
        }

        // Un convoi déjà arrivé ou dépassant le délai d'annulation de 2 minutes ne peut plus être retiré
        if (await convoiTrouve.estTermine()) {
            $j.toast({ ...TOAST_INFO, text: "Convoi déjà arrivé : annulation ignorée sur le forum." });
            return { trouve: true, modifie: false };
        }

        if (!(await convoiTrouve.estAnnulable(timestampClic))) {
            $j.toast({ ...TOAST_INFO, text: "Délai d'annulation de 2 minutes dépassé : annulation ignorée sur le forum." });
            return { trouve: true, modifie: false };
        }

        // Récupération des quantités du convoi et des totaux actuels de la commande pour la déduction
        const convoiParams = await convoiTrouve.lire(['Nourriture', 'Matériaux']);
        const commandParams = await this.lire(['Nourriture Livrée', 'Matériaux Livrés', 'État']);

        // Déduction bornée à zéro afin d'éviter des totaux négatifs en cas d'écart antérieur
        const nouveauxParams = {
            'Nourriture Livrée': Math.max(0, commandParams['Nourriture Livrée'] - convoiParams['Nourriture']),
            'Matériaux Livrés': Math.max(0, commandParams['Matériaux Livrés'] - convoiParams['Matériaux'])
        };

        let resurrection = false;
        // Si la commande était clôturée, le retrait du convoi la fait repasser en cours
        if (commandParams['État'] === ETAT_COMMANDE.Terminée) {
            nouveauxParams['État'] = ETAT_COMMANDE["En cours"];
            resurrection = true;
        }

        await this.ecrire(nouveauxParams);

        // Suppression du message du convoi puis sauvegarde des nouveaux totaux sur le sujet parent
        await convoiTrouve.supprimer();
        await this.enregistrerSurForum();

        $j.toast({ ...TOAST_SUCCESS, text: "Annulation de convoi enregistrée sur le forum (message supprimé)." });
        return { trouve: true, modifie: true, resurrection: resurrection };
    }
});