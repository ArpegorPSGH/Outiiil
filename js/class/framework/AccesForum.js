// AccesForum.js - Couche d'accès bas niveau au forum Fourmizzz via requêtes XAJAX.

/**
 * Couche d'accès bas niveau au forum d'alliance Fourmizzz (sections, sujets et messages) via XAJAX.
 *
 * @class AccesForum
 */
Utils.register(class AccesForum {

    // --- Gestion des sections ---

    /**
     * Envoie la requête XAJAX de création d'une section forum.
     *
     * @static
     * @param {string} nomSection - Le nom de la section à créer.
     * @returns {Promise<*>} La réponse XML/HTML brute de la requête AJAX.
     * @private
     */
    static #creerSection(nomSection) {
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
            data: {
                "xajax": "ajoutCategorie",
                "xajaxargs[]": `<xjxquery><q>nom=${nomSection}</q></xjxquery>`,
                "xajaxr": moment().valueOf()
            }
        });
    }

    /**
     * Crée une section sur le forum et retourne son identifiant.
     *
     * @static
     * @async
     * @param {string} nomSection - Le nom de la section à créer.
     * @returns {Promise<number|null>} L'ID de la section créée, ou null si introuvable dans la réponse.
     * @throws {Error} En cas d'échec de la requête réseau.
     */
    static async creerSectionEtRetournerId(nomSection) {
        try {
            const data = await AccesForum.#creerSection(nomSection);
            // La deuxième commande XAJAX (<cmd>) contient le HTML actualisé de la liste des sections
            const response = $j("<div/>").append($j(data).find("cmd:eq(1)").html());
            const elementSection = response.find(`input[value='${nomSection}']`);

            // Extraction de l'ID numérique depuis l'attribut id du conteneur parent de l'input
            if (elementSection.length) {
                const idCat = elementSection.parent().attr("id").match(/\d+/)[0];
                return parseInt(idCat, 10);
            } else {
                console.error(`[AccesForum][creerSectionEtRetournerId] Impossible de trouver l'ID de la section nouvellement créée "${nomSection}".`);
                return null;
            }
        } catch (error) {
            console.error(`[AccesForum][creerSectionEtRetournerId] Erreur lors de la création de la section "${nomSection}":`, error);
            throw error;
        }
    }

    /**
     * Modifie le nom et la visibilité d'une section forum existante.
     *
     * @static
     * @param {number} id - L'ID de la section à modifier.
     * @param {string} nomSection - Le nouveau nom de la section.
     * @param {string} [categorie="cache"] - La visibilité cible ('cache', 'important' ou 'normal').
     * @returns {Promise<*>} La réponse de la requête AJAX.
     * @throws {Error} En cas d'échec de la requête réseau.
     */
    static modifierSection(id, nomSection, categorie = "cache") {
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
            data: {
                "xajax": "renommerCategorie",
                "xajaxargs[]": `<xjxquery><q>nom=${nomSection}&type=${categorie}&ID_cat=${id}&del=Supprimer</q></xjxquery>`,
                "xajaxr": moment().valueOf()
            }
        }).catch(error => {
            console.error(`[AccesForum] Erreur lors de la modification de la section "${nomSection}" (ID: ${id}):`, error);
            throw error;
        });
    }

    /**
     * Consulte une section du forum via XAJAX et retourne la réponse brute.
     *
     * @static
     * @param {number} id - L'ID de la section à consulter.
     * @returns {Promise<*>} La réponse XML/HTML brute de la requête AJAX.
     * @throws {Error} En cas d'échec ou de timeout de la requête.
     * @private
     */
    static #consulterSection(id) {
        const timerName = `consulterSection-${id}`;
        // console.time(timerName);
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
            data: {
                "xajax": "callGetForum",
                "xajaxargs[]": id,
                "xajaxr": moment().valueOf()
            },
            // console.timeEnd(timerName);
            // Timeout explicite pour éviter qu'un appel forum bloqué ne fige les chargements parallèles
            timeout: 10000
        }).catch(error => {
            if (error.statusText === "timeout") {
                console.error(`[AccesForum] consulterSection échec pour ID: ${id}. Erreur: Timeout de la requête.`);
            } else {
                console.error(`[AccesForum] consulterSection échec pour ID: ${id}. Erreur (status: ${error?.status}, statusText: ${error?.statusText}):`, error);
            }
            // console.timeEnd(timerName); 
            // Propager l'erreur pour permettre à l'appelant de la traiter
            throw error;
        });
    }

    /**
     * Récupère tous les sujets d'une section ainsi que le titre de cette section.
     *
     * @static
     * @async
     * @param {number} idSection - L'ID de la section à consulter.
     * @returns {Promise<{sujets: Array<{id: number, titre: string}>, titreSection: string|null}>} La liste des sujets et le titre de la section.
     * @throws {Error} En cas d'échec de la requête réseau.
     */
    static async recupererSujetsSection(idSection) {
        try {
            const dataSection = await AccesForum.#consulterSection(idSection);
            const responseSection = $j(dataSection).find("cmd:eq(1)").text();

            // Si l'utilisateur n'a pas les droits sur la section, retourner un résultat vide sans lever d'exception
            if (responseSection.includes("Vous n'avez pas accès à ce forum.")) {
                console.error(`[AccesForum][recupererSujetsSection] Accès refusé à la section forum ID: ${idSection}. Retourne une liste vide.`);
                return { sujets: [], titreSection: null };
            }

            const htmlDoc = $j("<div/>").append(responseSection);

            // Extraction du titre de la section (présent dans le <span> du 2ème <th> du tableau)
            const sectionTitleElement = htmlDoc.find('table.tab_triable tr.alt th:nth-child(2) span:first-child');
            const titreSection = sectionTitleElement.length ? sectionTitleElement.text().trim() : null;

            // Parcours des lignes de sujets (la première ligne étant l'en-tête du tableau)
            const sujetElements = htmlDoc.find("#form_cat tr:gt(0)");
            const sujets = [];

            sujetElements.each((i, elt) => {
                const titreSujet = $j(elt).find("td:eq(1)").text();
                let id = null;
                // L'ID du sujet est embarqué dans l'appel JS de l'attribut onclick du lien
                const onclickAttr = $j(elt).find("a.topic_forum").attr("onclick");
                if (onclickAttr) {
                    const match = onclickAttr.match(/\d+/);
                    if (match) {
                        id = parseInt(match[0], 10);
                    }
                }

                if (id && titreSujet) {
                    sujets.push({
                        id: id,
                        titre: titreSujet
                    });
                } else {
                    console.log(`[AccesForum][recupererSujetsSection] Sujet ignoré en raison de données manquantes ou invalides. ID: ${id}, Titre: "${titreSujet}".`);
                }
            });
            return { sujets, titreSection };

        } catch (error) {
            console.error(`[AccesForum][recupererSujetsSection] Erreur lors de la récupération des sujets de la section ${idSection} (status: ${error?.status}, statusText: ${error?.statusText}):`, error);
            throw error;
        }
    }

    // --- Gestion des sujets ---

    /**
     * Envoie la requête XAJAX de création d'un sujet dans une section.
     *
     * @static
     * @param {number|string} id - L'ID de la section cible.
     * @param {string} nomSujet - Le titre du sujet à créer.
     * @param {string} [contenu=" "] - Le contenu du premier message.
     * @param {string} [type="normal"] - Le type de sujet ('normal', 'important', etc.).
     * @returns {Promise<*>} La réponse XML/HTML brute de la requête AJAX.
     * @private
     */
    static #creerSujet(id, nomSujet, contenu = " ", type = "normal") {
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
            data: {
                "xajax": "envoiNouveauSujet",
                "xajaxargs[]": `<xjxquery><q>cat=${id}&sujet=${nomSujet}&message=${encodeURIComponent(contenu)}&type=${type}&modifiable=envoyer&send=Envoyer&question=&reponse[]=&reponse[]=&reponse[]=</q></xjxquery>`,
                "xajaxr": moment().valueOf()
            }
        });
    }

    /**
     * Crée un sujet dans une section et retourne son identifiant.
     *
     * @static
     * @async
     * @param {number|string} id - L'ID de la section cible.
     * @param {string} nomSujet - Le titre du sujet.
     * @param {string} [contenu=" "] - Le contenu du premier message.
     * @param {string} [type="normal"] - Le type de sujet.
     * @returns {Promise<number|null>} L'ID du sujet créé, ou null si non trouvé ou accès refusé.
     * @throws {Error} En cas d'échec de la requête réseau.
     */
    static async creerSujetEtRetournerId(id, nomSujet, contenu = " ", type = "normal") {
        try {
            const data = await AccesForum.#creerSujet(id, nomSujet, contenu, type);
            const response = $j(data).find("cmd:eq(1)").text();

            if (!response || response.includes("Vous n'avez pas accès à ce forum.")) {
                console.error("[AccesForum][creerSujetEtRetournerId] Impossible de récupérer le contenu de la section après la création du sujet.");
                return null;
            }

            // Recherche du sujet nouvellement créé dans le HTML de la section retourné par le serveur
            const sujetElements = $j("<div/>").append(response).find("#form_cat tr:gt(0)");
            let idSujet = null;

            sujetElements.each((i, elt) => {
                const titreSujet = $j(elt).find("td:eq(1)").text();
                // Utilisation de startsWith pour tolérer d'éventuels suffixes ajoutés à l'affichage (ex: pagination)
                if (titreSujet.startsWith(nomSujet)) {
                    const onclickAttr = $j(elt).find("a.topic_forum").attr("onclick");
                    if (onclickAttr) {
                        const match = onclickAttr.match(/\d+/);
                        if (match) {
                            idSujet = parseInt(match[0], 10);
                            // Interruption de la boucle jQuery .each dès que le sujet est trouvé
                            return false;
                        }
                    }
                }
            });

            if (idSujet === null) {
                console.error(`[AccesForum][creerSujetEtRetournerId] Impossible de trouver l'ID du sujet nouvellement créé "${nomSujet}".`);
            }

            return idSujet;
        } catch (error) {
            console.error(`[AccesForum][creerSujetEtRetournerId] Erreur lors de la création du sujet "${nomSujet}":`, error);
            throw error;
        }
    }

    /**
     * Modifie le titre et le premier message d'un sujet existant.
     *
     * @static
     * @async
     * @param {number} idSujet - L'ID du sujet à modifier.
     * @param {string} nomSujet - Le nouveau titre du sujet.
     * @param {string} [contenu=" "] - Le nouveau contenu du premier message.
     * @returns {Promise<*>} La réponse de la requête AJAX.
     * @throws {Error} En cas d'échec de la requête réseau.
     */
    static async modifierSujet(idSujet, nomSujet, contenu = " ") {
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
            data: {
                "xajax": "envoiEditTopic",
                "xajaxargs[]": `<xjxquery><q>IDTopic=${idSujet}&sujet=${nomSujet}&message=${encodeURIComponent(contenu)}&modifiable=envoyer&send=Envoyer</q></xjxquery>`,
                "xajaxr": moment().valueOf()
            }
        }).catch(error => {
            console.error(`[AccesForum] Erreur lors de la modification du sujet "${nomSujet}" (ID: ${idSujet}):`, error);
            throw error;
        });
    }

    /**
     * Consulte un sujet via XAJAX et retourne la réponse brute.
     *
     * @static
     * @param {number} id - L'ID du sujet à consulter.
     * @returns {Promise<*>} La réponse XML/HTML brute du sujet.
     * @private
     */
    static #consulterSujet(id) {
        const timerName = `#consulterSujet-${id}`;
        // console.time(timerName);
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
            data: {
                "xajax": "callGetTopic",
                "xajaxargs[]": id,
                "xajaxr": moment().valueOf()
            }
        }).always(() => {
            // console.timeEnd(timerName);
        });
    }

    /**
     * Consulte un sujet et retourne son titre ainsi que la liste de ses messages avec leurs identifiants.
     *
     * @static
     * @async
     * @param {number} idSujet - L'ID du sujet à consulter.
     * @returns {Promise<{titre: string|null, messages: Array<{id: number|null, contenu: string}>|null}>} Le titre et les messages du sujet (valeurs null si accès refusé).
     * @throws {Error} En cas d'échec de la requête réseau.
     */
    static async consulterSujetAvecMessagesEtIds(idSujet) {
        try {
            const dataSujet = await AccesForum.#consulterSujet(idSujet);
            const response = $j(dataSujet).find("cmd:eq(1)").text();

            if (!response || response.includes("Vous n'avez pas accès à ce forum.")) {
                console.error("[AccesForum][consulterSujetAvecMessagesEtIds] Impossible de récupérer le contenu du sujet.");
                return { titre: null, messages: null };
            }

            // Parsing du HTML retourné pour extraire le titre et chaque bloc de message
            const sujetHtml = $j("<div/>").append(response);
            const titre = sujetHtml.find("h2").text();
            const messageElements = sujetHtml.find(".messageForum");
            const messages = [];

            messageElements.each((i, elt) => {
                const messageContent = $j(elt).text();
                // Filtrer les messages qui ne contiennent que des espaces ou caractères invisibles
                if (messageContent.trim().length === 0) {
                    return true;
                }

                // Extraction de l'ID du message via le lien d'édition xajax_editMessage(id)
                const editLink = $j(elt).find("a[onclick*='xajax_editMessage']");
                let messageId = null;

                if (editLink.length > 0) {
                    const onclickAttr = editLink.attr('onclick');
                    const match = onclickAttr.match(/xajax_editMessage\((\d+)\)/);
                    if (match && match[1]) {
                        messageId = parseInt(match[1], 10);
                    }
                }
                messages.push({ id: messageId, contenu: messageContent });
            });
            return { titre: titre, messages: messages };
        } catch (error) {
            console.error(`[AccesForum][consulterSujetAvecMessagesEtIds] Erreur lors de la consultation du sujet ${idSujet}:`, error);
            throw error;
        }
    }

    /**
     * Transfère un sujet existant vers une nouvelle section du forum.
     *
     * @static
     * @async
     * @param {number} idSujet - L'ID du sujet à déplacer.
     * @param {number} idSectionDestination - L'ID de la section de destination.
     * @param {number} idSectionSource - L'ID de la section d'origine.
     * @returns {Promise<boolean>} True si la requête de transfert a été déclenchée sans erreur.
     * @throws {Error} En cas d'erreur lors du déclenchement du transfert.
     */
    static async transfererSujet(idSujet, idSectionDestination, idSectionSource) {
        try {
            $j.ajax({
                type: "post",
                url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
                data: {
                    "xajax": "deplacer",
                    "xajaxargs[]": [
                        `<xjxquery><q>topic[]=${idSujet}&cat_cible=${idSectionDestination}</q></xjxquery>`,
                        idSectionSource
                    ],
                    "xajaxr": moment().valueOf()
                }
            });
            return true;
        } catch (error) {
            console.error(`[AccesForum] Erreur lors du transfert du sujet ID: ${idSujet} vers la section ID: ${idSectionDestination}:`, error);
            throw error;
        }
    }

    /**
     * Supprime un sujet du forum et vérifie son absence dans la réponse serveur.
     *
     * @static
     * @async
     * @param {number} idSujet - L'ID du sujet à supprimer.
     * @param {number} idSection - L'ID de la section contenant le sujet.
     * @returns {Promise<*>} La réponse brute de la requête de suppression.
     * @throws {Error} Si le sujet est toujours présent après suppression ou en cas d'erreur réseau.
     */
    static async supprimerSujet(idSujet, idSection) {
        try {
            const data = await $j.ajax({
                type: "post",
                url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
                data: {
                    "xajax": "callSupprimer",
                    "xajaxargs[]": [
                        `<xjxquery><q>topic[]=${idSujet}</q></xjxquery>`,
                        idSection
                    ],
                    "xajaxr": moment().valueOf()
                }
            });

            // Normalisation de la réponse XML/texte pour contrôler que le sujet n'y figure plus
            let responseText = "";
            if (data) {
                if (typeof data === "string") {
                    responseText = data;
                } else {
                    responseText = $j(data).find("cmd").text() || $j(data).text() || "";
                }
            }

            // Fourmizzz peut retourner HTTP 200 même si la suppression échoue : vérifier l'absence du lien sujet dans la réponse
            if (responseText.includes(`xajax_callGetTopic(${idSujet})`) || responseText.includes(`xajax_callGetTopic('${idSujet}')`)) {
                throw new Error(`Le sujet ID ${idSujet} est toujours présent dans la réponse du forum après suppression.`);
            }

            return data;
        } catch (error) {
            console.error(`[AccesForum] Erreur lors de la suppression du sujet : ${idSujet}):`, error);
            throw error;
        }
    }

    // --- Gestion des messages ---

    /**
     * Envoie la requête XAJAX d'ajout d'un message dans un sujet.
     *
     * @static
     * @param {number} idSujet - L'ID du sujet cible.
     * @param {string} message - Le contenu du message à envoyer.
     * @returns {Promise<*>} La réponse XML/HTML brute de la requête AJAX.
     * @private
     */
    static #envoyerMessage(idSujet, message) {
        return $j.ajax({
            type: "post",
            url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
            data: {
                "xajax": "envoiNouveauMessage",
                "xajaxargs[]": `<xjxquery><q>topic=${idSujet}&message=${encodeURIComponent(message)}&send=Envoyer</q></xjxquery>`,
                "xajaxr": moment().valueOf()
            }
        });
    }

    /**
     * Envoie un message dans un sujet et retourne l'ID du nouveau message créé.
     *
     * @static
     * @async
     * @param {number} idSujet - L'ID du sujet cible.
     * @param {string} message - Le contenu du message à envoyer.
     * @returns {Promise<number|null>} L'ID du message envoyé, ou null si introuvable ou accès refusé.
     * @throws {Error} En cas d'échec de la requête réseau.
     */
    static async envoyerMessageEtRetournerId(idSujet, message) {
        try {
            const data = await AccesForum.#envoyerMessage(idSujet, message);
            const response = $j(data).find("cmd:eq(1)").text();

            if (!response || response.includes("Vous n'avez pas accès à ce forum.")) {
                console.error("[AccesForum][envoyerMessageEtRetournerId] Impossible de récupérer le contenu du sujet après l'envoi du message.");
                return null;
            }

            // Le nouveau message correspond au dernier bloc .messageForum retourné dans le HTML du sujet
            const messageElements = $j("<div/>").append(response).find(".messageForum");
            let idMessage = null;

            if (messageElements.length > 0) {
                const lastMessageElement = messageElements.last();
                const editLink = $j(lastMessageElement).find("a[onclick*='xajax_editMessage']");
                if (editLink.length > 0) {
                    const onclickAttr = editLink.attr('onclick');
                    const match = onclickAttr.match(/xajax_editMessage\((\d+)\)/);
                    if (match && match[1]) {
                        idMessage = parseInt(match[1], 10);
                    }
                }
            }

            return idMessage;
        } catch (error) {
            console.error(`[AccesForum][envoyerMessageEtRetournerId] Erreur lors de l'envoi pour le sujet ${idSujet}:`, error);
            throw error;
        }
    }

    /**
     * Modifie le contenu d'un message existant dans un sujet de forum.
     *
     * @static
     * @async
     * @param {number} idMessage - L'ID du message à modifier.
     * @param {string} nouveauContenu - Le nouveau contenu du message.
     * @returns {Promise<boolean>} True si la requête de modification a été déclenchée sans erreur.
     * @throws {Error} En cas d'erreur lors du déclenchement de la modification.
     */
    static async modifierMessage(idMessage, nouveauContenu) {
        try {
            $j.ajax({
                type: "post",
                url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
                data: {
                    "xajax": "envoiEditMessage",
                    "xajaxargs[]": `<xjxquery><q>IDMessage=${idMessage}&message=${encodeURIComponent(nouveauContenu)}&send=Envoyer</q></xjxquery>`,
                    "xajaxr": moment().valueOf()
                }
            });
            return true;
        } catch (error) {
            console.error(`[AccesForum] Erreur lors de la modification du message ID: ${idMessage}:`, error);
            throw error;
        }
    }

    /**
     * Supprime un message du forum et vérifie son absence dans la réponse serveur.
     *
     * @static
     * @async
     * @param {number} idMessage - L'ID du message à supprimer.
     * @returns {Promise<*>} La réponse brute de la requête de suppression.
     * @throws {Error} Si le message est toujours présent après suppression ou en cas d'erreur réseau.
     */
    static async supprimerMessage(idMessage) {
        try {
            const data = await $j.ajax({
                type: "post",
                url: "https://" + Utils.serveur + ".fourmizzz.fr/alliance.php?forum_menu",
                data: {
                    "xajax": "callSupprimerMessage",
                    "xajaxargs[]": idMessage,
                    "xajaxr": moment().valueOf()
                }
            });

            // Normalisation de la réponse XML/texte pour contrôler que le message n'y figure plus
            let responseText = "";
            if (data) {
                if (typeof data === "string") {
                    responseText = data;
                } else {
                    responseText = $j(data).find("cmd").text() || $j(data).text() || "";
                }
            }

            // Fourmizzz peut retourner HTTP 200 même si la suppression échoue : vérifier l'absence du message dans la réponse
            if (responseText.includes(`remove_message(${idMessage})`) ||
                responseText.includes(`remove_message('${idMessage}')`) ||
                responseText.includes(`xajax_editMessage(${idMessage})`) ||
                responseText.includes(`xajax_editMessage('${idMessage}')`)) {
                throw new Error(`Le message ID ${idMessage} est toujours présent dans la réponse du forum après suppression.`);
            }

            return data;
        } catch (error) {
            console.error(`[AccesForum] Erreur lors de la suppression du message : ${idMessage}):`, error);
            throw error;
        }
    }

});