/*
 * Joueur.js
 * Hraesvelg
 **********************************************************************/

/**
 * Classe pour creer et gérer un joueur, conforme au framework ObjetForum.
 * Gère un chargement en deux temps : données forum, puis données via AJAX depuis Membre.php.
 * Conserve les anciennes méthodes pour la rétro-compatibilité.
 *
 * @class Joueur
 * @extends {ObjetForum}
 */
Utils.register(class Joueur extends ObjetForum {
    static VERSION_LOGIQUE = '1.0';
    static LOCATION_HISTORY = [{ section: 'Membres Outiiil', lieu: 'titre', visibilite: 'caché' }];
    static PARAMETRES_OBJET = [
        [
            Pseudo,
            Grade,
            OrdreGrade,
            AllianceRattachement,
            VersionExtension
        ]
    ];
    static classeObjetsForumContenus = Recensement; // Un joueur peut contenir des objets Recensement

    static ATTRIBUTS_OBJET = [
        Id,
        X,
        Y,
        TerrainDeChasse,
        Fourmiliere,
        Technologie,
        Activite,
        Colonise,
        TagAlliance,
        Rang,
        OrdreRadar,
        NiveauxRecherches,
        NiveauxConstructions,
        Nourriture,
        Materiaux,
        ArmeeJoueur,
        Coordonnees,
        EtatJoueur,
        DroitsFourmizzz
    ];

    /**
     * Indique s'il faut utiliser l'export public Fourmizzz (true) ou la requête page Membre.php (false).
     * Pour le joueur courant, la requête page est systématiquement utilisée.
     * @type {boolean}
     */
    utiliserExport = true;

    /**
     * @param {FonctionnaliteAlliance|null} [fonctionnaliteCreatrice=null]
     * @param {Object} [options={}]
     * @param {boolean} [options.utiliserExport=true] - Mode de récupération des données (true = export public, false = requête page).
     */
    constructor(fonctionnaliteCreatrice = null, options = {}) {
        super(fonctionnaliteCreatrice, options);
        this.utiliserExport = options.utiliserExport !== undefined ? Boolean(options.utiliserExport) : true;
    }

    /**
     * Détermine l'URL de base de l'API des exports publics en respectant le protocole du serveur.
     * @returns {string}
     * @private
     */
    static #getExportBaseUrl() {
        return `${location.protocol}//${location.hostname}/api/exports`;
    }

    /**
     * Envoie une requête au background via le bridge et attend la réponse.
     * @param {string} type
     * @param {Object} [payload={}]
     * @returns {Promise<Object>}
     * @private
     */
    static #demanderExportAuBackground(type, payload = {}) {
        const requestId = `export_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
        const responseType = `${type}_RESPONSE`;

        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                window.removeEventListener('message', onMessage);
                reject(new Error(`Timeout lors de la requête background ${type}`));
            }, 65000);

            function onMessage(event) {
                const data = event.data;
                if (!data || data.target !== 'outiiil' || data.type !== responseType || data.requestId !== requestId) {
                    return;
                }
                clearTimeout(timeout);
                window.removeEventListener('message', onMessage);
                resolve(data);
            }

            window.addEventListener('message', onMessage);
            window.postMessage({
                type: type,
                target: 'outiiil',
                requestId: requestId,
                baseUrl: Joueur.#getExportBaseUrl(),
                ...payload
            }, '*');
        });
    }

    /**
     * Récupère les données exportées d'un joueur spécifique depuis le background.
     * @param {string} pseudo
     * @returns {Promise<Object|null>}
     */
    static async recupererExportJoueur(pseudo) {
        if (!pseudo) return null;
        try {
            const response = await Joueur.#demanderExportAuBackground('GET_EXPORT', {
                typeExport: 'players',
                entrees: [pseudo]
            });
            if (!response || !response.ok || !Array.isArray(response.data)) {
                console.error('[Joueur] Erreur ou format inattendu pour l\'export du joueur:', response?.error || 'Reponse invalide ou export indisponible.', {
                    pseudo,
                    hasResponse: !!response,
                    ok: response?.ok,
                    dataType: response ? typeof response.data : 'undefined'
                });
                return null;
            }
            return response.data[0] || null;
        } catch (error) {
            console.error('[Joueur] Erreur lors de la recuperation de l\'export du joueur depuis le background:', error);
            return null;
        }
    }

    /**
     * Charge les données du joueur depuis sa page Membre.php ou depuis l'export public Fourmizzz
     * selon le flag `utiliserExport` (la requête page est systématiquement utilisée pour le joueur courant).
     * @param {boolean} [forcer=false] - Si true, autorise l'écrasement des données fournies à la création.
     * @returns {Promise<boolean>} Vrai si le chargement a réussi.
     */
    async chargerDonneesMembre(forcer = false) {
        const executerChargement = async () => {
            const estCourant = this === window.monProfilJoueur;
            if (estCourant || !this.utiliserExport) {
                return await this.chargerDonneesMembreParRequetePage();
            }
            return await this.chargerDonneesMembreDepuisExport();
        };

        if (forcer) {
            return await executerChargement();
        }
        return await this._sansEcraserDonneesInitiales(executerChargement);
    }

    /**
     * Charge les données du joueur via une requête AJAX vers sa page Membre.php.
     * @returns {Promise<boolean>} Vrai si le chargement a réussi.
     */
    async chargerDonneesMembreParRequetePage() {
        const pseudo = await this.lire('Pseudo');
        if (!pseudo) {
            console.error('[Joueur] Impossible de charger les données membre sans pseudo.');
            return false;
        }

        try {
            const html = await $j.ajax({ url: "https://" + Utils.serveur + ".fourmizzz.fr/Membre.php?Pseudo=" + pseudo });
            if (html.includes("Aucun joueur avec le pseudo")) {
                console.log(`[Joueur] Profil non trouvé pour: ${pseudo}`);
                return false;
            }

            const coordLink = $j(html).find(".boite_membre a[href^='carte.php?']");
            let href = coordLink.attr("href");
            const coords = href ? href.match(/x\s*=\s*(\d+)\s*(?:&|\s)*y\s*=\s*(\d+)/i) : null;
            await this.ecrire('Id', parseInt($j(html).find("a[href^='commerce.php?ID=']").attr("href").match(/\d+/g)[0], 10));
            await this.ecrire('X', coords ? parseInt(coords[1], 10) : -1);
            await this.ecrire('Y', coords ? parseInt(coords[2], 10) : -1);
            await this.ecrire('Activité', $j(html).find("table:eq(0) tr:eq(0) td:eq(0)").text().includes("Joueur en vacances") ? 'vacances' : await this.lire('Activité'));
            await this.ecrire('Activité', $j(html).find("table:eq(0) tr:eq(0) td:eq(0)").text().includes("Joueur banni") ? 'banni' : await this.lire('Activité'));
            await this.ecrire('Terrain de Chasse', numeral($j(html).find(".tableau_score tr:eq(1) td:eq(1)").text()).value());
            await this.ecrire('Fourmilière', numeral($j(html).find(".tableau_score tr:eq(2) td:eq(1)").text()).value());
            await this.ecrire('Technologie', numeral($j(html).find(".tableau_score tr:eq(3) td:eq(1)").text()).value());

            const etatText = $j(html).find("table:eq(0)").text();
            await this.ecrire('Colonisé', etatText.includes("Etat : Fourmilière soumise par "));

            const allianceRow = $j(html).find("table:eq(0) tr:contains('Alliance :')");
            if (allianceRow.length > 0) {
                let allianceTag = allianceRow.find("td:eq(1)").text().trim();
                await this.ecrire('Tag Alliance', (allianceTag === "-") ? "" : allianceTag);
            } else {
                await this.ecrire('Tag Alliance', "");
            }

            console.log(`[Joueur] Profil chargé pour ${pseudo}: X=${await this.lire('X')}, Y=${await this.lire('Y')}, Terrain de Chasse=${await this.lire('Terrain de Chasse')}, Colonisé=${await this.lire('Colonisé')}`);
            return true;
        } catch (error) {
            console.error(`[Joueur] Erreur AJAX lors de la récupération du profil pour: ${pseudo} (status: ${error?.status}, statusText: ${error?.statusText})`, error);
            return false;
        }
    }

    /**
     * Charge les données du joueur depuis l'export public Fourmizzz le plus récent.
     * @returns {Promise<boolean>} Vrai si le chargement a réussi.
     */
    async chargerDonneesMembreDepuisExport() {
        const pseudo = await this.lire('Pseudo');
        if (!pseudo) {
            console.error('[Joueur] Impossible de charger les données membre depuis l\'export sans pseudo.');
            return false;
        }

        const player = await Joueur.recupererExportJoueur(pseudo);
        if (!player) {
            console.log(`[Joueur] Profil non trouvé dans l'export pour: ${pseudo}`);
            return false;
        }

        await this.ecrire('Id', player.id);
        await this.ecrire('X', player.x);
        await this.ecrire('Y', player.y);

        if (player.isBanned) {
            await this.ecrire('Activité', 'banni');
        } else if (player.onHoliday) {
            await this.ecrire('Activité', 'vacances');
        }

        await this.ecrire('Terrain de Chasse', player.field);
        await this.ecrire('Fourmilière', player.buildingScore);
        await this.ecrire('Technologie', player.technologyScore);
        await this.ecrire('Colonisé', player.masterPlayerId !== null && player.masterPlayerId !== undefined);
        await this.ecrire('Tag Alliance', player.alliance || '');
        if (player.grade !== null && player.grade !== undefined) {
            await this.ecrire('Rang', player.grade);
        }

        console.log(`[Joueur] Profil chargé depuis l'export pour ${pseudo}: X=${await this.lire('X')}, Y=${await this.lire('Y')}, Terrain de Chasse=${await this.lire('Terrain de Chasse')}, Colonisé=${await this.lire('Colonisé')}`);
        return true;
    }

    /**
     * Complète le processus de rafraîchissement en chargeant les données spécifiques au joueur
     * qui ne sont pas sur le forum (page membre, constructions, recherches).
     * @returns {Promise<boolean>} Vrai si le chargement complémentaire a réussi.
     */
    async completerRafraichissement() {
        // Premier temps : chargement des données du joueur (export ou page Membre.php)
        const membreDataLoaded = await this.chargerDonneesMembre();
        if (!membreDataLoaded) {
            return false;
        }

        // Deuxième temps (optionnel) : chargement des constructions, recherches, armée et ressources
        if (await this.estJoueurCourant()) {
            // Pour le joueur courant, on charge les données "fraîches"

            // Enregistrement de la version de l'extension, du rang et des droits pour le joueur courant
            await this.ecrire('Version Extension', VERSION);
            await this.chargerRang();
            await this.chargerDroitsFourmizzz();

            // Constructions
            await this.chargerConstruction();

            // Recherches
            await this.chargerRecherche();

            // Armée et ressources
            try {
                const armee = await this.lire('Armée');
                const htmlArmee = await armee.getArmee();
                await armee.chargeData(htmlArmee);
                armee.unite[0] = Utils.ouvrieres;
                await this.ecrire('Armée', armee);
                await this.ecrire('Nourriture', Utils.nourriture);
                await this.ecrire('Matériaux', Utils.materiaux);
                await this.ecrire('Terrain de Chasse', Utils.terrain);
            } catch (error) {
                console.error(`[Joueur] Erreur lors du chargement de l'armée ou des ressources pour le joueur courant.`, error);
            }
        } else {
            // Pour les autres joueurs, on charge les données depuis le dernier recensement disponible
            if (this.objetsForumContenus && this.objetsForumContenus.length > 0) {
                // On suppose que le dernier recensement dans la liste est le plus récent
                const dernierRecensement = this.objetsForumContenus[this.objetsForumContenus.length - 1];
                const pseudo = await this.lire('Pseudo');
                console.log(`[Joueur] Chargement des données depuis le dernier recensement pour ${pseudo}.`);

                try {
                    // Lecture des ressources
                    await this.ecrire('Nourriture', await dernierRecensement.lire('Nourriture') || this.lire('Nourriture'));
                    await this.ecrire('Matériaux', await dernierRecensement.lire('Matériaux') || this.lire('Matériaux'));
                    await this.ecrire('Terrain de Chasse', await dernierRecensement.lire('Terrain de Chasse') || this.lire('Terrain de Chasse'));

                    // Lecture des niveaux de construction
                    const constructionsDict = await dernierRecensement.lire('Constructions');
                    if (constructionsDict) {
                        let currentConstruction = await this.lire('Niveaux Constructions');
                        let modifie = false;
                        CONSTRUCTION.forEach((nom, index) => {
                            const niveau = constructionsDict[nom];
                            if (niveau !== null && niveau !== undefined) {
                                currentConstruction[index] = niveau;
                                modifie = true;
                            }
                        });
                        if (modifie) await this.ecrire('Niveaux Constructions', currentConstruction);
                    }

                    // Lecture des niveaux de recherche
                    const recherchesDict = await dernierRecensement.lire('Recherches');
                    if (recherchesDict) {
                        let currentRecherche = await this.lire('Niveaux Recherches');
                        let modifie = false;
                        RECHERCHE.forEach((nom, index) => {
                            const niveau = recherchesDict[nom];
                            if (niveau !== null && niveau !== undefined) {
                                currentRecherche[index] = niveau;
                                modifie = true;
                            }
                        });
                        if (modifie) await this.ecrire('Niveaux Recherches', currentRecherche);
                    }

                    // Lecture de l'armée (NOM_UNITES est en pluriel)
                    const unitesDict = await dernierRecensement.lire('Unités');
                    if (unitesDict) {
                        let currentArmee = await this.lire('Armée');
                        let modifie = false;
                        NOM_UNITES.forEach((nomUnite, index) => {
                            const quantite = unitesDict[nomUnite];
                            if (quantite !== null && quantite !== undefined) {
                                currentArmee.unite[index] = quantite;
                                modifie = true;
                            }
                        });
                        if (modifie) await this.ecrire('Armée', currentArmee);
                    }

                    console.log(`[Joueur] Données du recensement chargées pour ${pseudo}.`);
                } catch (error) {
                    console.error(`[Joueur] Erreur lors de la lecture des données du recensement pour ${pseudo}.`, error);
                }
            }
        }

        return true;
    }

    async chargerRang() {
        const pseudo = await this.lire('Pseudo');
        if (!pseudo) return false;
        try {
            const data = await $j.ajax({
                type: "post",
                url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?Membres",
                dataType: "text",
                data: {
                    "xajax": "membre",
                    "xajaxargs[]": "",
                    "xajaxr": moment().valueOf()
                }
            });

            // Analyse standard du XML via DOMParser pour extraire proprement le CDATA.
            const xmlDoc = new DOMParser().parseFromString(data, "text/xml");
            const allianceCmd = xmlDoc.querySelector("cmd[t='alliance']");
            const htmlContent = allianceCmd.textContent;

            const doc = $j("<div/>").html(htmlContent);
            const table = doc.find("#tabMembresAlliance");
            let pseudoIdx = -1;
            let rangIdx = -1;
            table.find("tr").each((idx, tr) => {
                const ths = $j(tr).find("th, td");
                ths.each((cIdx, cell) => {
                    const text = $j(cell).text().trim();
                    if (text === "Pseudo") pseudoIdx = cIdx;
                    if (text === "Rang") rangIdx = cIdx;
                });
                if (pseudoIdx !== -1 && rangIdx !== -1) return false;
            });
            if (pseudoIdx === -1) pseudoIdx = 3;
            if (rangIdx === -1) rangIdx = 2;
            let rangTrouve = null;
            table.find("tbody tr, tr").each((idx, tr) => {
                const tds = $j(tr).find("td");
                const cellPseudo = $j(tds[pseudoIdx]).text().trim();
                if (cellPseudo === pseudo) {
                    rangTrouve = $j(tds[rangIdx]).text().trim();
                    return false;
                }
            });
            if (rangTrouve) {
                await this.ecrire('Rang', rangTrouve);
                return true;
            }
        } catch (error) {
            console.error(`[Joueur] Erreur lors du chargement du rang :`, error);
        }
        return false;
    }

    async chargerDroitsFourmizzz() {
        const rang = await this.lire('Rang');
        if (!rang) return false;
        try {
            const data = await $j.ajax({
                type: "post",
                url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?Options",
                dataType: "text",
                data: {
                    "xajax": "getConfiguration",
                    "xajaxargs[]": "",
                    "xajaxr": moment().valueOf()
                }
            });

            // Analyse standard du XML via DOMParser pour extraire proprement le CDATA.
            const xmlDoc = new DOMParser().parseFromString(data, "text/xml");
            const allianceCmd = xmlDoc.querySelector("cmd[t='alliance']");
            const htmlContent = allianceCmd.textContent;

            const doc = $j("<div/>").html(htmlContent);
            const table = doc.find("#AffichageRang table");
            const headerTr = table.find("tr").eq(2);
            const headerCells = headerTr.find("td, th");
            let droitsActuels = await this.lire('Droits Fourmizzz');
            const colMap = {};
            headerCells.each((cIdx, cell) => {
                const text = $j(cell).text().trim().toLowerCase();
                for (const key of Object.keys(droitsActuels)) {
                    if (Utils.normaliser(text) === Utils.normaliser(key)) {
                        colMap[key] = cIdx;
                    }
                }
            });
            let targetTr = null;
            table.find("tr").each((idx, tr) => {
                const strong = $j(tr).find("td strong").first();
                if (strong.length) {
                    const trRang = strong.text().trim();
                    if (trRang === rang.trim()) {
                        targetTr = $j(tr);
                        return false;
                    }
                }
            });
            if (targetTr) {
                const tds = targetTr.find("td");
                for (const key in colMap) {
                    const colIdx = colMap[key];
                    const td = $j(tds[colIdx]);
                    const img = td.find("img");
                    if (img.length) {
                        droitsActuels[key] = true;
                    } else {
                        droitsActuels[key] = false;
                    }
                }
            }
            await this.ecrire('Droits Fourmizzz', droitsActuels);
            return true;
        } catch (error) {
            console.error(`[Joueur] Erreur lors du chargement des droits :`, error);
        }
        return false;
    }

    /**
     * Charge les données du joueur courant en extrayant son pseudo de la page,
     * puis lance le chargement complet de ses informations.
     * @returns {Promise<boolean>} Vrai si le chargement a réussi.
     */
    async chargerJoueurCourant() {
        const pseudo = $j("#pseudo").text();
        if (!pseudo) {
            console.error('[Joueur] Impossible de trouver le pseudo du joueur courant sur la page.');
            return false;
        }
        await this.ecrire('Pseudo', pseudo);
        console.log(`[Joueur] Chargement du joueur courant : ${pseudo}`);
        return await this.completerRafraichissement();
    }

    /**
     * Effectue un recensement complet du joueur et l'enregistre sur le forum.
     * @returns {Promise<Boolean>} Vrai si le recensement a été effectué et enregistré avec succès.
     */
    async effectuerRecensement() {

        try {
            // 1. Charger les données du joueur (assure que les ressources/constructions/recherches/unités sont à jour)
            const rafraichissementReussi = await this.completerRafraichissement(); // Ne pas charger les objets contenus ici
            if (!rafraichissementReussi) {
                console.error(`[Joueur] Échec du rafraîchissement du profil pour le recensement.`);
                return false;
            }

            // 2. Préparer les données pour le nouvel objet Recensement
            const donneesRecensement = {};

            // Ressources et Terrain de Chasse
            donneesRecensement['Ressources'] = {
                'Nourriture': await this.lire('Nourriture'),
                'Matériaux': await this.lire('Matériaux'),
                'Terrain de Chasse': await this.lire('Terrain de Chasse')
            };

            // Constructions
            const constructions = {};
            const levelsC = await this.lire('Niveaux Constructions');
            CONSTRUCTION.forEach((nom, index) => {
                constructions[nom] = levelsC[index];
            });
            donneesRecensement['Constructions'] = constructions;

            // Recherches
            const recherches = {};
            const levelsR = await this.lire('Niveaux Recherches');
            RECHERCHE.forEach((nom, index) => {
                recherches[nom] = levelsR[index];
            });
            donneesRecensement['Recherches'] = recherches;

            // Unités
            const unites = {};
            const currentArmee = await this.lire('Armée');
            currentArmee.unite.forEach((quantite, index) => {
                const nomUnite = NOM_UNITES[index];
                if (nomUnite) {
                    unites[nomUnite] = quantite;
                }
            });
            donneesRecensement['Unités'] = unites;
            donneesRecensement['Date Recensement'] = moment().toISOString();

            // 3. Créer l'objet Recensement
            let recensementInstance = new Recensement(this.fonctionnaliteCreatrice, {
                objetParent: this,
                donneesInitiales: donneesRecensement
            });
            this.objetsForumContenus.push(recensementInstance); // Ajouter à la liste des objets contenus
            console.log(`[Joueur] Nouvelle instance de Recensement créée: `, recensementInstance);

            // 5. Enregistrer le recensement sur le forum
            await recensementInstance.enregistrerSurForum();
            return true;

        } catch (error) {
            console.error(`[Joueur] Erreur lors de l'exécution du recensement pour ${await this.lire('Pseudo')}:`, error);
            throw error;
        }
    }

    /**
     * Indique si la tâche (construction ou recherche) enregistrée dans la boîte C+ est arrivée
     * à échéance. Une date de fin absente ou illisible est considérée comme échue : la page du
     * jeu doit alors être relue pour réaligner la boîte.
     * @param {String} type - "construction" ou "recherche".
     * @returns {Boolean} - Vrai si une tâche est enregistrée et que sa date de fin est dépassée.
     * @private
     */
    #tacheExpiree(type) {
        try {
            const data = JSON.parse(localStorage.getItem("outiiil_evolution")) || {};
            if (!data[type]) return false; // Pas de tâche enregistrée : rien à expirer
            if (!data["exp" + type]) return true; // Tâche enregistrée sans date de fin : échue
            const fin = moment(data["exp" + type]);
            if (!fin.isValid()) return true;
            return fin.diff(moment()) < 0;
        } catch (e) {
            console.warn("[Joueur] Lecture de la progression impossible :", e);
            return false;
        }
    }

    async estJoueurCourant() {
        const estCourant = await this.lire('Pseudo') == await monProfilJoueur.lire('Pseudo');
        if (estCourant && this.idSujet) { //S'assurer que le chargement inclu bien le forum
            monProfilJoueur = this;
        }
        return estCourant;
    }

    async estAttaquable() {
        return await this.lire('Terrain de Chasse') >= ((Utils.terrain * 0.5) + 1) && await this.lire('Terrain de Chasse') <= ((Utils.terrain * 3) - 1);
    }

    async estAttaquant() {
        return ((await this.lire('Terrain de Chasse') * 0.5) + 1) <= Utils.terrain && ((await this.lire('Terrain de Chasse') * 3) - 1) >= Utils.terrain;
    }

    async getTDP() {
        const constr = await this.lire('Niveaux Constructions');
        const rech = await this.lire('Niveaux Recherches');
        return constr[3] + constr[4] + rech[0];
    }

    async getTempsParcours(x = monProfilJoueur.lire('X'), y = monProfilJoueur.lire('Y')) {
        // Resolve coords if they are promises
        const targetX = x instanceof Promise ? await x : x;
        const targetY = y instanceof Promise ? await y : y;

        const selfX = await this.lire('X');
        const selfY = await this.lire('Y');

        if (selfX === -1 || selfY === -1) {
            console.warn(`[Joueur] Calcul du temps de parcours pour ${await this.lire('Pseudo')} sans coordonnées chargées.`);
            return Infinity;
        }

        const nivRech = await this.lire('Niveaux Recherches');
        return Math.ceil(Math.pow(0.9, nivRech[6]) * 637200 * (1 - Math.exp(-(Math.sqrt(Math.pow(targetX - selfX, 2) + Math.pow(targetY - selfY, 2)) / 350))));
    }

    async getTempsParcours2(joueur) {
        const selfX = await this.lire('X');
        const selfY = await this.lire('Y');
        const targetX = await joueur.lire('X');
        const targetY = await joueur.lire('Y');

        if (selfX === -1 || selfY === -1 || targetX === -1 || targetY === -1) {
            console.warn(`[Joueur] Calcul du temps de parcours entre ${await this.lire('Pseudo')} et ${await joueur.lire('Pseudo')} sans coordonnées chargées.`);
            return Infinity;
        }

        const nivRech = await this.lire('Niveaux Recherches');
        return Math.ceil(Math.pow(0.9, nivRech[6]) * 637200 * (1 - Math.exp(-(Math.sqrt(Math.pow(targetX - selfX, 2) + Math.pow(targetY - selfY, 2)) / 350))));
    }

    async getLienFourmizzz() {
        const p = await this.lire('Pseudo');
        return p != "Vous" || p != "Ennemie" ? `<a href="Membre.php?Pseudo=${p}" class='o_lien'>${p}</a>` : p;
    }

    async attenteSynchro() {
        const time = await this.getTempsParcours();
        return 60 - (moment().add(time, 's').seconds() % 60);
    }

    /**
     * Charge les niveaux de construction.
     * Si l'argument html est fourni, il est utilisé pour le parsing.
     * Sinon, tente de charger depuis le localStorage ou via une requête AJAX si nécessaire.
     * @param {string} [html=null] - Contenu HTML de la page construction.php.
     * @returns {Promise<boolean>} Vrai si le chargement a réussi ou n'était pas nécessaire.
     */
    async chargerConstruction(html = null) {
        if (!html) {
            await this.chargerDepuisLocalStorage("outiiil_joueur");
            const levels = await this.lire('Niveaux Constructions');
            // La page du jeu est relue si les niveaux sont inconnus ou si la construction enregistrée
            // dans la boîte est arrivée à échéance (l'extension n'a pas été rafraîchie pendant la
            // construction). C'est la seule façon de connaître la date de fin réelle et de réaligner
            // le chrono de la boîte, qui serait sinon décalé.
            if (!levels.every((elt) => elt == -1) && !this.#tacheExpiree('construction')) return true;
            try {
                html = await $j.ajax({ url: "https://" + Utils.serveur + ".fourmizzz.fr/construction.php" });
            } catch (error) {
                console.error(`[Joueur] Erreur AJAX lors de la récupération des constructions.`, error);
                return false;
            }
        }

        let parsed = $j("<div/>").append(html);
        const levels = await this.lire('Niveaux Constructions');
        parsed.find(".ligneAmelioration").each((i, elt) => { levels[i] = parseInt($j(elt).find(".niveau_amelioration").text().split(" ")[1]); });
        await this.ecrire('Niveaux Constructions', levels);
        console.log(`[Joueur.chargerConstruction] Niveaux de construction chargés pour ${await this.lire('Pseudo')}:`, levels);

        // Même sélecteur que la page construction.php : le bloc central peut contenir plusieurs
        // <strong>, dont la concaténation fausserait le temps restant (et donc la date de fin).
        let ligne = parsed.find("#centre > strong").text(),
            construction = ligne.substring(2, ligne.indexOf("se termine") - 1),
            time = parseInt(ligne.split(',')[0].split('(')[1]);

        console.log(`[Joueur.chargerConstruction] Construction en cours: ${construction}, temps restant: ${time}s`);
        // si il y a une construction en cours les données expirent à la fin de cette construction
        if (construction) {
            let dataEvo = JSON.parse(localStorage.getItem("outiiil_evolution")) || {};
            // on enregistre la construction si elle est inconnue ou si celle connue est terminée
            // (sinon la boîte conserve une construction périmée et son timer ne redescend jamais à zéro)
            if (!dataEvo.hasOwnProperty("construction") || !dataEvo.expConstruction || moment(dataEvo.expConstruction).diff(moment()) < 0) {
                // si on pas les infos en localstorage
                dataEvo.construction = construction.substr(0, 1).toUpperCase() + construction.substr(1);
                dataEvo.expConstruction = moment().add(time, 's');
                dataEvo.startConstruction = moment();
                localStorage.setItem("outiiil_evolution", JSON.stringify(dataEvo));
            }
        } else {
            // aucune construction en cours : celle éventuellement enregistrée est terminée,
            // on la retire pour éviter d'incrémenter son niveau une seconde fois
            let dataEvo = JSON.parse(localStorage.getItem("outiiil_evolution")) || {};
            if (dataEvo.hasOwnProperty("construction") && dataEvo.expConstruction && moment(dataEvo.expConstruction).diff(moment()) < 0) {
                delete dataEvo.construction;
                delete dataEvo.expConstruction;
                delete dataEvo.startConstruction;
                localStorage.setItem("outiiil_evolution", JSON.stringify(dataEvo));
            }
        }
        await this.enregistrerLocalStorage();
        return true;
    }

    /**
     * Charge les niveaux de recherche.
     * Si l'argument html est fourni, il est utilisé pour le parsing.
     * Sinon, tente de charger depuis le localStorage ou via une requête AJAX si nécessaire.
     * @param {string} [html=null] - Contenu HTML de la page laboratoire.php.
     * @returns {Promise<boolean>} Vrai si le chargement a réussi ou n'était pas nécessaire.
     */
    async chargerRecherche(html = null) {
        if (!html) {
            await this.chargerDepuisLocalStorage("outiiil_joueur");
            const levels = await this.lire('Niveaux Recherches');
            // La page du jeu est relue si les niveaux sont inconnus ou si la recherche enregistrée
            // dans la boîte est arrivée à échéance (l'extension n'a pas été rafraîchie pendant la
            // recherche). C'est la seule façon de connaître la date de fin réelle et de réaligner
            // le chrono de la boîte, qui serait sinon décalé.
            if (!levels.every((elt) => elt == -1) && !this.#tacheExpiree('recherche')) return true;
            try {
                html = await $j.ajax({ url: "https://" + Utils.serveur + ".fourmizzz.fr/laboratoire.php" });
            } catch (error) {
                console.error(`[Joueur] Erreur AJAX lors de la récupération des recherches.`, error);
                return false;
            }
        }

        let parsed = $j("<div/>").append(html);
        const levels = await this.lire('Niveaux Recherches');
        parsed.find(".ligneAmelioration").each((i, elt) => { levels[i] = parseInt($j(elt).find(".niveau_amelioration").text().split(" ")[1]); });
        await this.ecrire('Niveaux Recherches', levels);
        console.log(`[Joueur.chargerRecherche] Niveaux de recherche chargés pour ${await this.lire('Pseudo')}:`, levels);

        let ligne = parsed.find("#centre strong").text();
        let recherche = ligne.substring(2, ligne.indexOf("termin") - 1),
            time = parseInt(ligne.split(",")[0].split("(")[1]);

        console.log(`[Joueur.chargerRecherche] Recherche en cours: ${recherche}, temps restant: ${time}s`);
        // si il y a une recherche en cours les données expirent à la fin de cette construction
        if (recherche) {
            let dataEvo = JSON.parse(localStorage.getItem("outiiil_evolution")) || {};
            // on enregistre la recherche si elle est inconnue ou si celle connue est terminée
            // (sinon la boîte conserve une recherche périmée et son timer ne redescend jamais à zéro)
            if (!dataEvo.hasOwnProperty("recherche") || !dataEvo.expRecherche || moment(dataEvo.expRecherche).diff(moment()) < 0) {
                // si on pas les infos en localstorage
                dataEvo.recherche = recherche;
                dataEvo.expRecherche = moment().add(time, 's');
                dataEvo.startRecherche = moment();
                localStorage.setItem("outiiil_evolution", JSON.stringify(dataEvo));
            }
        } else {
            // aucune recherche en cours : celle éventuellement enregistrée est terminée,
            // on la retire pour éviter d'incrémenter son niveau une seconde fois
            let dataEvo = JSON.parse(localStorage.getItem("outiiil_evolution")) || {};
            if (dataEvo.hasOwnProperty("recherche") && dataEvo.expRecherche && moment(dataEvo.expRecherche).diff(moment()) < 0) {
                delete dataEvo.recherche;
                delete dataEvo.expRecherche;
                delete dataEvo.startRecherche;
                localStorage.setItem("outiiil_evolution", JSON.stringify(dataEvo));
            }
        }
        await this.enregistrerLocalStorage();
        return true;
    }
    /**
    *
    */
    getHistorique(id) {
        $j.get("http://outiiil.fr/fzzz/" + Utils.serveur + "/player/" + $j("a[href^='commerce.php?ID=']").attr("href").match(/\d+/g)[0], (data) => {
            // Creation du graphique
            let histoAlliance = new Array(), histoDate = new Array(), donnees = JSON.parse(data);
            let chart = new Highcharts.Chart({
                chart: {
                    renderTo: id,
                    type: "spline",
                    backgroundColor: null,
                    height: 320
                },
                data: {
                    csv: donnees.message,
                    itemDelimiter: ';',
                    parsed: (columns) => {
                        histoDate = columns.slice().splice(0, 1)[0];
                        histoAlliance = columns.splice(1, 1)[0];
                    },
                    firstRowAsNames: false
                },
                title: { text: '' },
                credits: { enabled: false },
                tooltip: {
                    crosshairs: [true],
                    formatter: function () {
                        let s = Highcharts.dateFormat("%A %e %b", this._x);
                        $j.each(this.points, function () { s += "<br/><span style='color:" + this.series.color + "'>\u25CF</span> " + this.series.name + ": <b>" + numeral(this._y).format() + "</b>"; });
                        return s;
                    },
                    shared: true,
                    useHTML: true,
                },
                plotOptions: {
                    series: {
                        marker: {
                            radius: 3
                        }
                    }
                },
                xAxis: {
                    lineColor: "#333333",
                    startOnTick: true,
                    labels: { style: { color: "#222222" } },
                    min: moment().subtract(30, "days").valueOf()
                },
                yAxis: {
                    title: { text: null },
                    lineColor: "#333333",
                    gridLineColor: "#333333",
                    labels: { align: "left", x: 0, y: -2, style: { color: "#222222" } }
                },
                series: [
                    { name: "Terrain", color: "#21610B", type: "areaspline" },
                    { name: "Fourmilière", color: "#DF7401", type: "areaspline", visible: false },
                    { name: "Technologie", color: "#FF0000", type: "areaspline", visible: false },
                    { name: "Banni", color: "#6E6E6E", visible: false },
                    { name: "Vacance", color: "#013ADF", visible: false }
                ]
            });
            $j("span[id^=o_selectHisto]").click((e) => {
                let chart = $j("#o_chartJoueur").highcharts(), histo = $j(e.currentTarget).attr("data");
                $j("span[id^=o_selectHisto]").removeClass("active");
                $j(e.currentTarget).addClass("active");
                if (histo == "all")
                    chart.xAxis[0].update({ min: moment("2016-01-01").valueOf() });
                else
                    chart.xAxis[0].update({ min: moment().subtract(histo, "days").valueOf() });
                // Style
                $j("#o_bouton_range span.active").addClass("ligne_paire");
                $j("#o_bouton_range span:not(.active)").removeClass("ligne_paire");
            });
            // ajout d'un tableau pour l'historique des alliance
            if (histoDate.length) {
                let html = "", ligne = "", i = 0, nbJour = 0, cDate = moment(histoDate[0]), cTeam = histoAlliance[0], fDate = moment(cDate);
                while (!moment().isSame(cDate, "day")) { // tant qu'on est pas arrivé à aujourd'hui
                    if (moment(histoDate[i]).isSame(cDate, "day")) { // si les dates sont continue
                        if (cTeam != histoAlliance[i]) { // si on a changé d'alli
                            html += `<tr><td class='left'>${fDate.format("DD/MM/YYYY")} -> ${cDate.format("DD/MM/YYYY")} (${(nbJour > 1 ? nbJour + " jours" : nbJour + " jour")})</td><td class='centre'>${cTeam != "0" ? `<a href='/classementAlliance.php?alliance=${cTeam}'>${cTeam}` : "Sans alliance"}</a></td></tr>`;
                            nbJour = 1;
                            cTeam = histoAlliance[i];
                            fDate = moment(cDate).add(1, "days");
                        } else
                            nbJour++;
                        i++;
                    }
                    cDate.add(1, "days");
                }
                if (nbJour != 1)
                    html += `<tr><td class='left'>${fDate.format("DD/MM/YYYY")} -> ${cDate.format("DD/MM/YYYY")} (${(nbJour > 1 ? nbJour + " jours" : nbJour + " jour")})</td><td class='centre'>${cTeam != "0" ? `<a href='/classementAlliance.php?alliance=${cTeam}'>${cTeam}` : "Sans alliance"}</a></td></tr>`;
                $j("#" + id).after("<table id='o_historiqueAlliance' cellspacing=0><thead><tr class='gras even'><th>Date</th><th>Alliance</th></tr></thead><tbody>" + html + "</tbody></table>");
                $j("#o_historiqueAlliance tr:even").addClass("ligne_paire");
            }
        });
    }
    /**
    *
    */
    async getLigneRadar(radar, id, indice) { // Make method async
        const pseudoParam = await this.lire('Pseudo'); // Get the raw return value
        const pseudo = (typeof pseudoParam === 'object' && pseudoParam !== null && pseudoParam.hasOwnProperty('valeur')) ? pseudoParam.valeur : pseudoParam;
        let enVacances = await this.lire('Activité') === 'vacances';
        let cellTerrain = await this.estAttaquable() ? `<a class="gras ${enVacances ? "blue_light" : ""} href="/ennemie.php?Attaquer=${await this.lire('Id')}&lieu=1">${numeral(await this.lire('Terrain de Chasse')).format()}</a>` : `<span ${enVacances ? `class="blue_light" title="En vacances"` : ""}>${numeral(await this.lire('Terrain de Chasse')).format()}</span>`;
        $j(id).append(`<tr id="o_item_${indice}" class="lien"><td><a id="o_maj_${await this.lire('Id')}" class='o_actualiser' href=""><img src="${IMG_ACTUALISER}" alt="grade" height="20"/></a></td><td id="o_nom_${await this.lire('Id')}" class="left" title=""><a class="gras ${enVacances ? "blue_light" : ""}" href="Membre.php?Pseudo=${pseudo}">${pseudo}</a></td><td id="o_terrain_${await this.lire('Id')}" class="right reduce" title="">${cellTerrain}</td></tr>`);
        // event
        $j("#o_maj_" + await this.lire('Id')).click(async (e) => {
            console.log(`[Joueur.getLigneRadar] Clic sur le bouton de rafraîchissement pour joueur: ${pseudo}, ID: ${await this.lire('Id')}`);
            e.preventDefault(); // Empêche le rechargement de la page
            try {
                let oldTerrain = numeral($j("#o_terrain_" + await this.lire('Id')).text()).value(), oldEtat = await this.lire('Activité'), bSave = false;
                $j({ deg: 0 }).animate({ deg: 360 }, { duration: 600, step: (now) => { $j(e.currentTarget).find("img").css({ transform: "rotate(" + now + "deg)" }); } });

                if (await this.chargerDonneesMembre(true)) {
                    console.log(`[Joueur.getLigneRadar] chargerDonneesMembre réussi pour ${pseudo}. Nouveau terrain: ${await this.lire('Terrain de Chasse')}, Nouvel état: ${await this.lire('Activité')}`);
                    // si il y une différence de terrain
                    let diff = await this.lire('Terrain de Chasse') - oldTerrain;
                    let enVacances = await this.lire('Activité') === 'vacances';
                    let cellTerrain = await this.estAttaquable() ? `<a class="gras ${enVacances ? "blue_light" : ""} href="/ennemie.php?Attaquer=${await this.lire('Id')}&lieu=1">${numeral(await this.lire('Terrain de Chasse')).format()}</a>` : `<span ${enVacances ? `class="blue_light" title="En vacances"` : ""}>${numeral(await this.lire('Terrain de Chasse')).format()}</span>`;
                    // si le joueur est sortie de MV ou si il a mis le MV
                    if (oldEtat != await this.lire('Activité')) {
                        console.log(`[Joueur.getLigneRadar] Changement de statut pour ${pseudo}. Ancien état: ${oldEtat}, Nouvel état: ${await this.lire('Activité')}`);
                        $j("#o_terrain_" + await this.lire('Id')).html(cellTerrain);
                        if (enVacances)
                            $j("#o_nom_" + await this.lire('Id') + " a").addClass("blue_light");
                        else
                            $j("#o_nom_" + await this.lire('Id') + " a").removeClass("blue_light");
                        bSave = true;
                    }
                    if (diff) {
                        console.log(`[Joueur.getLigneRadar] Différence de terrain pour ${pseudo}. Diff: ${diff}`);
                        $j("#o_terrain_" + await this.lire('Id'))
                            .html(cellTerrain)
                            .effect("highlight", { color: (diff > 0 ? "#458D58" : "#8D4545") }, 1000)
                            .attr("title", numeral(diff).format())
                            .tooltip({
                                position: { my: "left+10 center", at: "right center" },
                                content: `<span class='${diff > 0 ? "green_light" : "red_xlight"}'>${diff > 0 ? "+ " + $j("#o_terrain_" + await this.lire('Id')).attr("title") : $j("#o_terrain_" + await this.lire('Id')).attr("title")} cm²</span>`,
                                hide: { effect: "fade", duration: 10 },
                                tooltipClass: "warning-tooltip ui-tooltip-right"
                            }).tooltip("open");
                        bSave = true;
                    }
                    bSave && await radar.sauvegarder();
                } else {
                    console.warn(`[Joueur.getLigneRadar] chargerProfil a échoué pour ${pseudo}.`);
                    $j.toast({ ...TOAST_WARNING, text: `Le joueur ${pseudo} n'existe plus.` });
                    await radar.supprimeJoueur(this);
                    await radar.sauvegarder();
                    await radar.actualiser();
                }
            } catch (error) {
                console.error(`[Joueur.getLigneRadar] Erreur lors du rafraîchissement du profil pour ${pseudo}:`, error);
                $j.toast({ ...TOAST_ERROR, text: `Erreur lors du rafraîchissement du joueur ${pseudo}.` });
            }
            return false; // Assure que l'événement ne se propage pas et que le navigateur ne suit pas le lien
        });
        // tooltip vacance...
        $j("#o_terrain_" + await this.lire('Id')).tooltip({ position: { my: "left+10 center", at: "right center" }, tooltipClass: "warning-tooltip" });
        // creation du tooltip sur les joueurs pour avoir le temps de trajet
        $j("#o_nom_" + await this.lire('Id')).tooltip({
            position: { my: "left+10 bottom", at: "right center" },
            content: async (callback) => {
                if (radar.joueurs.hasOwnProperty(pseudo)) {
                    const joueurInRadar = radar.joueurs[pseudo];
                    const tempsParcours = await monProfilJoueur.getTempsParcours2(joueurInRadar);
                    const contentHtml = `<table><tr><td>Temps de trajet</td><td class="right">${Utils.intToTime(tempsParcours)}</td></tr><td>Retour le</td><td class="right">${moment().add(tempsParcours, 's').format("D MMM à HH[h]mm[m]ss[s]")}</td><tr></tr></table>`;
                    callback(contentHtml);
                } else {
                    console.warn(`[Joueur.getLigneRadar] Joueur ${pseudo} not found in radar.joueurs for content. Displaying NC.`);
                    callback("NC");
                }
            },
            hide: { effect: "fade", duration: 10 },
            tooltipClass: "warning-tooltip ui-tooltip-right"
        });
    }
    /**
    *
    */
    static rechercher(elt) {
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/classementAlliance.php",
            data: {
                "requete": elt,
                "recherche": 1,
                "prioriteRecherche": "joueur"
            }
        });
    }
    /**
     * Surcharge pour gérer la visibilité dynamique du Rang si le Grade est présent.
     * @param {Array<String>} liste - Liste des noms de colonnes.
     * @returns {Object} Propriétés d'affichage.
     * @static
     */
    static recupererProprietesAffichage(liste) {
        const proprietes = super.recupererProprietesAffichage(liste);
        if (liste && liste.includes('Grade') && proprietes['Rang']) {
            proprietes['Rang'].visible = false;
        }
        return proprietes;
    }
})
