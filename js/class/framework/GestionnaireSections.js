/**
 * GestionnaireSections.js
 * Découvre, vérifie et synchronise les identifiants et visibilités des sections du forum
 * utilisées par Outiiil entre le DOM Fourmizzz, le profil local et le sujet dédié sur le forum.
 */

/**
 * Gestionnaire global des sections du forum requises par l'extension.
 *
 * @class GestionnaireSections
 */
Utils.register(class GestionnaireSections {

    // --- Propriétés d'instance ---

    /**
     * Dictionnaire contenant le nom et l'id de chaque section.
     * @type {Object<String, String>}
     */
    idsSections = {};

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
     * Enregistre la section `Sections Outiiil` dans l'ensemble global `sectionsRequises`.
     */
    constructor() {
        sectionsRequises.add({
            nom: 'Sections Outiiil',
            visibilite: 'restreint',
            estDerniere: true
        });
    }

    // --- Droits et visibilité ---

    /**
     * Retourne le niveau de visibilité le plus restrictif parmi deux valeurs.
     * @static
     * @param {String} v1 - Premier niveau de visibilité ('caché', 'restreint' ou 'visible').
     * @param {String} v2 - Second niveau de visibilité ('caché', 'restreint' ou 'visible').
     * @returns {String} La visibilité la plus restrictive.
     */
    static getPlusRestrictif(v1, v2) {
        const priority = { 'caché': 3, 'restreint': 2, 'visible': 1 };
        const p1 = priority[v1] || 3;
        const p2 = priority[v2] || 3;
        return p1 >= p2 ? v1 : v2;
    }

    /**
     * Vérifie si le joueur a le droit de voir la catégorie.
     * @async
     * @param {String} visibilite - La visibilité de la catégorie ('caché', 'restreint', 'visible').
     * @returns {Promise<Boolean>} True si le joueur a le droit, false sinon.
     * @private
     */
    async #hasRightsFor(visibilite) {
        const droitsFourmizzz = await monProfilJoueur.lire('Droits Fourmizzz');
        if (!droitsFourmizzz) return false;
        if (visibilite === 'caché') return droitsFourmizzz['Voir les forums cachés'];
        if (visibilite === 'restreint') return droitsFourmizzz['Voir les forums restreints'];
        return true;
    }

    // --- Chargement et synchronisation des sections ---

    /**
     * Charge les sections du forum Fourmizzz, corrige leur visibilité si le joueur est administrateur,
     * synchronise les identifiants avec le sujet `Sections Outiiil` et met à jour le profil utilisateur local.
     * @async
     * @returns {Promise<Boolean>} True si le chargement s'est déroulé sans erreur bloquante, false sinon.
     */
    async chargerSections() {
        await this.#acquireLock();
        try {
            // 1. Récupérer le HTML du menu du forum via XAJAX
            let html;
            try {
                const data = await $j.ajax({
                    type: "post",
                    url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
                    dataType: "text",
                    data: {
                        "xajax": "callGetForum",
                        "xajaxargs[]": "",
                        "xajaxr": moment().valueOf()
                    }
                });

                // Analyse propre et standard du document XML avec DOMParser.
                // Cela extrait automatiquement le texte du CDATA proprement sans ses balises d'enveloppe.
                const xmlDoc = new DOMParser().parseFromString(data, "text/xml");
                const allianceCmd = xmlDoc.querySelector("cmd[t='alliance']");
                html = allianceCmd.textContent;

            } catch (e) {
                console.error("[GestionnaireSections] Erreur lors de la récupération du menu forum :", e);
                return false;
            }

            const element = $j("<div/>").html(html);
            const allForumSpans = element.find("span[class^='forum']");

            // 2. Récupérer les visibilités réelles via la zone admin (options du forum) si le joueur a les droits
            let optionsHtml = "";
            const droitsFourmizzz = await monProfilJoueur.lire('Droits Fourmizzz');
            if (droitsFourmizzz['Administrer le forum']) {
                try {
                    const data = await $j.ajax({
                        type: "post",
                        url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
                        data: {
                            "xajax": "callZoneAdmin",
                            "xajaxargs[]": "",
                            "xajaxr": moment().valueOf()
                        }
                    });
                    $j(data).find("cmd").each(function () {
                        const txt = $j(this).text();
                        if (txt.includes("Sections du Forum") || txt.includes("id=\"cat_forum\"")) {
                            optionsHtml = txt;
                        }
                    });
                } catch (err) {
                    console.error("[GestionnaireSections] Erreur lors de la récupération de la zone d'administration forum :", err);
                }
            }

            const categoriesOptions = {};
            if (optionsHtml) {
                const $options = $j("<div/>").html(optionsHtml);
                $options.find("form[id^='cat']").each(function () {
                    const $form = $j(this);
                    const idCat = $form.attr("id").replace("cat", "");
                    const nomSection = $form.find("input[name='nom']").val();
                    const actualVisibility = $form.find("select[name='type']").val();

                    if (nomSection && idCat && actualVisibility) {
                        categoriesOptions[idCat] = {
                            nom: nomSection.trim(),
                            visibilite: actualVisibility // "visible", "restreint" ou "cache"
                        };
                    }
                });
            }

            // 3. Résoudre l'ID de chaque section requise et corriger sa visibilité si nécessaire
            const sectionsList = Array.from(sectionsRequises);

            for (const sec of sectionsList) {
                const nomSection = sec.nom;
                const visibiliteTheorique = sec.visibilite;

                let storedId = monProfilUtilisateur.parametre[nomSection].valeur;
                let sectionActuelleValide = false;

                // Vérifier d'abord si l'ID mémorisé localement pointe toujours vers la bonne section
                if (storedId) {
                    const currentSectionElement = allForumSpans.filter(function () {
                        const classMatch = $j(this).attr("class").match(/\d+/);
                        return classMatch && classMatch[0] == storedId;
                    });

                    if (currentSectionElement.length) {
                        const currentName = currentSectionElement.text().trim();
                        if (currentName.includes(nomSection)) {
                            sectionActuelleValide = true;
                            this.idsSections[nomSection] = storedId;

                            if (droitsFourmizzz['Administrer le forum'] && categoriesOptions[storedId]) {
                                let actualVisibility = categoriesOptions[storedId].visibilite;
                                const typeCategorie = Utils.normaliser(visibiliteTheorique);
                                if (Utils.normaliser(actualVisibility) !== typeCategorie) {
                                    try {
                                        await AccesForum.modifierSection(storedId, nomSection, typeCategorie);
                                    } catch (err) {
                                        console.error(`[GestionnaireSections] Erreur visibilite section ${nomSection} :`, err);
                                    }
                                }
                            }
                        }
                    }
                }

                // À défaut, rechercher une section portant exactement le nom attendu dans le menu forum
                if (!sectionActuelleValide) {
                    const exactMatchElement = allForumSpans.filter(function () {
                        return $j(this).text().trim() === nomSection;
                    });

                    if (exactMatchElement.length) {
                        const newPageId = exactMatchElement.attr("class").match(/\d+/)[0];
                        this.idsSections[nomSection] = newPageId;
                        sectionActuelleValide = true;

                        if (droitsFourmizzz['Administrer le forum'] && categoriesOptions[newPageId]) {
                            let actualVisibility = categoriesOptions[newPageId].visibilite;
                            const typeCategorie = Utils.normaliser(visibiliteTheorique);
                            if (Utils.normaliser(actualVisibility) !== typeCategorie) {
                                try {
                                    await AccesForum.modifierSection(newPageId, nomSection, typeCategorie);
                                } catch (err) {
                                    console.error(`[GestionnaireSections] Erreur visibilite section ${nomSection} :`, err);
                                }
                            }
                        }
                    }
                }

                // Distinguer une section réellement inexistante d'une section simplement masquée faute de droits
                if (!sectionActuelleValide) {
                    const hasRights = await this.#hasRightsFor(visibiliteTheorique);
                    console.log(`[GestionnaireSections] hasRights pour ${nomSection}: ${hasRights}`);
                    if (hasRights) {
                        this.idsSections[nomSection] = 'inexistant';
                    } else {
                        this.idsSections[nomSection] = '';
                    }
                }
            }

            // 4. Synchroniser avec la section partagée puis persister les IDs modifiés en local
            await this.#synchroniser();

            let idsUpdated = false;
            for (const nomSection of Object.keys(this.idsSections)) {
                const oldId = monProfilUtilisateur.parametre[nomSection].valeur;
                const currentId = this.idsSections[nomSection];
                let newId = "";
                if (currentId !== 'inexistant' && currentId !== '') {
                    newId = currentId;
                }
                if (oldId !== newId) {
                    monProfilUtilisateur.parametre[nomSection].valeur = newId;
                    monProfilUtilisateur.parametre[nomSection].sauvegarde();
                    idsUpdated = true;
                }
            }

            if (idsUpdated) {
                $j.toast({ ...TOAST_SUCCESS, text: "IDs des sections forum Outiiil mis à jour." });
            }
            return true;
        } finally {
            this.#releaseLock();
        }
    }

    /**
     * Synchronise les IDs des sections avec le forum.
     * @async
     * @returns {Promise<Boolean>} True si la synchronisation a réussi, false sinon.
     * @private
     */
    async #synchroniser() {
        const idSectionGestionnaire = this.idsSections['Sections Outiiil'];
        if (idSectionGestionnaire === '' || idSectionGestionnaire === 'inexistant') {
            return false;
        }

        // Récupérer les correspondances nom -> ID déjà publiées dans la section `Sections Outiiil`
        let sujets;
        try {
            const res = await AccesForum.recupererSujetsSection(idSectionGestionnaire);
            sujets = res.sujets;
        } catch (e) {
            console.error("[GestionnaireSections] Impossible de charger les sujets du gestionnaire :", e);
            return false;
        }

        const subjectsMap = {};
        for (const s of sujets) {
            const parsed = JSON.parse(s.titre);
            subjectsMap[parsed.nom] = { idSujet: s.id, idForum: parsed.id };
        }

        // Réconcilier chaque section connue localement avec son entrée sur le forum
        for (const nomSection of Object.keys(this.idsSections)) {
            if (nomSection === 'Sections Outiiil') continue;

            const internalId = this.idsSections[nomSection];
            const forumData = subjectsMap[nomSection];

            if (forumData) {
                const forumId = forumData.idForum;
                const idSujet = forumData.idSujet;

                if (internalId === 'inexistant') {
                    // Un joueur ayant les droits constate la suppression : vider l'ID publié
                    if (forumId !== "") {
                        try {
                            const newContent = JSON.stringify({ nom: nomSection, id: "" });
                            await AccesForum.modifierSujet(idSujet, newContent);
                        } catch (err) {
                            console.error(`[GestionnaireSections] Erreur de vidage forum pour ${nomSection} :`, err);
                        }
                    }
                } else if (internalId === "") {
                    // Sans droits de lecture, reprendre l'ID partagé sur le forum
                    this.idsSections[nomSection] = forumId;
                } else {
                    if (internalId !== forumId) {
                        try {
                            const newContent = JSON.stringify({ nom: nomSection, id: internalId });
                            await AccesForum.modifierSujet(idSujet, newContent);
                        } catch (err) {
                            console.error(`[GestionnaireSections] Erreur de mise à jour forum pour ${nomSection} :`, err);
                        }
                    }
                }
            } else {
                // Créer le sujet de référence s'il est encore absent de la section de gestion
                try {
                    const newContent = JSON.stringify({ nom: nomSection, id: (internalId === "inexistant" ? "" : internalId) });
                    await AccesForum.creerSujet(idSectionGestionnaire, newContent, " ");
                } catch (err) {
                    console.error(`[GestionnaireSections] Erreur de création de sujet pour ${nomSection} :`, err);
                }
            }
        }
        return true;
    }
});
