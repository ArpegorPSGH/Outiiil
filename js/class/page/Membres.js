/*
 * Alliance.js
 * Hraesvelg
 **********************************************************************/

/**
 * Classe de fonction pour la page /alliance.php, conforme au framework Page.
 *
 * @class Membres
 * @extends {Page}
 */
Utils.register(class Membres extends Page {
    static URIs = { href: "/alliance.php?Membres" };

    /**
     * Liste unifiée des fonctionnalités à exécuter sur la page Alliance.
     * L'ordre est crucial.
     * @type {Array<Function|typeof FonctionnaliteAlliance>}
     */
    static FONCTIONNALITES = [
        // Étape 1: Ajout des lignes des joueurs extérieurs
        JoueursExterieurs,

        // Étape 2: Mise en forme et enrichissement du tableau (membres intérieurs)
        this.prototype.afficherColonnesPubliques,
        this.prototype.afficherIndicateursAttaqueDefense,
        DonneesPrivees,
        ModifierGrade,

        // Étape 3: Calculs finaux sur le tableau complet
        this.prototype.afficherStatsEtCompteurs,

        // Étape 4: Ajout des boutons du tableau
        this.prototype.ajouterBoutonsDataTable,

        // Étape 5: Ajout des boutons d'action
        Recenser,
        Actualiser
    ];

    /**
     * Constructeur de la classe Membres.
     */
    constructor() {
        super();
        this._alliance = new Alliance({ tag: Utils.alliance });
    }

    /**
     * Récupère l'indice ou les indices d'une ou plusieurs colonnes du tableau des membres de l'alliance à partir de leur(s) nom(s) d'en-tête.
     * @param {String|String[]} nomEnTete - Le texte de l'en-tête de la colonne, ou une liste de textes d'en-tête.
     * @returns {Number|Number[]} L'indice de la colonne (base 0) si unique et un seul nom d'en-tête est fourni,
     *                            une liste d'indices si plusieurs noms d'en-tête sont fournis ou si un nom unique correspond à plusieurs colonnes,
     *                            ou -1 si aucune colonne n'est trouvée pour un nom unique.
     */
    getColonneIndex(nomEnTete) {
        const allHeaderTexts = [];
        const headerIndices = [];
        let currentIdx = 0;
        $j("#tabMembresAlliance thead th").each((i, th) => {
            const text = $j(th).text().trim().replace(/\s+/g, ' ');
            const colspan = parseInt($j(th).attr('colspan') || 1);
            allHeaderTexts.push(text);
            headerIndices.push(currentIdx);
            currentIdx += colspan;
        });

        const findIndicesForSingleHeader = (singleNomEnTete) => {
            const cleanedNomEnTete = singleNomEnTete.trim().replace(/\s+/g, ' ');
            const foundIndices = [];
            allHeaderTexts.forEach((headerText, i) => {
                if (headerText === cleanedNomEnTete) {
                    foundIndices.push(headerIndices[i]);
                }
            });
            if (foundIndices.length === 0) {
                console.log(`[Membres] getColonneIndex: Colonne(s) "${singleNomEnTete}" non trouvée(s).`);
            }
            return foundIndices;
        };

        if (Array.isArray(nomEnTete)) {
            let resultIndices = [];
            nomEnTete.forEach(name => {
                resultIndices = resultIndices.concat(findIndicesForSingleHeader(name));
            });
            return resultIndices;
        } else {
            const indices = findIndicesForSingleHeader(nomEnTete);
            if (indices.length === 1) {
                return indices[0];
            } else if (indices.length === 0) {
                return -1;
            } else {
                return indices;
            }
        }
    }

    /**
     * Initialise la page Alliance.
     * Attend le chargement du tableau des membres avant d'appeler l'initialisation du framework.
     * @returns {Promise<void>}
     */
    async init() {
        // Attendre que le tableau des membres soit présent dans le DOM
        if ($j("#tabMembresAlliance").length) {
            // Nettoyage complet : on enlève thead, tfoot et l'ancienne ligne d'en-tête de Fourmizzz (tr class='alt')
            $j("#tabMembresAlliance thead").remove();
            $j("#tabMembresAlliance tfoot").remove();
            $j("#tabMembresAlliance tr.alt:first").remove(); // Préférer supprimer par classe pour cibler l'en-tête original

            // Ajouter le thead avec les en-têtes de base (12 colonnes couvertes via 11 <th>)
            $j("#tabMembresAlliance").prepend(`<thead><tr class='alt'><th></th><th></th><th>Rang</th><th>Pseudo</th><th></th><th>Terrain de Chasse</th><th></th><th><span style='padding-right:10px'>Technologie</span></th><th><span style='padding-right:10px'>Fourmilière</span></th><th colspan='2'>État</th><th></th></tr></thead>`);
            await super.init();
        } else {
            // Observer le DOM pour l'apparition du tableau
            let observer = new MutationObserver(async (mutationsList) => {
                if ($j("#tabMembresAlliance").length) {
                    $j("#tabMembresAlliance thead").remove();
                    $j("#tabMembresAlliance tfoot").remove();
                    $j("#tabMembresAlliance tr.alt:first").remove();
                    $j("#tabMembresAlliance").prepend(`<thead><tr class='alt'><th></th><th></th><th>Rang</th><th>Pseudo</th><th></th><th>Terrain de Chasse</th><th></th><th><span style='padding-right:10px'>Technologie</span></th><th><span style='padding-right:10px'>Fourmilière</span></th><th colspan='2'>État</th><th></th></tr></thead>`);
                    await super.init();
                    observer.disconnect();
                }
            });
            observer.observe($j("#alliance")[0], { childList: true, subtree: true });
        }
    }

    /**
     * Méthode utilitaire pour synchroniser la liste des joueurs de l'alliance
     * avec l'état actuel du tableau DOM.
     * Cette méthode est appelée par les fonctionnalités qui ont besoin d'une vue à jour
     * des joueurs affichés, y compris ceux ajoutés dynamiquement.
     * @returns {Promise<void>}
     */
    async synchroniserJoueursDepuisDOM() {
        const joueursDansDOM = {};

        const pseudoColIndex = this.getColonneIndex('Pseudo');
        const tagAllianceColIndex = this.getColonneIndex('Tag Alliance');
        const rangColIndex = this.getColonneIndex('Rang');
        const gradeColIndex = this.getColonneIndex('Grade');
        const terrainColIndex = this.getColonneIndex('Terrain de Chasse');
        const technologieColIndex = this.getColonneIndex('Technologie');
        const fourmiliereColIndex = this.getColonneIndex('Fourmilière');
        const etatColIndex = this.getColonneIndex('État');

        const promises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
            const row = $j(elt);
            const pseudo = row.find(`td:eq(${pseudoColIndex})`).text().trim().split(' ')[0];

            // Créer une instance de Joueur ou mettre à jour une existante
            let joueur = this._alliance.joueurs[pseudo];
            if (!joueur && pseudo.length > 0) {
                const donneesInitiales = {
                    'Pseudo': pseudo,
                    'Rang': row.find(`td:eq(${rangColIndex})`).text().trim(),
                    'Terrain de Chasse': numeral(row.find(`td:eq(${terrainColIndex})`).text()).value(),
                    'Technologie': numeral(row.find(`td:eq(${technologieColIndex})`).text()).value(),
                    'Fourmilière': numeral(row.find(`td:eq(${fourmiliereColIndex})`).text()).value(),
                    'Activité': row.find(`td:eq(${etatColIndex}) img`).attr('src') || '',
                    'Colonisé': row.find(`td:eq(${etatColIndex + 1}) img`).length > 0 || false
                }
                if (tagAllianceColIndex !== -1) {
                    donneesInitiales['Tag Alliance'] = row.find(`td:eq(${tagAllianceColIndex})`).text().trim();
                }
                if (gradeColIndex !== -1) {
                    donneesInitiales['Grade'] = row.find(`td:eq(${gradeColIndex})`).text().trim();
                }

                joueur = new Joueur(this, { donneesInitiales });
            }
            await joueur.completerRafraichissement();

            if (joueur) {
                joueursDansDOM[pseudo] = joueur;
            }
        }).get();

        await Promise.all(promises); // Attendre que toutes les promesses soient résolues

        this._alliance.joueurs = joueursDansDOM;
        console.log("[Membres] synchroniserJoueursDepuisDOM: Joueurs synchronisés depuis le DOM:", this._alliance.joueurs);
    }

    /**
     * Parcourt toutes les lignes du tableau (initiales + extérieures) et ajoute les colonnes TdT et Retour.
     * @returns {Promise<void>}
     */
    async afficherColonnesPubliques() {
        await this.synchroniserJoueursDepuisDOM();

        // Insérer les en-têtes pour TdT et Retour après la colonne "Fourmilière" dans le thead
        const thFourmiliere = $j("#tabMembresAlliance thead tr th:contains('Fourmilière')");
        thFourmiliere.after(`<th class="dt-head-center">TdT</th><th class="dt-head-center">Retour</th>`);


        const pseudoColIndex = this.getColonneIndex('Pseudo');
        const fourmiliereColIndex = this.getColonneIndex('Fourmilière');

        const itemsPromises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
            const pseudo = $j(elt).find(`td:eq(${pseudoColIndex})`).text().split(' ')[0];
            const joueur = this._alliance.joueurs[pseudo];

            if (joueur) {
                // Insérer les cellules TdT et Retour après la colonne "Fourmilière"
                const tempsParcours = await monProfilJoueur.getTempsParcours2(joueur);
                const tdtDisplay = Utils.intToTime(tempsParcours);
                const retourDisplay = Utils.roundMinute(tempsParcours).format("D MMM à HH[h]mm");
                $j(elt).find(`td:eq(${fourmiliereColIndex})`).after(`<td align="center">${tdtDisplay}</td><td align="center">${retourDisplay}</td>`);
            } else {
                // Si le joueur n'est pas trouvé dans l'alliance (cas inattendu après synchronisation),
                // ajouter des valeurs par défaut pour éviter les erreurs d'affichage.
                $j(elt).find(`td:eq(${fourmiliereColIndex})`).after(`<td align="center">N/C</td><td align="center">N/C</td>`);
            }
        }).get();

        await Promise.all(itemsPromises);
    }

    /**
     * Parcourt toutes les lignes et ajoute les icônes d'attaque/défense.
     * @returns {Promise<void>}
     */
    async afficherIndicateursAttaqueDefense() {
        if (!Utils.comptePlus) {
            await this.synchroniserJoueursDepuisDOM();
            const pseudoColIndex = this.getColonneIndex('Pseudo');
            const TerrainColIndex = this.getColonneIndex('Terrain de Chasse');

            const indicatorsPromises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
                const pseudo = $j(elt).find(`td:eq(${pseudoColIndex})`).text();
                const joueur = this._alliance.joueurs[pseudo];

                if (joueur && !await joueur.estJoueurCourant()) {
                    if (await joueur.estAttaquable()) {
                        $j(elt).find(`td:eq(${TerrainColIndex + 1})`).html(IMG_ATT);
                    }
                    if (await joueur.estAttaquant()) {
                        $j(elt).find(`td:eq(${TerrainColIndex - 1})`).html(IMG_DEF);
                    }
                }
            }).get();

            await Promise.all(indicatorsPromises);
        }
    }

    /**
     * Affiche les statistiques finales et les compteurs.
     * Doit s'exécuter après que toutes les modifications de lignes soient terminées.
     * @returns {Promise<void>}
     */
    async afficherStatsEtCompteurs() {
        await this.synchroniserJoueursDepuisDOM(); // S'assurer que la liste des joueurs est à jour
        const totalTerrain = await this._alliance.calculTerrain();
        const totalFourmiliere = await this._alliance.calculFourmiliere();
        const totalTechnologie = await this._alliance.calculTechnologie();
        const nbJoueurs = Object.keys(this._alliance.joueurs).length;

        const moyenneTerrain = nbJoueurs > 0 ? totalTerrain / nbJoueurs : 0;
        const moyenneFourmiliere = nbJoueurs > 0 ? totalFourmiliere / nbJoueurs : 0;
        const moyenneTechnologie = nbJoueurs > 0 ? totalTechnologie / nbJoueurs : 0;

        // Calculer le nombre de colonnes actuel du tableau en se basant sur la première ligne du tbody.
        // Cela garantit que toutes les colonnes ajoutées dynamiquement sont prises en compte.
        let colspanValue = 0;
        const firstRow = $j("#tabMembresAlliance tbody tr:first");
        colspanValue = firstRow.find("td").length;

        $j("#tabMembresAlliance").append(`
            <tfoot class='${nbJoueurs % 2 ? "ligne_paire" : ""}'>
                <tr style='display: none;'>
                    ${Array(colspanValue).fill('<th></th>').join('')}
                </tr>
                <tr class='gras centre'>
                    <td colspan='${colspanValue}'>Terrain de Chasse : <span id='totalTerrain'>${numeral(totalTerrain).format()}</span> cm² | Fourmilière : ${numeral(totalFourmiliere).format()} | Technologie : ${numeral(totalTechnologie).format()}.</td>
                </tr>
                <tr class='gras centre'>
                    <td colspan='${colspanValue}'>Moyenne par joueur : Terrain de Chasse : ${numeral(moyenneTerrain).format()} cm² | Fourmilière : ${numeral(moyenneFourmiliere).format()} | Technologie : ${numeral(moyenneTechnologie).format()}.</td>
                </tr>
            </tfoot>
        `);

        // Affichage des compteurs par état
        const comptesParEtat = await this._alliance.compterJoueursParEtat();
        // Ces éléments sont généralement dans un simulateur ou une section dédiée,
        // il faudra adapter le sélecteur si l'emplacement change.
        // Pour l'instant, on utilise les sélecteurs de l'ancien code pour les images d'état.
        $j(".simulateur table[class='ligne_paire'] tr:eq(0) td:eq(1)").append(` (${comptesParEtat['actif'] || 0})`);
        $j(".simulateur table[class='ligne_paire'] tr:eq(0) td:eq(3)").append(` (${comptesParEtat['vacances'] || 0})`);
        // Les autres états ('banni', 'inactif', 'colonise') nécessitent une adaptation des sélecteurs
        // ou l'ajout de nouveaux éléments HTML pour les afficher.
        // Pour l'exemple, je me base sur les images existantes.
        $j(".simulateur table[class='ligne_paire'] tr:eq(1) td:eq(1)").append(` (${comptesParEtat['inactif_3_jours'] || 0})`); // Exemple
        $j(".simulateur table[class='ligne_paire'] tr:eq(1) td:eq(3)").append(` (${comptesParEtat['banni'] || 0})`); // Exemple
        $j(".simulateur table[class='ligne_paire'] tr:eq(2) td:eq(1)").append(` (${comptesParEtat['inactif_10_jours'] || 0})`); // Exemple
        $j(".simulateur table[class='ligne_paire'] tr:eq(2) td:eq(3)").append(` (${comptesParEtat['colonise'] || 0})`); // Exemple
    }

    /**
    * Prépare la structure de base du tableau en ajoutant les en-têtes et en initialisant DataTable.
    * Doit être exécutée en premier dans la liste FONCTIONNALITES.
    * @returns {Promise<void>}
    */
    async ajouterBoutonsDataTable() {
        const allHeaderTexts = [];
        const colspans = [];
        $j("#tabMembresAlliance thead th").each((i, th) => {
            const text = $j(th).text().trim().replace(/\s+/g, ' ');
            allHeaderTexts.push(text);
            colspans.push(parseInt($j(th).attr('colspan') || 1));
        });

        const proprietes = Joueur.recupererProprietesAffichage(allHeaderTexts);
        console.log("[Membres] Properties retrieved:", proprietes);

        const columnDefs = (() => {
            const defs = [{ className: "dt-body-center", targets: "_all" }];

            let currentColumnIndex = 0;
            allHeaderTexts.forEach((header, index) => {
                const prop = proprietes[header] || { visible: true, sortable: header !== "", type: null };
                const colspan = colspans[index];

                const targets = [];
                for (let j = 0; j < colspan; j++) {
                    targets.push(currentColumnIndex + j);
                }

                defs.push({
                    targets: targets,
                    orderable: prop.sortable,
                    visible: prop.visible,
                    type: prop.type
                });
                currentColumnIndex += colspan;
            });
            console.log("[Membres] Generated columnDefs:", defs);
            return defs;
        })();

        const terrainIndex = this.getColonneIndex('Terrain de Chasse');

        // Initialiser DataTable
        $j("#tabMembresAlliance").DataTable({
            bPaginate: false,
            bDestroy: true,
            dom: "Bfrti",
            buttons: ["colvis", "copyHtml5", "csvHtml5", "excelHtml5"],
            order: [[terrainIndex, "desc"]],
            stripeClasses: ["", "alt"],
            language: {
                zeroRecords: "Aucun joueur trouvé"
            },
            columnDefs: columnDefs
        });
    }
});
