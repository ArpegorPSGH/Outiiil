/*
 * Membres.js
 * Page d'extension pour /alliance.php?Membres (enrichissement du tableau des membres et DataTables).
 **********************************************************************/

/**
 * Classe de page pour `/alliance.php?Membres`.
 * Enrichit le tableau des membres avec les joueurs extérieurs, les colonnes publiques/privées,
 * les indicateurs d'attaque/défense, les statistiques d'alliance et DataTables.
 *
 * @class Membres
 * @extends Page
 */
Utils.register(class Membres extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {{href: string}}
     */
    static URIs = { href: "/alliance.php?Membres" };

    /**
     * Liste unifiée des fonctionnalités exécutées sur la page Membres.
     * L'ordre est crucial pour la cohérence des colonnes et des statistiques.
     *
     * @static
     * @type {Array<Function|typeof FonctionnaliteAlliance>}
     */
    static FONCTIONNALITES = [
        // Étape 1 : Ajout des lignes des joueurs extérieurs
        JoueursExterieurs,

        // Étape 2 : Mise en forme et enrichissement du tableau (membres intérieurs)
        this.prototype.afficherColonnesPubliques,
        this.prototype.afficherIndicateursAttaqueDefense,
        DonneesPrivees,
        ModifierGrade,

        // Étape 3 : Calculs finaux sur le tableau complet
        this.prototype.afficherStatsEtCompteurs,

        // Étape 4 : Ajout des boutons et initialisation de DataTables
        this.prototype.ajouterBoutonsDataTable,

        // Étape 5 : Ajout des boutons d'action
        Recenser,
        Actualiser
    ];

    /**
     * Modèle de l'alliance courante regroupant les joueurs affichés dans le tableau.
     *
     * @protected
     * @type {Alliance}
     */
    _alliance = null;

    /**
     * Initialise la page Membres avec l'alliance du joueur courant.
     */
    constructor() {
        super();
        this._alliance = new Alliance({ tag: Utils.alliance });
    }

    /**
     * Récupère l'indice ou les indices d'une ou plusieurs colonnes du tableau des membres
     * à partir de leur(s) nom(s) d'en-tête, en tenant compte des `colspan`.
     *
     * @param {string|string[]} nomEnTete - Texte de l'en-tête de la colonne, ou liste de textes d'en-tête.
     * @returns {number|number[]} Indice de la colonne (base 0) si unique pour un seul nom fourni,
     *                            liste d'indices si plusieurs noms sont fournis ou si plusieurs colonnes correspondent,
     *                            ou `-1` si aucune colonne n'est trouvée pour un nom unique.
     */
    getColonneIndex(nomEnTete) {
        // Parcours des <th> en cumulant les colspans pour obtenir les indices réels des colonnes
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

        // Recherche des indices correspondant à un libellé d'en-tête normalisé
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

        // Retour adapté selon que l'appelant demande une ou plusieurs colonnes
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
     * Initialise la page Membres en reconstruisant l'en-tête du tableau `#tabMembresAlliance`
     * (immédiatement ou dès son apparition via Ajax) avant d'exécuter les fonctionnalités.
     *
     * @override
     * @async
     * @returns {Promise<void>}
     */
    async init() {
        // Attendre que le tableau des membres soit présent dans le DOM
        if ($j("#tabMembresAlliance").length) {
            // Nettoyage complet : on enlève thead, tfoot et l'ancienne ligne d'en-tête de Fourmizzz (tr class='alt')
            $j("#tabMembresAlliance thead").remove();
            $j("#tabMembresAlliance tfoot").remove();
            $j("#tabMembresAlliance tr.alt:first").remove(); // Préférer supprimer par classe pour cibler l'en-tête original

            // Ajout du thead avec les en-têtes de base (12 colonnes couvertes via 11 <th>)
            $j("#tabMembresAlliance").prepend(`<thead><tr class='alt'><th></th><th></th><th>Rang</th><th>Pseudo</th><th></th><th>Terrain de Chasse</th><th></th><th><span style='padding-right:10px'>Technologie</span></th><th><span style='padding-right:10px'>Fourmilière</span></th><th colspan='2'>État</th><th></th></tr></thead>`);
            await super.init();
        } else {
            // Observation du DOM pour attendre l'injection Ajax du tableau
            const observer = new MutationObserver(async () => {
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
     * Synchronise la liste des joueurs de l'alliance avec l'état actuel du tableau DOM.
     * Appelée par les fonctionnalités qui nécessitent une vue à jour des joueurs affichés,
     * y compris ceux ajoutés dynamiquement.
     *
     * @async
     * @returns {Promise<void>}
     */
    async synchroniserJoueursDepuisDOM() {
        const joueursDansDOM = {};

        // Résolution dynamique des indices de colonnes car d'autres fonctionnalités peuvent en insérer
        const pseudoColIndex = this.getColonneIndex('Pseudo');
        const tagAllianceColIndex = this.getColonneIndex('Tag Alliance');
        const rangColIndex = this.getColonneIndex('Rang');
        const gradeColIndex = this.getColonneIndex('Grade');
        const terrainColIndex = this.getColonneIndex('Terrain de Chasse');
        const technologieColIndex = this.getColonneIndex('Technologie');
        const fourmiliereColIndex = this.getColonneIndex('Fourmilière');
        const etatColIndex = this.getColonneIndex('État');

        // Création ou rafraîchissement parallèle d'une instance Joueur pour chaque ligne du tableau
        const promises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
            const row = $j(elt);
            const pseudo = row.find(`td:eq(${pseudoColIndex})`).text().trim().split(' ')[0];

            // Création d'une instance Joueur si absente du cache local de l'alliance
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
                };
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

        await Promise.all(promises);

        this._alliance.joueurs = joueursDansDOM;
        console.log("[Membres] synchroniserJoueursDepuisDOM: Joueurs synchronisés depuis le DOM:", this._alliance.joueurs);
    }

    /**
     * Parcourt toutes les lignes du tableau (initiales et extérieures) et ajoute les colonnes TdT et Retour.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherColonnesPubliques() {
        await this.synchroniserJoueursDepuisDOM();

        // Insertion des en-têtes TdT et Retour après la colonne "Fourmilière"
        const thFourmiliere = $j("#tabMembresAlliance thead tr th:contains('Fourmilière')");
        thFourmiliere.after(`<th class="dt-head-center">TdT</th><th class="dt-head-center">Retour</th>`);

        const pseudoColIndex = this.getColonneIndex('Pseudo');
        const fourmiliereColIndex = this.getColonneIndex('Fourmilière');

        // Calcul parallèle des temps de trajet et heures de retour pour chaque joueur
        const itemsPromises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
            const pseudo = $j(elt).find(`td:eq(${pseudoColIndex})`).text().split(' ')[0];
            const joueur = this._alliance.joueurs[pseudo];

            if (joueur) {
                const tempsParcours = await monProfilJoueur.getTempsParcours2(joueur);
                const tdtDisplay = Utils.intToTime(tempsParcours);
                const retourDisplay = Utils.roundMinute(tempsParcours).format("D MMM à HH[h]mm");
                $j(elt).find(`td:eq(${fourmiliereColIndex})`).after(`<td align="center">${tdtDisplay}</td><td align="center">${retourDisplay}</td>`);
            } else {
                // Valeurs par défaut pour éviter un décalage de colonnes si un joueur est absent du cache
                $j(elt).find(`td:eq(${fourmiliereColIndex})`).after(`<td align="center">N/C</td><td align="center">N/C</td>`);
            }
        }).get();

        await Promise.all(itemsPromises);
    }

    /**
     * Parcourt toutes les lignes et ajoute les icônes d'attaque/défense lorsque le Compte+ officiel n'est pas actif.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherIndicateursAttaqueDefense() {
        if (!Utils.comptePlus) {
            await this.synchroniserJoueursDepuisDOM();
            const pseudoColIndex = this.getColonneIndex('Pseudo');
            const terrainColIndex = this.getColonneIndex('Terrain de Chasse');

            // Évaluation parallèle des plages d'attaque/défense pour chaque autre joueur
            const indicatorsPromises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
                const pseudo = $j(elt).find(`td:eq(${pseudoColIndex})`).text();
                const joueur = this._alliance.joueurs[pseudo];

                if (joueur && !await joueur.estJoueurCourant()) {
                    if (await joueur.estAttaquable()) {
                        $j(elt).find(`td:eq(${terrainColIndex + 1})`).html(IMG_ATT);
                    }
                    if (await joueur.estAttaquant()) {
                        $j(elt).find(`td:eq(${terrainColIndex - 1})`).html(IMG_DEF);
                    }
                }
            }).get();

            await Promise.all(indicatorsPromises);
        }
    }

    /**
     * Calcule et affiche les totaux, moyennes et compteurs d'état dans le pied de tableau.
     * Doit s'exécuter après que toutes les modifications de colonnes et de lignes sont terminées.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficherStatsEtCompteurs() {
        await this.synchroniserJoueursDepuisDOM();
        const totalTerrain = await this._alliance.calculTerrain();
        const totalFourmiliere = await this._alliance.calculFourmiliere();
        const totalTechnologie = await this._alliance.calculTechnologie();
        const nbJoueurs = Object.keys(this._alliance.joueurs).length;

        const moyenneTerrain = nbJoueurs > 0 ? totalTerrain / nbJoueurs : 0;
        const moyenneFourmiliere = nbJoueurs > 0 ? totalFourmiliere / nbJoueurs : 0;
        const moyenneTechnologie = nbJoueurs > 0 ? totalTechnologie / nbJoueurs : 0;

        // Détermination dynamique du colspan depuis la première ligne afin d'englober toutes les colonnes ajoutées
        const firstRow = $j("#tabMembresAlliance tbody tr:first");
        const colspanValue = firstRow.find("td").length;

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

        // Affichage des compteurs par état dans le tableau de légende existant
        const comptesParEtat = await this._alliance.compterJoueursParEtat();
        $j(".simulateur table[class='ligne_paire'] tr:eq(0) td:eq(1)").append(` (${comptesParEtat['actif'] || 0})`);
        $j(".simulateur table[class='ligne_paire'] tr:eq(0) td:eq(3)").append(` (${comptesParEtat['vacances'] || 0})`);
        $j(".simulateur table[class='ligne_paire'] tr:eq(1) td:eq(1)").append(` (${comptesParEtat['inactif_3_jours'] || 0})`);
        $j(".simulateur table[class='ligne_paire'] tr:eq(1) td:eq(3)").append(` (${comptesParEtat['banni'] || 0})`);
        $j(".simulateur table[class='ligne_paire'] tr:eq(2) td:eq(1)").append(` (${comptesParEtat['inactif_10_jours'] || 0})`);
        $j(".simulateur table[class='ligne_paire'] tr:eq(2) td:eq(3)").append(` (${comptesParEtat['colonise'] || 0})`);
    }

    /**
     * Configure les définitions de colonnes et initialise DataTables avec les boutons d'export
     * et de visibilité sur `#tabMembresAlliance`.
     * Doit s'exécuter après l'ajout de toutes les colonnes dynamiques.
     *
     * @async
     * @returns {Promise<void>}
     */
    async ajouterBoutonsDataTable() {
        // Relevé des en-têtes et de leurs colspans pour aligner les propriétés d'affichage
        const allHeaderTexts = [];
        const colspans = [];
        $j("#tabMembresAlliance thead th").each((i, th) => {
            const text = $j(th).text().trim().replace(/\s+/g, ' ');
            allHeaderTexts.push(text);
            colspans.push(parseInt($j(th).attr('colspan') || 1));
        });

        const proprietes = Joueur.recupererProprietesAffichage(allHeaderTexts);
        console.log("[Membres] Properties retrieved:", proprietes);

        // Construction des columnDefs en dépliant les en-têtes multi-colonnes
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

        // Initialisation de DataTables trié par Terrain de Chasse décroissant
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
