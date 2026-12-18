/**
 * AfficherConvois.js
 * Fonctionnalité d'alliance pour l'affichage des convois en cours.
 */
/**
 * Fonctionnalité d'alliance : Affichage des convois en cours.
 *
 * @class AfficherConvois
 * @extends FonctionnaliteAlliance
 */
Utils.register(class AfficherConvois extends FonctionnaliteAlliance {
    /**
     * Historique des abréviations de la fonctionnalité.
     * @type {Array<string>}
     * @static
     */
    static ABREVIATIONS_HISTORY = ['AC'];

    /**
     * Liste des convois en cours chargés depuis les commandes.
     * @type {Array<Convoi>}
     */
    convois = [];

    /**
     * Point d'entrée principal de la fonctionnalité.
     * @override
     * @async
     * @returns {Promise<void>}
     */
    async run() {
        // Charger les convois depuis les commandes
        await this.chargerConvois();

        // Afficher les convois entrants destinés au joueur
        await this.afficherConvoisEntrants();

        // Afficher le tableau des convois
        await this.afficherTableauConvois();
    }

    /**
     * Affiche les convois entrants destinés au joueur juste sous les convois envoyés.
     * @async
     * @returns {Promise<void>}
     */
    async afficherConvoisEntrants() {
        if (Utils.comptePlus) return;

        if ($j("#o_convoisEntrants").length === 0) {
            $j("#o_listeCommande").before("<div id='o_convoisEntrants'></div>");
        }

        const convoisEntrants = [];
        for (const convoi of this.convois) {
            if (await convoi.estDestinataire()) {
                convoisEntrants.push(convoi);
            }
        }

        let html = "";
        const timers = [];

        if (convoisEntrants.length > 0) {
            for (const convoi of convoisEntrants) {
                const dateArrivee = await convoi.lire('Date Arrivée');
                const tempsRestant = moment(dateArrivee).diff(moment(), 'seconds');

                if (tempsRestant > 0) {
                    const convoiData = await convoi.lire(['Nourriture', 'Matériaux', 'Expéditeur', 'Id Convoi']);

                    html += `<strong>- Vous allez recevoir ${numeral(convoiData['Nourriture']).format()} ${IMG_POMME} et ${numeral(convoiData['Matériaux']).format()} ${IMG_MAT} de <a href="Membre.php?Pseudo=${convoiData['Expéditeur']}">${convoiData['Expéditeur']}</a> dans <span id='convoi_entrant_${convoiData['Id Convoi']}'>${Utils.intToTime(tempsRestant)}</span></strong> - <small>Retour le ${Utils.roundMinute(dateArrivee).format("D MMM YYYY à HH[h]mm")}</small><br/>`;

                    timers.push({
                        temps: tempsRestant,
                        id: "convoi_entrant_" + convoiData['Id Convoi']
                    });
                }
            }
        }

        $j("#o_convoisEntrants").html(html);

        for (const timer of timers) {
            Utils.decreaseTime(timer.temps, timer.id);
        }
    }

    /**
     * Charge tous les convois en cours depuis les commandes.
     * @async
     * @returns {Promise<void>}
     */
    async chargerConvois() {
        let commandes;
        await this.executerTransaction(async () => {
            commandes = await this.chargerObjetsForum(Commande, true);
        });
        this.convois = [];

        for (const commande of commandes) {
            if (commande.objetsForumContenus && commande.objetsForumContenus.length > 0) {
                for (const convoi of commande.objetsForumContenus) {
                    // Ne garder que les convois non terminés
                    if (!(await convoi.estTermine())) {
                        this.convois.push(convoi);
                    }
                }
            }
        }
    }

    /**
     * Affiche le tableau des convois.
     * @async
     * @returns {Promise<void>}
     */
    async afficherTableauConvois() {
        if ($j("#o_tableListeConvoi").length === 0) {
            const en_tete_html = await Convoi.afficherEntete();

            let contenu = `<div id="o_listeConvoi" class="simulateur centre o_marginT15"><h2>Convois en cours</h2><table id='o_tableListeConvoi' class="o_maxWidth" cellspacing=0>
                <thead><tr class="ligne_paire">${en_tete_html}</tr></thead>
                <tbody></tbody></table></div><br/>`;

            $j("#centre .Bas").before(contenu);

            // Générer la configuration DataTables à partir des propriétés de l'objet Convoi
            const proprietes = Convoi.recupererProprietesAffichage();
            const columnDefs = Object.values(proprietes).map((prop, index) => {
                const def = { targets: index };
                def.visible = prop.visible;
                def.sortable = prop.sortable;
                def.type = prop.type;
                return def;
            });

            // Trouver l'index de la colonne d'arrivée pour le tri par défaut
            const indexArrivee = Object.keys(proprietes).indexOf('Date Arrivée');

            $j("#o_tableListeConvoi").DataTable({
                data: [],
                bPaginate: false,
                dom: "Bfrti",
                buttons: ["colvis", "copyHtml5", "csvHtml5", "excelHtml5"],
                order: [[indexArrivee, "asc"]],
                stripeClasses: ["", "ligne_paire"],
                language: {
                    zeroRecords: "Aucun convoi en cours"
                },
                columnDefs: columnDefs
            });
        }

        await this.#actualiserConvois();
    }

    /**
     * Actualise le tableau des convois.
     * @async
     * @private
     * @returns {Promise<void>}
     */
    async #actualiserConvois() {
        const tableRows = [];
        for (const convoi of this.convois) {
            // Utiliser la fonction afficher de l'objet pour générer la ligne
            const corps_html = await convoi.afficherCorps();
            tableRows.push(corps_html);
        }
        // Optimisation : Utiliser l'API DataTables sans détruire/recréer la table
        if ($j.fn.DataTable.isDataTable('#o_tableListeConvoi')) {
            const table = $j("#o_tableListeConvoi").DataTable();

            // Effacer les données actuelles sans redessiner
            table.clear();

            if (tableRows.length > 0) {
                // Ajouter les nouvelles lignes via l'API pour qu'elles soient indexées et affichées
                table.rows.add($j(tableRows.map($tr => $tr[0])));
            }

            // Redessiner la table avec les nouvelles données
            table.draw();
        } else {
            // Si la DataTable n'existe pas encore, juste mettre à jour le HTML
            $j("#o_tableListeConvoi tbody").empty().append(tableRows);
        }
    }
})
