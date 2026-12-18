/*
 * Chat.js
 * Page d'extension pour les chats général et d'alliance (/chat.php, /alliance.php).
 **********************************************************************/

/**
 * Classe de page pour `/chat.php` et `/alliance.php`.
 * Ajoute la couleur persistante, les smileys Outiiil, la citation des messages,
 * la conversion BBCode à l'envoi et l'auto-actualisation pour les comptes sans Compte+.
 *
 * @class Chat
 * @extends Page
 */
Utils.register(class Chat extends Page {
    /**
     * Motifs d'URL Fourmizzz ciblés par la page.
     *
     * @static
     * @type {Array<string|{href: string, search: string}>}
     */
    static URIs = ["/chat.php", { href: "/alliance.php", search: "" }];

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.plus,
        this.prototype.couleur,
        this.prototype.emoticone,
        this.prototype.afficheMessage,
        this.prototype.envoiFormulaire,
    ];

    /**
     * Identifiant du timeout courant pour l'auto-actualisation du chat (`-1` si inactif).
     *
     * @protected
     * @type {number}
     */
    _timeoutChat = -1;


    /**
     * Intercepte l'envoi du formulaire (touche Entrée et bouton Envoyer) pour appliquer la couleur et convertir les smileys.
     *
     * @returns {void}
     */
    envoiFormulaire() {
        /** @sequence Envoyer le message du chat avec la touche Entrée */
        $j("#message").on("keypress", (e) => {
            let code = e.keyCode || e.which;
            if (code == 13)
                this.#parserMessage();
        });
        /** @sequence Envoyer le message du chat via le bouton Envoyer */
        $j("input[name='Envoyer']").click((e) => { this.#parserMessage(); });
    }

    /**
     * Ajoute un lien « citer » sur les messages existants et observe les nouveaux messages insérés dynamiquement.
     *
     * @returns {Chat} Instance courante.
     */
    afficheMessage() {
        // Insertion du lien de citation juste avant le troisième « : » (fin de l'en-tête date/pseudo)
        $j("#anciensMessages p, #nouveauxMessages p").each((i, elt) => {
            $j(elt).html((i, html) => {
                let nth = 0;
                return html.replace(/:/g, (match, j) => {
                    nth++;
                    return nth == 3 ? ` <span id="o_cite${$j(elt).attr("id")}" class="reduce souligne cursor">citer</span> :` : match;
                });
            });
        });
        /** @sequence Citer un message du chat dans le champ de saisie */
        $j("span[id^='o_cite']").click((e) => {
            let texte = this.#citerMessage(e);
            texte.length && $j("#message").val(`[i]${texte}[/i] // `).focus();
        });
        // Observation des nouveaux messages ajoutés via AJAX afin d'y injecter également le lien « citer »
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        let element = $j(node);
                        if (element.is("p") && !element.hasClass("o_parsed")) {
                            element.addClass("o_parsed");
                            element.html((i, html) => {
                                let nth = 0;
                                return html.replace(/:/g, (match, i) => {
                                    nth++;
                                    return nth == 3 ? ` <span id="o_cite${element.attr("id")}" class="reduce souligne cursor">citer</span> :` : match;
                                });
                            });
                            /** @sequence Citer un nouveau message du chat dans le champ de saisie */
                            $j(`#o_cite${element.attr("id")}`).click((e) => {
                                let texte = this.#citerMessage(e);
                                texte.length && $j("#message").val(`[i]${texte}[/i] // `).focus();
                            });
                        }
                    }
                });
            });
        });
        // Attachement de l'observateur aux conteneurs directs de messages
        const observerConfig = { childList: true, subtree: false };
        const nouveauxMessages = document.getElementById("nouveauxMessages");
        const anciensMessages = document.getElementById("anciensMessages");
        if (nouveauxMessages) observer.observe(nouveauxMessages, observerConfig);
        if (anciensMessages) observer.observe(anciensMessages, observerConfig);
        return this;
    }

    /**
     * Récupère les nouveaux messages du chat courant (alliance ou général) via AJAX.
     *
     * @private
     * @returns {JQuery.jqXHR} Requête AJAX de rafraîchissement du chat.
     */
    #getMessage() {
        return $j.ajax({ url: "https://" + Utils.serveur + ".fourmizzz.fr/appelAjax.php", data: "actualiserChat=" + ($j(".titre:first").text().includes("Alliance") ? "alliance" : "general") });
    }

    /**
     * Ajoute les fonctionnalités de substitution Compte+ : auto-actualisation, barre BBCode et smileys étendus.
     *
     * @returns {void}
     */
    plus() {
        if (Utils.comptePlus) return
        // Case à cocher d'auto-actualisation périodique du chat
        $j("#actualiser").after(" --- <label><input id='o_autoActualiser' type='checkbox' name='autoActualiser'/>auto</label> ");
        /** @sequence Activer ou désactiver l'auto-actualisation du chat */
        $j("#o_autoActualiser").change(() => {
            if ($j("#o_autoActualiser").prop("checked"))
                this.#actualiserMessage();
            else
                clearTimeout(this._timeoutChat);
        });
        // Ajout des boutons de mise en forme BBCode et application du thème du joueur
        $j("#formulaireChat").append(`<div class='o_group_bouton o_group_bouton_chat'><span id='o_msgUp' class='option_gestion'>aA</span><span id='o_msgDown' class='option_gestion'>Aa</span></div>
            <div class='o_group_bouton o_group_bouton_chat'><span id='o_msgB' class='option_gestion gras' onclick="miseEnForme('message','gras');">B</span><span id='o_msgI' class='option_gestion' onclick="miseEnForme('message','italic');"><em>I</em></span><span id='o_msgU' class='option_gestion' onclick="miseEnForme('message','souligne');" style='text-decoration:underline'>U</span></div>
            <div class='o_group_bouton o_group_bouton_chat'><span id='o_msgImg' class='option_gestion' onclick="miseEnForme('message','img');"><img height='12' src='images/BBCode/picture.png' title='Image' /></span><span id='o_msgLink' class='option_gestion' class='btn' onclick="miseEnForme('message','url');"><img height='12' src='images/BBCode/link.png' title='Lien' /></span><span id='o_msgPlay' class='option_gestion' onclick="miseEnForme('message','player');"><img height='12' src='images/BBCode/membre.gif' title='Pseudo'/></span><span id='o_msgAlly' class='option_gestion' onclick="miseEnForme('message','ally');"><img height='12' src='images/BBCode/groupe.gif' title='Alliance'/></span></div>`);
        $j(".o_group_bouton span").css("background-color", monProfilJoueur.couleur1);

        /** @sequence Mettre le message en taille augmentée */
        $j("#o_msgUp").click((e) => {
            e.preventDefault();
            $j("#message").val("[size=4]" + $j("#message").val() + "[/size]");
            $j("#message")[0].selectionStart += 8;
            $j("#message")[0].selectionEnd -= 7;
            $j("#message").focus();
        });
        /** @sequence Mettre le message en taille réduite */
        $j("#o_msgDown").click((e) => {
            e.preventDefault();
            $j("#message").val("[size=2]" + $j("#message").val() + "[/size]");
            $j("#message")[0].selectionStart += 8;
            $j("#message")[0].selectionEnd -= 7;
            $j("#message").focus();
        });
        /** @sequence Neutraliser le rechargement des boutons de mise en forme natifs */
        $j("#o_msgB, #o_msgI, #o_msgU, #o_msgImg, #o_msgLink, #o_msgPlay, #o_msgAlly").click((e) => { e.preventDefault(); });
        // Remplissage des pages supplémentaires de smileys
        $j("#listeSmiley20").html(LISTESMILEY1);
        $j("#listeSmiley30").html(LISTESMILEY2);
        $j("#listeSmiley40").html(LISTESMILEY3);
        $j("#listeSmiley50").html(LISTESMILEY4);
        $j("#listeSmiley60").html(LISTESMILEY5);
        $j("#listeSmiley70").html(LISTESMILEY6);
    }

    /**
     * Actualise le chat toutes les 5 secondes jusqu'à épuisement du nombre de tours autorisé.
     *
     * @private
     * @param {number} [nbTour=40] - Nombre maximal de cycles d'actualisation restants.
     * @returns {Chat} Instance courante.
     */
    #actualiserMessage(nbTour = 40) {
        if (nbTour) {
            this.#getMessage().then((data) => {
                $j("#anciensMessages").prepend($j('#nouveauxMessages').html());
                $j("#nouveauxMessages").html(data.message);
                $j("#NonLuMess").html(data.NonLuMess);
                $j("#NonLuRapComb").html(data.NonLuRapComb);
                $j("#NonLuRapChass").html(data.NonLuRapChass);
            }, (jqXHR, textStatus, errorThrown) => {
                $j.toast({ ...TOAST_ERROR, text: "Mise à jour des messages impossible." });
            });
            this._timeoutChat = setTimeout(() => { this.#actualiserMessage(--nbTour); }, 5000);
        } else
            $j("#o_autoActualiser").prop("checked", false);
        return this;
    }

    /**
     * Extrait le texte citable d'un message en retirant les balises `<span>` (date, bouton citer) et en tronquant à 80 caractères.
     *
     * @private
     * @param {JQuery.ClickEvent} e - Événement de clic sur le lien « citer ».
     * @returns {string} Texte du message prêt à être cité.
     */
    #citerMessage(e) {
        let clone = $j(e.currentTarget).parent().clone();
        $j("span", clone).remove();
        let texte = clone.text();
        if (texte.length > 80) texte = texte.substring(0, 80) + "...";
        return texte;
    }

    /**
     * Entoure le message de la balise de couleur choisie et convertit les raccourcis `{outiiilN}` en BBCode `[img]`.
     *
     * @private
     * @returns {Chat} Instance courante.
     */
    #parserMessage() {
        let color = $j("#inputCouleur").val();
        if (color != "000000" && color != "0000000")
            $j("#message").val("[color=#" + color + "]" + $j("#message").val() + "[/color]");
        $j("#message").val($j("#message").val().replace(/\{outiiil([1-9]|1[0-9]|2[0-6])\}/g, "[img]http://outiiil.fr/images/outiiil/$1.gif[/img]"));
        return this;
    }

    /**
     * Remplace le sélecteur de couleur natif par un `<input type="color">` synchronisé avec le profil utilisateur.
     *
     * @returns {void}
     */
    couleur() {
        $j("#inputCouleur").val(monProfilUtilisateur.parametre["couleurChat"].valeur.substring(1));
        $j("#boutonCouleur").remove();
        $j("#smileySuivant0").after(`<span><input id='color' type='color' name='couleur' value='${monProfilUtilisateur.parametre["couleurChat"].valeur}'/></span>`);
        /** @sequence Choisir la couleur des messages du chat et la sauvegarder */
        $j("#color").change((e) => {
            let color = e.currentTarget.value;
            $j("#inputCouleur").val(color.substring(1));
            monProfilUtilisateur.parametre["couleurChat"].valeur = color;
            monProfilUtilisateur.parametre["couleurChat"].sauvegarde();
        });
    }

    /**
     * Ajoute la page de smileys Outiiil et remplace les flèches de navigation entre pages de smileys.
     *
     * @returns {void}
     */
    emoticone() {
        // Génération de la palette de smileys Outiiil (indices 1 à 26)
        let ligne = `<div id='listeSmiley80' style='display:none'>`;
        for (let i = 0; ++i < 27; ligne += `<img id='smiley_${i}' src='http://outiiil.fr/images/outiiil/${i}.gif'>`);
        $j("#tousLesSmiley0").append(ligne + `</div>`);
        /** @sequence Insérer un smiley Outiiil dans le message */
        $j("img[id^=smiley_]").click((e) => { $j("#message").val($j("#message").val() + "{outiiil" + $j(e.currentTarget).attr("id").slice(7) + "}"); });
        // Remplacement de la flèche précédente pour boucler entre les pages de smileys
        $j("#smileyPrecedent0").replaceWith(() => { return `<span id="smileyPrecedent0"><img title='Précédent' class='cursor' src='images/bouton/fleche-champs-gauche.gif'/></span>`; });
        /** @sequence Afficher la page précédente de smileys */
        $j("#smileyPrecedent0").click((e) => {
            let div = $j("#tousLesSmiley0 > div:visible");
            div.hide();
            div.is(':first-child') ? $j("#tousLesSmiley0 div:last").show() : div.prev().show();
        });
        // Remplacement de la flèche suivante pour boucler entre les pages de smileys
        $j("#smileySuivant0").replaceWith(() => { return `<span id="smileySuivant0"><img title='Suivant' class='cursor' src='images/bouton/fleche-champs-droite.gif'/></span>`; });
        /** @sequence Afficher la page suivante de smileys */
        $j("#smileySuivant0").click((e) => {
            let div = $j("#tousLesSmiley0 > div:visible");
            div.hide();
            div.is(':last-child') ? $j("#tousLesSmiley0 div:first").show() : div.next().show();
        });
    }
})


