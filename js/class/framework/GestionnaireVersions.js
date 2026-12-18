/**
 * GestionnaireVersions.js
 * Gère le registre des versions d'objets et de paramètres stocké dans la section
 * cachée `Versions Outiiil` afin d'assurer la rétro-compatibilité entre versions d'Outiiil.
 */

/**
 * Gestionnaire global de compatibilité des versions d'objets forum et de paramètres.
 * Lit, met en cache et met à jour les sujets de référence dans la section `Versions Outiiil`.
 *
 * @class GestionnaireVersions
 */
Utils.register(class GestionnaireVersions {
    // --- Propriétés d'instance ---

    /**
     * Cache des versions d'objets lues sur le forum.
     * Format : `{ idSujet, type, nomClasse, versionLogique, classesParametres, formatsLieux, idMessageVersionLogique, idMessageClassesParametres, idMessageFormatsLieux }`.
     * @type {Array<Object>}
     * @private
     */
    #versionsObjetsForum = [];

    /**
     * Cache des versions de paramètres lues sur le forum.
     * Format : `{ idSujet, type, nomClasse, versionLogique, formatHistory, idMessageVersionLogique, idMessageFormatHistory }`.
     * @type {Array<Object>}
     * @private
     */
    #versionsParamsForum = [];

    /**
     * Indique si le verrou est actuellement acquis.
     * @type {Boolean}
     * @private
     */
    #lockAcquired = false;

    /**
     * File d'attente pour les fonctions en attente d'acquérir le verrou.
     * @type {Array<Function>}
     * @private
     */
    #lockQueue = [];

    // --- Verrouillage asynchrone ---

    /**
     * Acquiert un verrou unique sur l'instance du gestionnaire.
     * Bloque toutes les autres tentatives d'acquisition jusqu'à ce qu'il soit libéré.
     * @async
     * @returns {Promise<void>}
     * @private
     */
    async #acquireLock() {
        return new Promise(resolve => {
            const tryAcquire = () => {
                if (this.#lockAcquired) {
                    this.#lockQueue.push(tryAcquire);
                } else {
                    this.#lockAcquired = true;
                    resolve();
                }
            };
            tryAcquire();
        });
    }

    /**
     * Libère le verrou unique.
     * Notifie la prochaine fonction en attente dans la file.
     * @private
     */
    #releaseLock() {
        this.#lockAcquired = false;
        if (this.#lockQueue.length > 0) {
            const nextInQueue = this.#lockQueue.shift();
            nextInQueue();
        }
    }

    // --- Initialisation ---

    /**
     * Enregistre la section cachée `Versions Outiiil` dans l'ensemble global `sectionsRequises`.
     */
    constructor() {
        sectionsRequises.add({
            nom: 'Versions Outiiil',
            visibilite: 'caché',
            estDerniere: true
        });
    }

    // --- Vérification et rafraîchissement du registre ---

    /**
     * Vérifie la présence et l'accessibilité de la section `Versions Outiiil` sur le forum.
     * @async
     * @returns {Promise<Boolean>} Vrai si la section `Versions Outiiil` est présente et accessible, sinon faux.
     * @throws {Error} Relance l'erreur en cas d'échec lors de la lecture de la section sur le forum.
     */
    async verifierPresenceSectionVersions() {
        await this.#acquireLock();
        try {
            const nomSection = 'Versions Outiiil';
            const idSection = monProfilUtilisateur.parametre[nomSection]?.valeur;

            if (idSection) {
                // Réutiliser le résultat en cache si la section a déjà été vérifiée durant la session
                if (sectionsEnCache && sectionsEnCache.has(idSection)) {
                    return sectionsEnCache.get(idSection);
                }

                let estValide = false;
                try {
                    const { titreSection } = await AccesForum.recupererSujetsSection(idSection);
                    if (titreSection === nomSection) {
                        estValide = true;
                    } else {
                        console.warn(`[GestionnaireVersions.verifierPresenceSectionVersions] Le titre de la section '${nomSection}' ne correspond pas au titre attendu ou les données sont invalides. Titre reçu: "${titreSection}".`);
                        estValide = false;
                    }
                } catch (error) {
                    console.error(`[GestionnaireVersions.verifierPresenceSectionVersions] Erreur lors de la vérification de la section '${nomSection}' (ID: ${idSection}).`, error);
                    estValide = false;
                    throw error;
                }

                sectionsEnCache.set(idSection, estValide);
                return estValide;
            }
            console.warn(`[GestionnaireVersions.verifierPresenceSectionVersions] La section '${nomSection}' n'est pas configurée.`);
            return false;
        } finally {
            this.#releaseLock();
        }
    }

    /**
     * Vide et reconstruit l'état du gestionnaire en lisant les sujets de la section `Versions Outiiil`.
     * @async
     * @returns {Promise<Boolean>} True si le rafraîchissement a réussi, false sinon.
     */
    async rafraichir() {
        await this.#acquireLock();
        try {
            // 1. Réinitialisation des caches mémoire
            this.#versionsObjetsForum = [];
            this.#versionsParamsForum = [];

            try {
                // 2. Chargement des sujets de la section `Versions Outiiil`
                const idSection = monProfilUtilisateur.parametre['Versions Outiiil'].valeur;
                const { sujets } = await AccesForum.recupererSujetsSection(idSection);

                // 3. Parsing des sujets et de leurs messages de données
                for (const sujet of sujets) {
                    try {
                        // Extraction du type (`objet` ou `parametre`) et du nom de classe depuis le titre
                        const titreMatch = sujet.titre.match(/^(objet|parametre): (.+)$/);
                        if (!titreMatch) {
                            console.warn(`Titre de sujet de version invalide: ${sujet.titre}`);
                            continue;
                        }
                        const type = titreMatch[1];
                        const nomClasse = titreMatch[2];

                        // Lecture des messages avec leurs identifiants pour permettre les mises à jour ciblées
                        const { messages: messagesDuSujet } = await AccesForum.consulterSujetAvecMessagesEtIds(sujet.id);

                        // Les messages de données peuvent apparaître dans n'importe quel ordre après le message initial
                        let versionLogique, classesParametres, formatsLieux, formatHistory;
                        let idMessageVersionLogique, idMessageClassesParametres, idMessageFormatsLieux, idMessageFormatHistory;

                        for (const message of messagesDuSujet) {
                            if (!versionLogique) {
                                const parsed = this.#parseVersionLogique(message.contenu);
                                if (parsed) { versionLogique = parsed; idMessageVersionLogique = message.id; }
                            }
                            if (!classesParametres) {
                                const parsed = this.#parseClassesParametres(message.contenu);
                                if (parsed) { classesParametres = parsed; idMessageClassesParametres = message.id; }
                            }
                            if (!formatsLieux) {
                                const parsed = this.#parseLieux(message.contenu);
                                if (parsed) { formatsLieux = parsed; idMessageFormatsLieux = message.id; }
                            }
                            if (!formatHistory) {
                                const parsed = this.#parseFormatHistory(message.contenu);
                                if (parsed) { formatHistory = parsed; idMessageFormatHistory = message.id; }
                            }
                        }

                        // Enregistrement dans le cache correspondant après vérification des champs obligatoires
                        if (type === 'objet') {
                            if (!versionLogique || !classesParametres || !formatsLieux) {
                                console.warn(`[GestionnaireVersions.rafraichir] Sujet objet ${sujet.titre} (ID: ${sujet.id}) n'a pas toutes les données requises. Données récupérées : ${versionLogique}, ${classesParametres}, ${formatsLieux}`);
                                continue;
                            }
                            this.#versionsObjetsForum.push({
                                idSujet: sujet.id,
                                type,
                                nomClasse,
                                versionLogique,
                                classesParametres,
                                formatsLieux,
                                idMessageVersionLogique,
                                idMessageClassesParametres,
                                idMessageFormatsLieux
                            });
                        } else if (type === 'parametre') {
                            if (!versionLogique || !formatHistory) {
                                console.warn(`[GestionnaireVersions.rafraichir] Sujet parametre ${sujet.titre} (ID: ${sujet.id}) n'a pas toutes les données requises.`);
                                continue;
                            }
                            this.#versionsParamsForum.push({
                                idSujet: sujet.id,
                                type,
                                nomClasse,
                                versionLogique,
                                formatHistory,
                                idMessageVersionLogique,
                                idMessageFormatHistory
                            });
                        }
                    } catch (e) {
                        console.error(`[GestionnaireVersions.rafraichir] Erreur lors du parsing du sujet de version ${sujet.titre} (ID: ${sujet.id}):`, e);
                        throw e;
                    }
                }
                return true;
            } catch (error) {
                console.error("[GestionnaireVersions.rafraichir] Erreur lors du rafraîchissement du GestionnaireVersions:", error);
                return false;
            }
        } finally {
            this.#releaseLock();
        }
    }

    // --- Parsing des messages de version ---

    /**
     * Parse le contenu d'un message pour extraire la version logique.
     * @param {String} contenu - Le contenu brut du message.
     * @returns {String|null} La version logique ou null si le format est invalide.
     * @private
     */
    #parseVersionLogique(contenu) {
        // Le message contient directement la chaîne de version (ex: "1.0"), sans préfixe ; on tolère les espaces autour.
        const trimmedContent = contenu.trim();
        const versionMatch = trimmedContent.match(/^\d+(\.\d+)*$/);
        return versionMatch ? trimmedContent : null;
    }

    /**
     * Parse le contenu d'un message pour extraire l'historique des classes de paramètres (tableaux d'IDs de sujets).
     * @param {String} contenu - Le contenu brut du message.
     * @returns {Array<Array<Number>>|null} Les classes de paramètres ou null si le format est invalide.
     * @private
     */
    #parseClassesParametres(contenu) {
        try {
            const parsed = JSON.parse(contenu);
            if (Array.isArray(parsed) && parsed.every(arr => Array.isArray(arr) && arr.every(item => typeof item === 'number'))) {
                return parsed;
            }
        } catch (e) {
            // Contenu non JSON ou ne correspondant pas à un tableau de tableaux de nombres
        }
        return null;
    }

    /**
     * Parse le contenu d'un message pour extraire l'historique des formats d'un paramètre.
     * @param {String} contenu - Le contenu brut du message.
     * @returns {Array<Object>|null} L'historique des formats ou null si le format est invalide.
     * @private
     */
    #parseFormatHistory(contenu) {
        try {
            const parsed = JSON.parse(contenu);
            if (Array.isArray(parsed) && parsed.every(item =>
                typeof item === 'object' && item !== null &&
                'nom' in item &&
                'format' in item
            )) {
                return parsed;
            }
        } catch (e) {
            // Contenu non JSON ou ne correspondant pas au format attendu ({ nom, format })
        }
        return null;
    }

    /**
     * Parse le contenu d'un message pour extraire l'historique des formats de lieux d'un objet.
     * @param {String} contenu - Le contenu brut du message.
     * @returns {Array<Object>|null} Les formats de lieux ou null si le format est invalide.
     * @private
     */
    #parseLieux(contenu) {
        try {
            const parsed = JSON.parse(contenu);
            if (Array.isArray(parsed) && parsed.every(obj => typeof obj === 'object' && obj !== null && 'section' in obj && 'lieu' in obj)) {
                return parsed;
            }
        } catch (e) {
            // Contenu non JSON ou ne correspondant pas au format attendu ({ section, lieu })
        }
        return null;
    }

    // --- Validation de compatibilité ---

    /**
     * Valide la compatibilité d'un `ObjetForum` en comparant sa version locale à celle sur le forum.
     * Crée ou met à jour la fiche de version sur le forum si nécessaire.
     * @async
     * @param {ObjetForum} objet - L'instance de l'objet à vérifier.
     * @returns {Promise<Boolean>} True si l'objet est compatible ou si la synchronisation a réussi, false si l'extension est obsolète ou si la création échoue.
     * @throws {Error} Si un paramètre forum de `ObjetForumDroits` est introuvable localement ou si la comparaison de versions est incohérente.
     */
    async verifierCompatibiliteObjetForum(objet) {
        await this.#acquireLock();
        try {
            // Phase 1 : Construction des empreintes de versions

            // 1. Construire l'empreinte locale et la correspondance ancre de paramètre -> ID de sujet forum
            const nomClasseLocale = objet.constructor.name;
            const versionLogiqueLocale = objet.constructor.VERSION_LOGIQUE;

            const mapClasseParametreVersIdSujet = new Map();
            this.#versionsParamsForum.forEach(vpf => {
                // L'ancre pour un paramètre est basée sur le premier élément de son FORMAT_HISTORY.
                if (vpf.formatHistory && vpf.formatHistory.length > 0) {
                    const paramAnchor = JSON.stringify(vpf.formatHistory[0]);
                    mapClasseParametreVersIdSujet.set(paramAnchor, vpf.idSujet);
                }
            });

            // Pour ObjetForumDroits, reconstruire PARAMETRES_OBJET depuis les IDs forum afin d'aligner les droits dynamiques
            let convertirIdsEnClasses;

            if (objet instanceof ObjetForumDroits) {
                const mapIdSujetVersClasse = new Map();
                objet.constructor.PARAMETRES_OBJET.forEach(versionParams =>
                    versionParams.forEach(classeParam => {
                        if (classeParam.FORMAT_HISTORY && classeParam.FORMAT_HISTORY.length > 0) {
                            const localParamAnchor = JSON.stringify(classeParam.FORMAT_HISTORY[0]);
                            const idSujet = mapClasseParametreVersIdSujet.get(localParamAnchor);
                            if (idSujet && !mapIdSujetVersClasse.has(idSujet)) {
                                mapIdSujetVersClasse.set(idSujet, classeParam);
                            }
                        }
                    })
                );

                convertirIdsEnClasses = (historiqueIds) => {
                    return historiqueIds.map(version =>
                        version.map(id => {
                            const classe = mapIdSujetVersClasse.get(id);
                            if (!classe) {
                                const errorMsg = `[GestionnaireVersions] Erreur critique : Impossible de trouver la classe locale correspondant à l'ID de paramètre forum '${id}'. Votre extension est probablement obsolète ou le registre des classes est incomplet.`;
                                console.error(errorMsg);
                                throw new Error(errorMsg);
                            }
                            return classe;
                        })
                    );
                };
            }

            const classesParametresLocales = objet.constructor.PARAMETRES_OBJET.map(versionParams =>
                versionParams.map(classeParam => {
                    // Construire l'ancre locale pour le paramètre actuel en utilisant son FORMAT_HISTORY.
                    if (classeParam.FORMAT_HISTORY && classeParam.FORMAT_HISTORY.length > 0) {
                        const localParamAnchor = JSON.stringify(classeParam.FORMAT_HISTORY[0]);
                        const idSujet = mapClasseParametreVersIdSujet.get(localParamAnchor);
                        if (!idSujet) {
                            console.error(`Impossible de trouver un idSujet pour le paramètre ${classeParam.name} avec l'ancre:`, localParamAnchor);
                            return null;
                        }
                        return idSujet;
                    }
                    console.error(`Le paramètre ${classeParam.name} n'a pas de FORMAT_HISTORY valide.`);
                    return null;
                })
            );
            const formatsLieuxLocaux = objet.constructor.LOCATION_HISTORY;

            // 2. Retrouver l'empreinte correspondante sur le forum
            const ancreFormatsLieux = JSON.stringify(formatsLieuxLocaux[0]);
            const ancreClassesParametres = JSON.stringify(classesParametresLocales[0]);

            const versionForum = this.#versionsObjetsForum.find(vf => {
                const lieuxMatch = JSON.stringify(vf.formatsLieux[0]) === ancreFormatsLieux;
                if (!lieuxMatch) return false;

                if (objet instanceof ObjetForumDroits) {
                    const localParamsVersionZero = classesParametresLocales[0] || [];
                    const forumParamsVersionZero = vf.classesParametres[0] || [];
                    // Pour les droits, on considère que c'est le bon sujet si au moins un paramètre correspond
                    return localParamsVersionZero.some(localParamId => forumParamsVersionZero.includes(localParamId));
                } else {
                    return JSON.stringify(vf.classesParametres[0]) === ancreClassesParametres;
                }
            });

            // Phase 2 : Synchronisation et comparaison

            // Scénario 4 : nouvel objet absent du registre forum
            if (!versionForum) {
                console.log(`[GestionnaireVersions.verifierCompatibiliteObjetForum] Nouvel objet ${nomClasseLocale} détecté. Création de la version sur le forum.`);
                const idSection = monProfilUtilisateur.parametre['Versions Outiiil'].valeur;
                const titreSujet = `objet: ${nomClasseLocale}`;
                const newId = await AccesForum.creerSujetEtRetournerId(idSection, titreSujet);
                if (newId) {
                    // Le message 0 est créé automatiquement avec le sujet ; les données sont stockées dans les messages suivants.
                    const idMessageVersionLogique = await AccesForum.envoyerMessageEtRetournerId(newId, versionLogiqueLocale);
                    await Utils.sleep(10);
                    const idMessageClassesParametres = await AccesForum.envoyerMessageEtRetournerId(newId, JSON.stringify(classesParametresLocales));
                    await Utils.sleep(10);
                    const idMessageFormatsLieux = await AccesForum.envoyerMessageEtRetournerId(newId, JSON.stringify(formatsLieuxLocaux));
                    this.#versionsObjetsForum.push({
                        idSujet: newId,
                        type: 'objet',
                        nomClasse: nomClasseLocale,
                        versionLogique: versionLogiqueLocale,
                        classesParametres: classesParametresLocales,
                        formatsLieux: formatsLieuxLocaux,
                        idMessageVersionLogique,
                        idMessageClassesParametres,
                        idMessageFormatsLieux
                    });
                    return true;
                } else {
                    console.error(`[GestionnaireVersions.verifierCompatibiliteObjetForum] Échec de la création du sujet pour l'objet ${nomClasseLocale}.`);
                    return false;
                }
            }

            // Scénarios 1, 2, 3 : comparaison des versions logiques, lieux et listes de paramètres
            const versionLogiqueForum = versionForum.versionLogique;
            const compVersion = Utils.compareVersions(versionLogiqueLocale, versionLogiqueForum);
            const compFormats = formatsLieuxLocaux.length - versionForum.formatsLieux.length;

            // Recherche de la dernière version locale dans l'historique forum pour détecter l'avance ou le retard
            const derniereVersionParamsLocaleStr = JSON.stringify(classesParametresLocales[classesParametresLocales.length - 1]);
            const classesParametresForum = versionForum.classesParametres;
            const indexDansForum = classesParametresForum.findIndex(v => JSON.stringify(v) === derniereVersionParamsLocaleStr);

            const estExtensionEnRetard = indexDansForum !== -1 && indexDansForum < classesParametresForum.length - 1;
            const estForumEnRetard = indexDansForum === -1;
            const estAJour = indexDansForum !== -1 && indexDansForum === classesParametresForum.length - 1;

            // Scénario 1 : extension obsolète
            if ((compVersion < 0 || compFormats < 0 || estExtensionEnRetard) && compVersion <= 0 && compFormats <= 0 && !estForumEnRetard) {
                console.warn(`[GestionnaireVersions.verifierCompatibiliteObjetForum] Extension obsolète. L'objet ${objet.constructor.name} nécessite une mise à jour.`);
                if (objet instanceof ObjetForumDroits) {
                    const historiqueTronque = versionForum.classesParametres.slice(0, indexDansForum + 1);
                    objet.constructor.PARAMETRES_OBJET = convertirIdsEnClasses(historiqueTronque);
                    console.log('Historique de classe de paramètres réécrit:', objet.constructor.PARAMETRES_OBJET);
                }
                $j.toast({
                    heading: 'Mise à jour requise',
                    text: "Votre version d'Outiiil est obsolète pour cet objet du forum. Veuillez actualiser la page (F5) pour appliquer la dernière mise à jour.",
                    icon: 'warning',
                    loader: true,
                    loaderBg: '#9EC600',
                    position: 'top-right',
                    hideAfter: 8000
                });
                return false; // Arrêter l'exécution actuelle car la version est incompatible
            }
            // Scénario 2 : forum obsolète
            else if ((compVersion > 0 || compFormats > 0 || estForumEnRetard) && compVersion >= 0 && compFormats >= 0 && !estExtensionEnRetard) {
                let nouvelHistoriqueComplet = classesParametresLocales;
                if (objet instanceof ObjetForumDroits) {
                    const derniereVersionLocale = classesParametresLocales[classesParametresLocales.length - 1];
                    nouvelHistoriqueComplet = [...versionForum.classesParametres, derniereVersionLocale];
                    objet.constructor.PARAMETRES_OBJET = convertirIdsEnClasses(nouvelHistoriqueComplet);
                    console.log('Historique de classe de paramètres réécrit:', objet.constructor.PARAMETRES_OBJET);
                }
                console.log(`[GestionnaireVersions.verifierCompatibiliteObjetForum] Forum obsolète pour ${nomClasseLocale}. Mise à jour de la version sur le forum.`);
                await AccesForum.modifierSujet(versionForum.idSujet, `objet: ${nomClasseLocale}`);
                await AccesForum.modifierMessage(versionForum.idMessageVersionLogique, versionLogiqueLocale);
                await AccesForum.modifierMessage(versionForum.idMessageClassesParametres, JSON.stringify(nouvelHistoriqueComplet));
                await AccesForum.modifierMessage(versionForum.idMessageFormatsLieux, JSON.stringify(formatsLieuxLocaux));

                // Mettre à jour le cache local
                versionForum.versionLogique = versionLogiqueLocale;
                versionForum.classesParametres = nouvelHistoriqueComplet;
                versionForum.formatsLieux = formatsLieuxLocaux;
                return true;
            }
            // Scénario 3 : concordance parfaite
            else if (compVersion === 0 && compFormats === 0 && estAJour) {
                if (objet instanceof ObjetForumDroits) {
                    objet.constructor.PARAMETRES_OBJET = convertirIdsEnClasses(versionForum.classesParametres);
                    console.log('Historique de classe de paramètres réécrit:', objet.constructor.PARAMETRES_OBJET);
                }
                return true;
            }
            // Cas anormal : divergence croisée entre version logique, lieux et paramètres
            else {
                console.error(`[GestionnaireVersions.verifierCompatibiliteObjetForum] Cas anormal: Cas de comparaison de version inattendu pour l'objet ${objet.constructor.name}.`);
                throw new Error(`Cas de comparaison de version inattendu pour l'objet ${objet.constructor.name}.`);
            }
        } finally {
            this.#releaseLock();
        }
    }

    /**
     * Valide la compatibilité d'un `ParametreObjetForum` en comparant son format à celui sur le forum.
     * Crée ou met à jour la fiche de version sur le forum si nécessaire.
     * @async
     * @param {ParametreObjetForum} parametre - L'instance du paramètre à vérifier.
     * @returns {Promise<Boolean>} True si le paramètre est compatible ou si la synchronisation a réussi, false si l'extension est obsolète ou si la création échoue.
     * @throws {Error} Si la comparaison de versions est incohérente.
     */
    async verifierCompatibiliteParametre(parametre) {
        await this.#acquireLock();
        try {
            // Phase 1 : Identification via l'ancre du premier élément de FORMAT_HISTORY
            const nomClasseLocale = parametre.constructor.name;
            const versionLogiqueLocale = parametre.constructor.VERSION_LOGIQUE;
            const formatHistoryLocal = parametre.constructor.FORMAT_HISTORY;
            const ancreFormatHistory = JSON.stringify(formatHistoryLocal[0]);

            const versionForum = this.#versionsParamsForum.find(vf => {
                const vfFormatHistoryAnchor = JSON.stringify(vf.formatHistory[0]);
                return vfFormatHistoryAnchor === ancreFormatHistory;
            });

            // Phase 2 : Synchronisation

            // Scénario 4 : nouveau paramètre absent du registre forum
            if (!versionForum) {
                console.log(`[GestionnaireVersions.verifierCompatibiliteParametre] Nouveau paramètre. Création du sujet sur le forum.`);
                const idSection = monProfilUtilisateur.parametre['Versions Outiiil'].valeur;
                const titreSujet = `parametre: ${nomClasseLocale}`;
                const newId = await AccesForum.creerSujetEtRetournerId(idSection, titreSujet);
                if (newId) {
                    const idMessageVersionLogique = await AccesForum.envoyerMessageEtRetournerId(newId, versionLogiqueLocale);
                    await Utils.sleep(10);
                    const idMessageFormatHistory = await AccesForum.envoyerMessageEtRetournerId(newId, JSON.stringify(formatHistoryLocal));
                    this.#versionsParamsForum.push({
                        idSujet: newId,
                        type: 'parametre',
                        nomClasse: nomClasseLocale,
                        versionLogique: versionLogiqueLocale,
                        formatHistory: formatHistoryLocal,
                        idMessageVersionLogique,
                        idMessageFormatHistory
                    });
                    return true;
                } else {
                    console.error(`[GestionnaireVersions.verifierCompatibiliteParametre] Échec de la création du sujet pour le paramètre ${nomClasseLocale}.`);
                    return false;
                }
            }

            const versionLogiqueForum = versionForum.versionLogique;
            const compVersion = Utils.compareVersions(versionLogiqueLocale, versionLogiqueForum);
            const compFormatHistory = formatHistoryLocal.length - versionForum.formatHistory.length;

            // Scénario 1 : extension obsolète
            if (compVersion < 0 || compFormatHistory < 0) {
                console.warn(`[GestionnaireVersions.verifierCompatibiliteParametre] Extension obsolète. Le paramètre ${parametre.constructor.name} nécessite une mise à jour.`);
                $j.toast({
                    heading: 'Mise à jour requise',
                    text: "Votre version d'Outiiil est obsolète pour ce paramètre du forum. Veuillez actualiser la page (F5) pour appliquer la dernière mise à jour.",
                    icon: 'warning',
                    loader: true,
                    loaderBg: '#9EC600',
                    position: 'top-right',
                    hideAfter: 8000
                });
                return false;
            }
            // Scénario 2 : forum obsolète
            else if (compVersion > 0 || compFormatHistory > 0) {
                console.log(`[GestionnaireVersions.verifierCompatibiliteParametre] Forum obsolète. Mise à jour du sujet et des messages pour le paramètre ${nomClasseLocale}.`);
                await AccesForum.modifierSujet(versionForum.idSujet, `parametre: ${nomClasseLocale}`);
                await AccesForum.modifierMessage(versionForum.idMessageVersionLogique, versionLogiqueLocale);
                await AccesForum.modifierMessage(versionForum.idMessageFormatHistory, JSON.stringify(formatHistoryLocal));
                versionForum.versionLogique = versionLogiqueLocale; // Mise à jour du cache
                versionForum.formatHistory = formatHistoryLocal; // Mise à jour du cache
                return true;
            }
            // Scénario 3 : concordance parfaite
            else if (compVersion === 0 && compFormatHistory === 0) {
                return true;
            }
            // Cas anormal : divergence croisée entre version logique et historique de format
            else {
                console.error(`[GestionnaireVersions.verifierCompatibiliteParametre] Cas anormal: Cas de comparaison de version inattendu pour le paramètre ${parametre.constructor.name}.`);
                throw new Error(`Cas de comparaison de version inattendu pour le paramètre ${parametre.constructor.name}.`);
            }
        } finally {
            this.#releaseLock();
        }
    }
});
