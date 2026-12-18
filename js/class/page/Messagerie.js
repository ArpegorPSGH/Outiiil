/*
 * Messagerie.js
 * Page d'extension pour /messagerie.php (coloration, analyse des rapports de combat/chasse et outils BBCode).
 **********************************************************************/

/**
 * Classe de page pour `/messagerie.php`.
 * Colore les titres de messages, ajoute les outils BBCode/smileys pour les comptes sans Compte+,
 * et analyse à la volée les rapports de combat et de chasse ouverts via Ajax.
 *
 * @class Messagerie
 * @extends Page
 */
Utils.register(class Messagerie extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {string}
     */
    static URIs = "/messagerie.php";

    /**
     * Liste unifiée des fonctionnalités exécutées sur la page Messagerie.
     *
     * @static
     * @type {Array<Function|typeof FonctionnaliteAlliance>}
     */
    static FONCTIONNALITES = [
        this.prototype.plus,
        this.prototype.couleurMessage,
        this.prototype.analyseMessage,
        ColorerMessage
    ];

    /**
    * Cache des rapports de chasse analysés (indexé par identifiant de message)
    * et des bilans agrégés (indexé par `"conv_<id>"`).
    *
    * @protected
    * @type {Object<string, Chasse>}
    */
    _messagesOuvert = {};

    /**
     * Installe un MutationObserver sur `#corps_messagerie` pour détecter les conversations
     * et messages injectés dynamiquement, lancer leur analyse et recolorer la liste.
     *
     * @returns {Messagerie} Instance courante pour le chaînage.
     */
    analyseMessage() {
        // MutationObserver surveillant l'ouverture des conversations et le rafraîchissement de la liste
        const observer = new MutationObserver((mutations) => {
            // setTimeout(..., 0) laisse aux scripts natifs de Fourmizzz le temps de terminer
            // leur exécution (notamment le calcul du défilement/scroll)
            setTimeout(async () => {
                for (const mutation of mutations) {
                    for (const node of mutation.addedNodes) {
                        if (node.nodeType !== Node.ELEMENT_NODE) continue;

                        const element = $j(node);

                        // Cas 1 : ouverture complète d'une conversation
                        if (element.hasClass("contenu_conversation")) {
                            // Correction d'affichage spécifique à Chrome
                            element.find(".message").removeAttr("colspan");

                            // Récupération de l'en-tête de la conversation pour connaître son ID et son titre
                            const header = element.prevAll("[id^='conversation_']:first");
                            if (!header.length) continue;
                            const convId = header.attr("id").split("_")[1];
                            const titreMess = header.find(".td_objet").text();

                            // Analyse des rapports de chasse et calcul du bilan si plusieurs rapports
                            if (titreMess.includes("chasseuses ont conquis")) {
                                const messages = element.find(".message");
                                for (const elt of messages.get()) {
                                    await this.#analyseChasse(convId, $j(elt).parent().attr("id"), $j(elt).text());
                                }
                                if (messages.length > 1) {
                                    await this.#analyseChasses(convId);
                                }
                                // Analyse des rapports de combat et ajout du menu de copie BBCode
                            } else if (
                                titreMess.includes("Attaque réussie") ||
                                titreMess.includes("Attaque échouée") ||
                                titreMess.includes("Invasion") ||
                                titreMess.includes("Rebellion")
                            ) {
                                const combatMessages = element.find(".message");
                                for (const elt of combatMessages.get()) {
                                    await this.#analyseCombat($j(elt).parent().attr("id"), $j(elt).prev().text(), $j(elt).text());
                                }
                                this.#optionMessage(combatMessages.first().parent().attr("id"));
                            }

                            // Ajout des outils BBCode/smileys sur le formulaire de réponse sans Compte+
                            if (element.find("div[id^='champ_bbcode_']").length && !Utils.comptePlus) {
                                this.plus(element.find("div[id^='champ_bbcode_']").attr("id").match(/\d+$/));
                            }
                            // Cas 2 : chargement d'un message supplémentaire dans une conversation déjà ouverte
                        } else if (element.attr("id") && element.attr("id").includes("message_")) {
                            const container = element.closest(".contenu_conversation");
                            if (container.length) {
                                const header = container.prevAll("[id^='conversation_']:first");
                                if (header.length) {
                                    const titreChasse = header.find(".td_objet").text();
                                    if (titreChasse.includes("chasseuses ont conquis")) {
                                        const convId = header.attr("id").split("_")[1];
                                        await this.#analyseChasse(convId, element.find(".message").parent().attr("id"), element.find(".message").text());
                                        await this.#analyseChasses(convId);
                                    }
                                }
                            }
                        }

                        // Recoloration des titres lorsque la liste des conversations est rechargée
                        if (element.attr("id") && element.attr("id").includes("liste_conversations")) {
                            this.couleurMessage();
                        }
                    }
                }
            }, 0);
        });

        // Démarrage de l'observation si le conteneur de la messagerie est présent
        const observerConfig = { childList: true, subtree: true };
        const corpsMessagerie = document.getElementById("corps_messagerie");
        if (corpsMessagerie) {
            observer.observe(corpsMessagerie, observerConfig);
        }
        return this;
    }

    /**
     * Ajoute les outils BBCode, le sélecteur de couleur sauvegardé et les listes de smileys
     * supplémentaires lorsque le Compte+ officiel n'est pas actif.
     *
     * @param {number|string|Array<string>} [id=0] - Identifiant de la conversation ciblée (`0` pour un nouveau message).
     * @returns {Messagerie|undefined} Instance courante pour le chaînage, ou `undefined` si Compte+ est actif.
     */
    plus(id = 0) {
        if (Utils.comptePlus) return;

        // Injection de la barre de mise en forme BBCode et du sélecteur de couleur
        let champsReponse = id != 0 ? "champ_reponse_" + id : "message_envoi";
        $j("#smileySuivant" + id).after(` <span style='cursor:pointer;position:relative;top:3px;'>
            <span style="position:relative;top:-4px"><input id="o_colorMess${champsReponse}" type="color" name="couleur" value="${monProfilUtilisateur.parametre["couleurMessagerie"].valeur}"/></span>
            <img onclick='miseEnForme("${champsReponse}","gras");' title='Gras' src='images/BBCode/bold.png'>
            <img onclick='miseEnForme("${champsReponse}","italic");' title='Italique' src='images/BBCode/italic.png'>
            <img onclick='miseEnForme("${champsReponse}","souligne");' title='Souligné' src='images/BBCode/underline.png'>
            <img onclick='miseEnForme("${champsReponse}","img");' title='Image' src='images/BBCode/picture.png'>
            <img onclick='miseEnForme("${champsReponse}","url");' title='Lien' src='images/BBCode/link.png'>
            <img onclick='miseEnForme("${champsReponse}","player");' title='Pseudo' src='images/BBCode/membre.gif' height='15'>
            <img onclick='miseEnForme("${champsReponse}","ally");' title='Alliance' src='images/BBCode/groupe.gif' height='15'>
            </span>`);

        // Sauvegarde immédiate de la couleur de texte choisie
        /** @sequence Choisir la couleur des messages et la sauvegarder */
        $j("#o_colorMess" + champsReponse).change((e) => {
            let color = e.currentTarget.value;
            $j(this).val(color.substring(1));
            monProfilUtilisateur.parametre["couleurMessagerie"].valeur = color;
            monProfilUtilisateur.parametre["couleurMessagerie"].sauvegarde();
        });

        // Application automatique de la balise [color] lors de l'envoi si différente du noir
        /** @sequence Envelopper le message envoyé avec la couleur choisie */
        $j(`#${id != 0 ? "repondre_tous_" + id : "bt_envoi_message"}`).click(() => {
            let color = $j("#o_colorMess" + champsReponse).val(), idChamps = `#${id != 0 ? "champ_reponse_" + id : "message_envoi"}`;
            if (color != "#000000")
                $j(idChamps).val("[color=" + color + "]" + $j(idChamps).val() + "[/color]");
        });

        // Peuplement des listes d'émoticônes supplémentaires
        $j("#listeSmiley2" + id).html(LISTESMILEY1.replace(/message/g, champsReponse));
        $j("#listeSmiley3" + id).html(LISTESMILEY2.replace(/message/g, champsReponse));
        $j("#listeSmiley4" + id).html(LISTESMILEY3.replace(/message/g, champsReponse));
        $j("#listeSmiley5" + id).html(LISTESMILEY4.replace(/message/g, champsReponse));
        $j("#listeSmiley6" + id).html(LISTESMILEY5.replace(/message/g, champsReponse));
        $j("#listeSmiley7" + id).html(LISTESMILEY6.replace(/message/g, champsReponse));

        // Affichage des flèches de navigation des smileys sur les réponses
        if (id != 0) {
            if ($j("#tousLesSmiley" + id).find("div:visible").length)
                $j("#smileySuivant" + id + ", #smileyPrecedent" + id).toggle();
            /** @sequence Basculer l'affichage des flèches de smileys d'une réponse */
            $j("#smileySuivant" + id).prev().click(() => { $j("#smileySuivant" + id + ", #smileyPrecedent" + id).toggle(); });
        }

        // Remplacement des boutons natifs pour parcourir les listes de smileys en boucle
        /** @sequence Afficher la liste précédente de smileys de la messagerie */
        $j("#smileyPrecedent" + id)
            .html(`<img title='Précédent' class='cursor' src='images/bouton/fleche-champs-gauche.gif'/>`)
            .removeAttr("onclick")
            .click(() => {
                let div = $j("#tousLesSmiley" + id + " div:visible");
                div.hide();
                div.prev().length ? div.prev().show() : $j("#tousLesSmiley" + id + " div:last").show();
            });
        /** @sequence Afficher la liste suivante de smileys de la messagerie */
        $j("#smileySuivant" + id)
            .html(`<img title='Suivant' class='cursor' src='images/bouton/fleche-champs-droite.gif'/>`)
            .removeAttr("onclick")
            .click(() => {
                let div = $j("#tousLesSmiley" + id + " div:visible");
                div.hide();
                div.next().length ? div.next().show() : $j("#tousLesSmiley" + id + " div:first").show();
            });
        return this;
    }

    /**
     * Analyse un rapport de combat, injecte le détail dépliable et ajoute un raccourci de simulation
     * en cas de défaite.
     *
     * @private
     * @async
     * @param {string} id - Attribut `id` de la ligne `<tr>` du message (format `message_<id>`).
     * @param {string} dateHeure - Texte de date et heure du rapport.
     * @param {string} message - Contenu textuel brut du rapport de combat.
     * @returns {Promise<Messagerie>} Instance courante pour le chaînage.
     */
    async #analyseCombat(id, dateHeure, message) {
        let idMess = id.split("_")[1], combat = new Combat({ id: idMess, dateHeure: dateHeure, RC: message });
        let simulation = message.includes("Vos troupes ont échoué") ? ` <span id="o_simuler_${idMess}">Simuler</span>` : "";

        // Exécution de l'analyse du rapport et insertion du panneau dépliable
        await combat.analyse();
        $j("#" + id + " td:eq(1)").append(`<p class="o_#optionMessage gras cursor"><span id="show_info_${idMess}">+</span>${simulation}</p><div id="o_analyse_${idMess}" class="info_supp separateur_messages_meme_expe" style="display:none">${await combat.toHTMLMessagerie()}</div>`);

        /** @sequence Déplier ou replier l'analyse du rapport de combat reçu */
        $j("#show_info_" + idMess).click((e) => { $j(e.currentTarget).text($j(e.currentTarget).text() == "+" ? "-" : "+").parent().next().toggle("blind", 400); });

        // Pré-remplissage de la boîte de simulation de combat à partir du RC
        /** @sequence Simuler le rapport de combat reçu dans la boîte Combat */
        $j("#o_simuler_" + idMess).click(async () => {
            // Ouverture de la boîte combat sur l'onglet de simulation
            $j("#o_itemCombat").parent().click();
            $j("#o_tabsCombat").tabs("option", "active", 1);

            // Remplissage des unités ennemies restantes après combat
            for (let i = 0; i < 14; i++)
                $j("input[name='o_unite2_" + (i + 1) + "']").spinner("value", combat.armee2Ap.unite[i]);

            // Selon notre position dans le RC, on pré-remplit les recherches et bonus de l'adversaire
            let recherchesAttaquant = await combat.attaquant.lire('Niveaux Recherches');
            let recherchesDefenseur = await combat.defenseur.lire('Niveaux Recherches');
            if (combat.position == 1) {
                $j("#o_armes2").spinner("value", recherchesAttaquant[2]);
                $j("#o_bouclier2").spinner("value", recherchesAttaquant[1] != -1 ? recherchesAttaquant[1] : 0);
            } else {
                $j("#o_armes2").spinner("value", recherchesDefenseur[2]);
                $j("#o_bouclier2").spinner("value", recherchesDefenseur[1] != -1 ? recherchesDefenseur[1] : 0);
                if (combat.lieu == LIEU.DOME) {
                    $j("#o_dome").prop("checked", true);
                    if (combat.bonusDefenseur.length) {
                        $j("#o_bouclier2").spinner("value", combat.bonusDefenseur[0].split('/')[0]);
                        $j("#o_domeNiveau").spinner("value", combat.bonusDefenseur[0].split('/')[1]);
                        $j("#o_logeNiveau").spinner("value", 0);
                    }
                }
                if (combat.lieu == LIEU.LOGE) {
                    $j("#o_loge").prop("checked", true);
                    if (combat.bonusDefenseur.length) {
                        $j("#o_bouclier2").spinner("value", combat.bonusDefenseur[0].split('/')[0]);
                        $j("#o_logeNiveau").spinner("value", combat.bonusDefenseur[0].split('/')[1]);
                        $j("#o_domeNiveau").spinner("value", 0);
                    }
                }
            }
            return false;
        });
        return this;
    }

    /**
     * Analyse un rapport de chasse individuel, le cumule dans le bilan de sa conversation
     * et injecte son détail dépliable s'il n'a pas encore été traité.
     *
     * @private
     * @async
     * @param {string} idConv - Identifiant de la conversation parente.
     * @param {string} id - Attribut `id` de la ligne `<tr>` du message (format `message_<id>`).
     * @param {string} message - Contenu textuel brut du rapport de chasse.
     * @returns {Promise<Messagerie>} Instance courante pour le chaînage.
     */
    async #analyseChasse(idConv, id, message) {
        let idMess = id.split("_")[1];
        if (!this._messagesOuvert.hasOwnProperty(idMess)) {
            let chasse = new Chasse(message);
            if (!chasse.analyse()) return this;

            // Marquage immédiat pour éviter les analyses multiples du même message
            this._messagesOuvert[idMess] = chasse;

            // Agrégation de la chasse dans l'objet bilan dédié à la conversation
            const keyConv = "conv_" + idConv;
            this._messagesOuvert[keyConv] = this._messagesOuvert.hasOwnProperty(keyConv) ?
                this._messagesOuvert[keyConv].ajoute(chasse) :
                new Chasse("").ajoute(chasse);

            const htmlAnalyse = await chasse.toHTMLMessagerie();
            $j("#" + id + " td:eq(1)").append(`<p id="show_info_${idMess}" class="gras cursor">+</p><div id="o_analyse_${idMess}" class="info_supp separateur_messages_meme_expe" style="display:none">${htmlAnalyse}</div>`);
            /** @sequence Déplier ou replier l'analyse du rapport de chasse reçu */
            $j("#show_info_" + idMess).click((e) => { $j(e.currentTarget).text($j(e.currentTarget).text() == "+" ? "-" : "+").next().toggle("blind", 400); });
        }
        return this;
    }

    /**
     * Crée ou met à jour le panneau de bilan agrégé de toutes les chasses d'une conversation.
     *
     * @private
     * @async
     * @param {string} idConv - Identifiant de la conversation parente.
     * @returns {Promise<void>}
     */
    async #analyseChasses(idConv) {
        if (!this._messagesOuvert["conv_" + idConv]) return;

        const idBilan = "#o_bilan_" + idConv;
        const idBouton = "#show_bilan_" + idConv;

        if ($j(idBilan).length) {
            // Rafraîchissement du bilan existant après ajout d'un nouveau rapport
            $j(idBilan).html(await this._messagesOuvert["conv_" + idConv].toHTMLMessagerie());
        } else {
            // Garde contre une double création si une mise à jour concurrente est déjà en cours
            if ($j(idBouton).length) return;

            const conversationContainer = $j("#conversation_" + idConv).next().next();
            const lastMessage = conversationContainer.find(".message:last");

            if (lastMessage.length) {
                lastMessage.append(`<p id="show_bilan_${idConv}" class="gras cursor souligne">Bilan</p><div id="o_bilan_${idConv}" class="info_supp separateur_messages_meme_expe" style="display:none"></div>`);

                /** @sequence Déplier ou replier le bilan des chasses de la conversation */
                $j(idBouton).click((e) => {
                    $j(e.currentTarget).next().toggle("blind", 400);
                });

                $j(idBilan).html(await this._messagesOuvert["conv_" + idConv].toHTMLMessagerie());
            }
        }
    }

    /**
     * Ajoute les boutons de copie BBCode (simple, avec temps HOF, avec bonus ou les deux)
     * sur une conversation contenant des rapports de combat.
     *
     * @private
     * @param {string} idConv - Attribut `id` de la première ligne de message de la conversation.
     */
    #optionMessage(idConv) {
        // Insertion du bouton principal et du menu déroulant des options de copie
        $j("#" + idConv + " td:eq(0)").append(`<div class="cursor_copy o_group_bouton_mess">
            <img id="copier_${idConv}" src="${IMG_COPIER}" height="16" alt="copy" title="copier dans le presse papier"/></span>
            <span id="copier_plus_${idConv}"><img class="afficher_plus" src="images/icone/more_options.gif" title="Afficher les options" width="10" style="position:relative; top:-4px; margin-left:8px;"/>
            <div id="choix_supp_${idConv}" class="choix_supplementaires_option" style="z-index: 3;display: none;">
                <div id="copier_hof_${idConv}" class="choix_option option_deplacement" style="border-bottom:1px solid #B99D53;">
                    <span class="intitule_choix">Copier avec Temps HOF</span>
                </div>
                <div id="copier_bonus_${idConv}" class="choix_option option_deplacement" style="border-bottom:1px solid #B99D53;">
                    <span class="intitule_choix">Copier avec Bonus</span>
                </div>
                <div id="copier_hof_bonus_${idConv}" class="choix_option option_deplacement" style="border-bottom:1px solid #B99D53;">
                    <span class="intitule_choix">Copier avec Temps HOF + Bonus</span>
                </div>
            </div></div>`);

        /** @sequence Afficher ou masquer les options de copie supplémentaires du message */
        $j("#copier_plus_" + idConv).click(() => { $j("#choix_supp_" + idConv).toggle(); });

        // Liaison des instances ClipboardJS aux quatre modes de copie
        let messDefaut = new Clipboard("#copier_" + idConv, { text: () => { return this.#formatMessage(idConv); } });
        messDefaut.on("success", () => { $j.toast({ ...TOAST_SUCCESS, text: "Le rapport a été correctement copié dans le presse papier." }); });
        messDefaut.on("error", () => { $j.toast({ ...TOAST_ERROR, text: "Une erreur a été rencontrée, la copie a échoué." }); });
        let messHOF = new Clipboard("#copier_hof_" + idConv, { text: () => { return this.#formatMessage(idConv, true); } });
        messHOF.on("success", () => { $j.toast({ ...TOAST_SUCCESS, text: "Le rapport a été correctement copié dans le presse papier." }); });
        messHOF.on("error", () => { $j.toast({ ...TOAST_ERROR, text: "Une erreur a été rencontrée, la copie a échoué." }); });
        let messBonus = new Clipboard("#copier_bonus_" + idConv, { text: () => { return this.#formatMessage(idConv, false, true); } });
        messBonus.on("success", () => { $j.toast({ ...TOAST_SUCCESS, text: "Le rapport a été correctement copié dans le presse papier." }); });
        messBonus.on("error", () => { $j.toast({ ...TOAST_ERROR, text: "Une erreur a été rencontrée, la copie a échoué." }); });
        let messHOFBonus = new Clipboard("#copier_hof_bonus_" + idConv, { text: () => { return this.#formatMessage(idConv, true, true); } });
        messHOFBonus.on("success", () => { $j.toast({ ...TOAST_SUCCESS, text: "Le rapport a été correctement copié dans le presse papier." }); });
        messHOFBonus.on("error", () => { $j.toast({ ...TOAST_ERROR, text: "Une erreur a été rencontrée, la copie a échoué." }); });
    }

    /**
     * Applique un code couleur par défaut sur les intitulés des conversations
     * (rouge pour les pertes/attaques subies, vert pour les victoires/gains).
     *
     * @returns {Messagerie} Instance courante pour le chaînage.
     */
    couleurMessage() {
        $j("tr[id^='conversation_']").each((i, elt) => {
            let titre = $j(elt).find("td:eq(3) .intitule_message").text();
            if (titre.includes("Colonie perdue") || titre.includes("conquis par") || titre.includes("Vol par") || titre.includes("Invasion") || titre.includes("Attaque échouée contre") || titre.includes("Rebellion échouée"))
                $j(elt).find("td:eq(3)").children().addClass("red");
            if (titre.includes("Colonie conquise") || titre.includes("Butin chez") || titre.includes("Attaque réussie contre") || titre.includes("Rebellion réussie"))
                $j(elt).find("td:eq(3)").children().addClass("green");
        });
        return this;
    }

    /**
     * Formate l'ensemble des rapports de combat d'une conversation en BBCode prêt à copier.
     *
     * @private
     * @async
     * @param {string} idConv - Attribut `id` de la première ligne de message de la conversation.
     * @param {boolean} [hof=false] - Inclut les temps HOF calculés si `true`.
     * @param {boolean} [bonus=false] - Inclut les bonus ennemis détectés si `true`.
     * @returns {Promise<string>} Texte BBCode formaté.
     */
    async #formatMessage(idConv, hof = false, bonus = false) {
        let html = ``;
        // Parcours de chaque message de la conversation (ex. terrain, dôme et loge successifs)
        await $j("#" + idConv).parent().find("tr[id^='message_']").each(async (i, elt) => {
            let message = $j(elt).find(".message").clone(), pseudo = "", id = $j(elt).attr("id").split("_")[1];

            // Nettoyage du HTML cloné pour ne conserver que le texte brut du rapport
            message.find("br").replaceWith("\n");
            let detail = $j("div[id^='o_analyse']", message).remove();
            $j(".o_#optionMessage", message).remove();

            // Mise en évidence de l'adversaire et des troupes selon le sens du combat
            let texte = message.text();
            if (texte.includes("Vous attaquez")) {
                pseudo = texte.split("e de ")[1].split("\nTroupes")[0].split(",")[0];
                texte = texte.replace("Troupes en défense : ", "Troupes en défense : [b]");
                texte = texte.replace("Vous infligez", "[/b]Vous infligez");
            } else {
                pseudo = texte.split(" attaque")[0];
                texte = texte.replace("Troupes en attaque : ", "Troupes en attaque : [b]");
                texte = texte.replace("Troupes en défense : ", "[/b]Troupes en défense : ");
            }

            // Enrichissement BBCode du pseudo, du lieu et de l'horodatage
            texte = texte.replace(pseudo, "[player]" + pseudo + "[/player]");
            texte = texte.replace(/Terrain de Chasse/gi, "[b]Terrain de Chasse[/b]").replace(/fourmilière/gi, "[b]fourmilière[/b]").replace(/Loge Impériale/gi, "[b]Loge Impériale[/b]");
            html += "[b]" + $j(elt).find(".expe span > span").text() + "[/b] " + texte + "\n";

            // Ajout optionnel des pertes HOF et des bonus ennemis extraits du panneau d'analyse
            if (hof) html += `Perte ${await monProfilJoueur.lire('Pseudo')} : ${detail.find("#temps_hof_vous_" + id).text()}\nPerte ${pseudo} : ${detail.find("#temps_hof_ennemie_" + id).text()}\nPerte totale : ${detail.find("#temps_hof_total_" + id).text()}\n\n`;
            if (bonus) html += `${detail.find("#bonus_ennemie_" + id).text()}\n`;
        });
        return html;
    }
});
