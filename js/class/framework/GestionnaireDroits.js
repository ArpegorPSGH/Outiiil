/**
 * GestionnaireDroits.js
 * Gère les droits d'accès Outiiil par joueur et par fonctionnalité,
 * en générant dynamiquement les classes d'objet et de paramètres associées.
 */

/**
 * Gestionnaire global des droits Outiiil et Fourmizzz de l'alliance.
 * Découvre les fonctionnalités enregistrées, génère dynamiquement `ObjetForumDroits`
 * ainsi que ses paramètres de droits, et synchronise les entrées avec le forum.
 *
 * @class GestionnaireDroits
 * @extends ObjetForum
 */
Utils.register(class GestionnaireDroits extends ObjetForum {
    // --- Configuration statique ---

    /**
     * Configuration déclarative. Version de la logique de fonctionnement du gestionnaire de droits.
     * @type {String}
     */
    static VERSION_LOGIQUE = '1.0.0';

    /**
     * Liste ordonnée des niveaux de droits (du plus faible au plus élevé).
     * @type {Array<String>}
     * @static
     * @private
     */
    static #NIVEAUX_ORDONNES = ['B', 'R', 'N', 'A'];

    /**
     * Configuration déclarative. Historique des noms et lieux pour les paramètres de droits.
     * @static
     * @type {Array<Object>}
     */
    static LOCATION_HISTORY = [{ section: 'Droits Outiiil', lieu: 'titre', visibilite: 'caché' }];

    /**
     * Formats historiques pour les paramètres de pseudo et de droits.
     * Le nom '{abrev}' sert de template.
     * @static
     * @type {Array<Object>}
     */
    static FORMAT_HISTORY = [{ nom_pseudo: 'p', nom_droit: '{abrev}', format: ' (nom):(valeur) |' }];

    /**
     * Spécifie le type d'objet contenu. La classe `ObjetForumDroits` créée dynamiquement sera assignée ici.
     * @static
     * @type {typeof ObjetForum|null}
     */
    static classeObjetsForumContenus = null;

    // --- Propriétés d'instance ---

    /**
     * Contiendra la liste des instances d'`ObjetForum` représentant les droits pour chaque joueur.
     * @type {Array<ObjetForum>}
     */
    objetsForumContenus = [];

    /**
     * Cache qui associe un pseudo de joueur à son instance `ObjetForumDroits` pour un accès O(1).
     * @type {Map<String, ObjetForum>}
     * @private
     */
    #mapDroits = new Map();

    // --- Initialisation ---

    /**
     * Découvre les fonctionnalités, crée dynamiquement les classes de droits et configure le gestionnaire.
     */
    constructor() {
        super(null); // Le GestionnaireDroits est global, pas de fonctionnalité créatrice directe.

        // Étape 1 : Création de la classe ObjetForumDroits
        class ObjetForumDroits extends ObjetForum { }
        ObjetForumDroits.VERSION_LOGIQUE = this.constructor.VERSION_LOGIQUE; // Peupler la VERSION_LOGIQUE de l'ObjetForumDroits
        ObjetForumDroits.LOCATION_HISTORY = [...new Map(this.constructor.LOCATION_HISTORY.map(item => [JSON.stringify(item), item])).values()];

        // Étape 2 : Découverte des fonctionnalités et création des paramètres de droits
        const parametresDroitClasses = [];

        // Ajout d'un paramètre pour le pseudo, essentiel pour la synchronisation
        const ParametrePseudo = class extends ParametreObjetForum { valeur = ''; };
        Object.defineProperty(ParametrePseudo, 'name', { value: 'ParametrePseudo' });
        ParametrePseudo.VERSION_LOGIQUE = this.constructor.VERSION_LOGIQUE;
        ParametrePseudo.NOM_APPEL = ['Pseudo'];
        ParametrePseudo.FORMAT_HISTORY = this.constructor.FORMAT_HISTORY.map(f => ({ nom: f.nom_pseudo, format: f.format }));
        parametresDroitClasses.push(ParametrePseudo);

        const fonctionnalites = registreClasses.FonctionnaliteAlliance || new Map();

        // Génère un ParametreDroit dédié pour chaque fonctionnalité d'alliance enregistrée
        for (const [nomFonctionnalite, classeFonctionnalite] of fonctionnalites) {
            const nomClassePourParametre = `ParametreDroit_${nomFonctionnalite.replace(/\s+/g, '')}`;
            const ParametreDroit = class extends ParametreObjetForum {
                valeur = 'B'; // Droit par défaut
            };
            Object.defineProperty(ParametreDroit, 'name', { value: nomClassePourParametre });
            ParametreDroit.VERSION_LOGIQUE = this.constructor.VERSION_LOGIQUE;

            const abrevs = [...new Set(classeFonctionnalite.ABREVIATIONS_HISTORY || [])];

            // Construction de FORMAT_HISTORY pour le paramètre de droit
            const formatHistory = [];
            const formatTemplates = [...new Set(this.constructor.FORMAT_HISTORY.map(f => ({ nom: f.nom_droit, format: f.format })))];

            formatTemplates.forEach(formatInfo => {
                abrevs.forEach(abrev => {
                    const nomFinal = formatInfo.nom.replace('{abrev}', abrev);
                    formatHistory.push({ nom: nomFinal, format: formatInfo.format });
                });
            });

            ParametreDroit.FORMAT_HISTORY = formatHistory;
            parametresDroitClasses.push(ParametreDroit);
        }
        console.log('ParametresDroitClasses', parametresDroitClasses)
        // Étape 3 : Finalisation de la classe ObjetForumDroits et exposition globale pour GestionnaireVersions
        ObjetForumDroits.PARAMETRES_OBJET = [parametresDroitClasses];
        this.constructor.classeObjetsForumContenus = ObjetForumDroits;
        window.ObjetForumDroits = ObjetForumDroits;
    }

    // --- Vérification et accès aux droits ---

    /**
     * Détermine si le joueur actuel a un niveau de droit suffisant pour une fonctionnalité donnée.
     * @async
     * @param {String} abrevFonctionnalite - L'abréviation de la fonctionnalité à vérifier.
     * @param {String} niveauOutiiilRequis - Le niveau de droit Outiiil requis ('B', 'R', 'N', 'A').
     * @param {String} niveauFourmizzzRequis - Le nom du droit Fourmizzz suffisant pour contourner la vérification Outiiil.
     * @returns {Promise<Boolean>} True si le joueur a le droit suffisant, false sinon.
     */
    async verifierDroit(abrevFonctionnalite, niveauOutiiilRequis, niveauFourmizzzRequis) {
        // 1. Si le joueur a les droits Fourmizzz, pas besoin d'aller plus loin.
        const droitsFourmizzz = await monProfilJoueur.lire('Droits Fourmizzz');
        if (droitsFourmizzz[niveauFourmizzzRequis]) {
            return true;
        }

        // 2. Identifier le joueur actuel
        const pseudoJoueur = await monProfilJoueur.lire('Pseudo');
        if (!pseudoJoueur) {
            console.error(`[GestionnaireDroits] Pseudo du joueur non trouvé.`);
            return false;
        }

        // 3. Trouver l'ObjetForum de droits du joueur
        const objetDroit = this.#mapDroits.get(pseudoJoueur);
        if (!objetDroit) {
            return false; // Pas de droits définis pour ce joueur
        }

        // 4. Trouver le droit spécifique à la fonctionnalité
        const droitActuel = await objetDroit.lire(abrevFonctionnalite);
        if (droitActuel === null) {
            return false; // Pas de paramètre de droit pour cette fonctionnalité
        }

        // 5. Comparaison des niveaux de droits selon l'ordre défini
        const indexDroitActuel = GestionnaireDroits.#NIVEAUX_ORDONNES.indexOf(droitActuel);
        const indexDroitRequis = GestionnaireDroits.#NIVEAUX_ORDONNES.indexOf(niveauOutiiilRequis);

        if (indexDroitActuel === -1 || indexDroitRequis === -1) {
            console.error(`[GestionnaireDroits] Niveau de droit invalide. Actuel: ${droitActuel}, Requis: ${niveauOutiiilRequis}.`);
            return false;
        }

        return indexDroitActuel >= indexDroitRequis;
    }

    /**
     * Obtient un objet JavaScript simple représentant l'ensemble des droits pour un joueur spécifique.
     * @async
     * @param {Joueur|String} joueur - L'instance Joueur ou le pseudo du joueur.
     * @returns {Promise<Object|null>} Un objet des droits (ex: { pseudo: 'Joueur1', sdc: 'N' }) ou null si le joueur n'est pas trouvé.
     */
    async lire(joueur) {
        const objetDroit = await this.#getObjetForumDroit(joueur);
        if (!objetDroit) {
            return null;
        }

        return await objetDroit.lire();
    }

    /**
     * Met à jour les droits pour un seul joueur spécifique à partir d'un objet JavaScript.
     * @async
     * @param {Joueur|String} joueur - L'instance Joueur ou le pseudo du joueur.
     * @param {Object} nouvellesValeurs - Un objet où les clés sont les abréviations des fonctionnalités (ex: { sdc: 'A' }).
     * @returns {Promise<Boolean>} True si le joueur a été trouvé et les droits mis à jour, false sinon.
     */
    async ecrire(joueur, nouvellesValeurs) {
        const objetDroit = await this.#getObjetForumDroit(joueur);
        if (!objetDroit) {
            return false;
        }

        await objetDroit.ecrire(nouvellesValeurs);
        return true;
    }

    /**
     * Obtient l'en-tête HTML correspondant aux colonnes de droits.
     * @async
     * @returns {Promise<String|null>} La chaîne HTML de l'en-tête, ou null si indisponible.
     */
    async afficherEntete() {
        return await ObjetForumDroits.afficherEntete();
    }

    /**
     * Obtient le corps HTML pour un joueur spécifique.
     * @async
     * @param {Joueur|String} joueur - L'instance Joueur ou le pseudo du joueur.
     * @returns {Promise<String|null>} La chaîne HTML du corps, ou null si le joueur n'est pas trouvé.
     */
    async afficherCorps(joueur) {
        const objetDroit = await this.#getObjetForumDroit(joueur);
        if (!objetDroit) {
            return null;
        }
        return await objetDroit.afficherCorps();
    }

    /**
     * Récupère l'objet de droits d'un joueur à partir de son instance ou de son pseudo.
     * @async
     * @param {Joueur|String} joueur - L'instance Joueur ou le pseudo du joueur.
     * @returns {Promise<ObjetForum|null>} L'objet de droits du joueur ou null s'il n'est pas trouvé.
     * @private
     */
    async #getObjetForumDroit(joueur) {
        const pseudoCible = typeof joueur === 'string' ? joueur : await joueur.lire('Pseudo');
        if (!pseudoCible) {
            return null;
        }
        return this.#mapDroits.get(pseudoCible) || null;
    }

    // --- Synchronisation forum ---

    /**
     * Synchronise complètement la liste des droits en mémoire avec la liste officielle des membres.
     * @async
     * @param {FonctionnaliteAlliance} fonctionnaliteAppelante - L'instance de la fonctionnalité qui demande le rafraîchissement.
     * @returns {Promise<Boolean>} True si la synchronisation a réussi, false sinon.
     */
    async rafraichir(fonctionnaliteAppelante) {
        // 1. Chargement parallèle des droits stockés et des membres de l'alliance
        const [droitsActuels, membresOfficiels] = await Promise.all([
            fonctionnaliteAppelante.chargerObjetsForum(this.constructor.classeObjetsForumContenus, false),
            fonctionnaliteAppelante.chargerObjetsForum(Joueur, false)
        ]);

        if (!droitsActuels || !membresOfficiels) {
            console.error("[GestionnaireDroits.rafraichir] Échec du chargement des droits ou de la liste des membres.");
            return false;
        }

        // 2. Indexation et synchronisation
        const nomParametrePseudo = 'Pseudo';
        this.#mapDroits.clear();
        for (const droit of droitsActuels) {
            const pseudo = await droit.lire(nomParametrePseudo);
            if (pseudo) this.#mapDroits.set(pseudo, droit);
        }

        const droitsSynchronises = [];
        const promessesEnregistrement = [];
        const membresTraites = new Set();

        // Détecter les droits obsolètes et les mettre en file pour ré-enregistrement
        for (const droit of droitsActuels) {
            const versionChargée = droit.determinerVersionChargee();
            const derniereVersionIndex = droit.constructor.PARAMETRES_OBJET.length - 1;

            if (versionChargée < derniereVersionIndex) {
                console.log(`[GestionnaireDroits.rafraichir] Droit obsolète détecté pour le sujet ID ${droit.idSujet} (Version: ${versionChargée}, Attendu: ${derniereVersionIndex}). Ré-enregistrement planifié.`);
                promessesEnregistrement.push(droit.enregistrerSurForum());
            }
        }

        // Rattacher chaque membre unique à son objet de droits, en créant ceux qui manquent
        for (const membre of membresOfficiels) {
            const pseudoMembre = await membre.lire('Pseudo');
            if (membresTraites.has(pseudoMembre)) {
                continue;
            }
            membresTraites.add(pseudoMembre);

            let objetDroit = this.#mapDroits.get(pseudoMembre);

            if (objetDroit) {
                droitsSynchronises.push(objetDroit);
            } else {
                // Nouveau membre : créer et sauvegarder ses droits par défaut
                console.log(`[GestionnaireDroits.rafraichir] Nouveau membre, création des droits par défaut pour: ${pseudoMembre}`);
                const donneesInitiales = {};
                donneesInitiales[nomParametrePseudo] = pseudoMembre;
                const nouvelObjetForumDroit = new this.constructor.classeObjetsForumContenus(fonctionnaliteAppelante, { donneesInitiales: donneesInitiales, objetParent: this });
                promessesEnregistrement.push(nouvelObjetForumDroit.enregistrerSurForum());
                droitsSynchronises.push(nouvelObjetForumDroit);
            }
        }

        // 3. Enregistrement parallèle des nouveaux membres et des droits corrigés
        if (promessesEnregistrement.length > 0) {
            console.log(`[GestionnaireDroits.rafraichir] Enregistrement de ${promessesEnregistrement.length} droits (nouveaux et/ou corrigés)...`);
            await Promise.all(promessesEnregistrement);
        }

        // 4. Mise à jour finale du cache global et de l'index mémoire
        this.objetsForumContenus = droitsSynchronises;
        this.#mapDroits.clear();
        objetForumsCache.set(`${this.constructor.classeObjetsForumContenus.name}_false`, droitsSynchronises);
        for (const droit of this.objetsForumContenus) {
            const pseudo = await droit.lire(nomParametrePseudo);
            if (pseudo) this.#mapDroits.set(pseudo, droit);
        }
        return true;
    }
});
