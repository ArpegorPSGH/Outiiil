// Boite.js - Classe mère de gestion des fenêtres modales/flottantes (boîtes) de l'interface Outiiil.

/**
 * Classe abstraite pour la création, l'affichage, le redimensionnement et le style d'une boîte.
 *
 * @class Boite
 */
Utils.register(class Boite {
    /**
     * Configuration globale par défaut des boîtes.
     *
     * @static
     * @type {Object}
     */
    static CONFIG = {
        resizable: true,
        minWidth: 150,
        minHeight: 100
    };

    /**
     * Crée une instance de boîte.
     *
     * @param {string} idBoite - Identifiant DOM unique de la boîte.
     * @param {string} titre - Titre affiché dans la barre de titre de la boîte.
     * @param {string} [content=""] - Contenu HTML initial de la boîte.
     * @param {Object|boolean} [options={}] - Options de configuration (ou booléen pour `resizable` par rétrocompatibilité).
     */
    constructor(idBoite, titre, content = "", options = {}) {
        /**
         * Identifiant DOM de la boîte.
         *
         * @protected
         * @type {string}
         */
        this._id = idBoite;

        /**
         * Titre de la boîte.
         *
         * @protected
         * @type {string}
         */
        this._titre = titre;

        /**
         * Contenu HTML de la boîte.
         *
         * @protected
         * @type {string}
         */
        this._content = content;

        /**
         * Options effectives de la boîte (fusion des valeurs par défaut et des options passées).
         * Un booléen est converti en `{ resizable: options }` pour conserver la compatibilité avec l'ancienne signature.
         *
         * @protected
         * @type {Object}
         */
        this._options = Object.assign({}, Boite.CONFIG, typeof options === "boolean" ? { resizable: options } : options);
    }

    // --- Cycle de vie DOM ---

    /**
     * Supprime la boîte du DOM.
     *
     * @returns {void}
     */
    destructor() {
        $j("#" + this._id).remove();
    }

    /**
     * Affiche la boîte dans la page en la créant dans le DOM lors du premier appel.
     *
     * @async
     * @returns {Promise<boolean>} True si la boîte vient d'être créée dans le DOM, false si elle existait déjà.
     */
    async afficher() {
        let estCree = false;

        // Création et positionnement initial uniquement si la boîte n'est pas encore présente dans le DOM
        if (!$j("#" + this._id).length) {
            $j("body").append(`<div id='${this._id}' class='o_content'><span class='o_titre'>${this._titre}</span><div id="${this._id}Close" class='o_close'><b/><b/><b/><b/></div>${this._content}</div>`);
            $j("#" + this._id)
                .css({ top: (Math.random() * 100 + 50) + "px", left: (Math.random() * 250 + 100) + "px" })
                .draggable({ handle: ".o_titre", stack: "div" });
            estCree = true;
            if (this._options.resizable) {
                this.initResizable();
            }
        }

        // Affichage avec l'effet utilisateur et réapplication des couleurs de fond/bordure
        $j("#" + this._id).show(EFFET[monProfilUtilisateur.parametre["boiteShow"].valeur].toLowerCase(), () => {
            $j(".o_content").css({
                "background-color": monProfilUtilisateur.parametre["couleur1"].valeur,
                "border-color": monProfilUtilisateur.parametre["couleur3"].valeur
            });
        });

        return estCree;
    }

    /**
     * Cache la boîte avec l'effet configuré dans le profil utilisateur.
     *
     * @returns {Boite} L'instance courante pour le chaînage.
     */
    masquer() {
        $j("#" + this._id).hide(EFFET[monProfilUtilisateur.parametre["boiteHide"].valeur].toLowerCase());
        return this;
    }

    // --- Redimensionnement ---

    /**
     * Initialise le redimensionnement multi-directionnel de la boîte sur ses 4 bords
     * et 4 angles, modifiant la forme du curseur de la souris (flèches).
     *
     * @returns {void}
     */
    initResizable() {
        const $box = $j("#" + this._id);
        if ($box.find(".o_resizer").length) return;

        // Injection des 8 poignées directionnelles (4 bords + 4 coins)
        const directions = ["n", "s", "e", "w", "nw", "ne", "se", "sw"];
        directions.forEach((dir) => {
            $box.append('<div class="o_resizer o_resizer_' + dir + '" data-dir="' + dir + '"></div>');
        });

        let activeDir = null;
        let startX, startY, startW, startH, startTop, startLeft;

        /** @sequence Commencer le redimensionnement d'une boîte en saisissant une poignée */
        $box.on("mousedown", ".o_resizer", (e) => {
            e.preventDefault();
            e.stopPropagation();
            activeDir = $j(e.currentTarget).data("dir");

            // Mémorisation des dimensions et coordonnées d'origine au début du glissement
            const box = $box[0];
            startX = e.clientX;
            startY = e.clientY;
            startW = box.offsetWidth;
            startH = box.offsetHeight;
            startTop = box.offsetTop;
            startLeft = box.offsetLeft;

            const minW = this._options.minWidth || Boite.CONFIG.minWidth || 150;
            const minH = this._options.minHeight || Boite.CONFIG.minHeight || 100;

            // Calcul des nouvelles dimensions bornées aux minimums lors du déplacement
            const onMove = (ev) => {
                if (!activeDir) return;
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                let newW = startW;
                let newH = startH;
                let newTop = startTop;
                let newLeft = startLeft;

                if (activeDir.indexOf("e") !== -1) {
                    newW = Math.max(minW, startW + dx);
                }
                if (activeDir.indexOf("s") !== -1) {
                    newH = Math.max(minH, startH + dy);
                }
                // Pour les bords ouest et nord, la position est ajustée afin de conserver le bord opposé fixe
                if (activeDir.indexOf("w") !== -1) {
                    newW = Math.max(minW, startW - dx);
                    newLeft = startLeft + (startW - newW);
                }
                if (activeDir.indexOf("n") !== -1) {
                    newH = Math.max(minH, startH - dy);
                    newTop = startTop + (startH - newH);
                }

                $box.css({
                    width: newW + "px",
                    height: newH + "px",
                    top: newTop + "px",
                    left: newLeft + "px"
                });

                this.onResize();
                $j(window).trigger("resize");
            };

            // Nettoyage des écouteurs globaux à la fin du redimensionnement
            const onUp = () => {
                activeDir = null;
                $j(document).off("mousemove", onMove).off("mouseup", onUp);
            };

            /** @sequence Suivre le pointeur puis terminer le redimensionnement de la boîte */
            $j(document).on("mousemove", onMove).on("mouseup", onUp);
        });
    }

    /**
     * Hook appelé lors du redimensionnement de la boîte.
     * Peut être surchargé par les sous-classes.
     *
     * @returns {void}
     */
    onResize() {
    }

    // --- Style et événements ---

    /**
     * Applique le style propre à la boîte à partir des couleurs du profil utilisateur.
     *
     * @returns {Boite} L'instance courante pour le chaînage.
     */
    css() {
        // Couleurs principales du titre, du fond et des bordures
        $j(".o_titre").css("color", monProfilUtilisateur.parametre["couleurTitre"].valeur);
        $j(".o_content").css({
            "background-color": monProfilUtilisateur.parametre["couleur1"].valeur,
            "border-color": monProfilUtilisateur.parametre["couleur3"].valeur
        });

        // Style de la croix de fermeture (bordures internes et animation au survol)
        $j(".o_close b:nth-child(1)").css("border-top-color", monProfilUtilisateur.parametre["couleur1"].valeur);
        $j(".o_close b:nth-child(2)").css("border-left-color", monProfilUtilisateur.parametre["couleur1"].valeur);
        $j(".o_close b:nth-child(3)").css("border-bottom-color", monProfilUtilisateur.parametre["couleur1"].valeur);
        $j(".o_close b:nth-child(4)").css("border-right-color", monProfilUtilisateur.parametre["couleur1"].valeur);
        $j(".o_close").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur).hover(
            (e) => { $j(e.currentTarget).animate({ "background-color": "#bb3333" }, 400); },
            (e) => { $j(e.currentTarget).animate({ "background-color": monProfilUtilisateur.parametre["couleur2"].valeur }, 400); }
        );

        // Style des onglets jQuery UI et calcul de la couleur translucide au survol des onglets inactifs
        $j(".o_tabs > .ui-widget-header").css("border-bottom-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        $j(".o_tabs .ui-widget-header .ui-tabs-anchor").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        $j(".o_content .o_tabs .ui-widget-header a").unbind("mouseenter mouseleave").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
        $j(".o_content .o_tabs .ui-widget-header li:not(.ui-state-active) a").css("color", "inherit");
        // Conversion de la couleur hexadécimale en RGBA (opacité 0.5) pour distinguer visuellement l'onglet survolé
        let matches = monProfilUtilisateur.parametre["couleurTexte"].valeur.match(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i);
        if (matches) {
            $j(".o_content .o_tabs .ui-widget-header li:not(.ui-state-active):not(.ui-state-disabled) a").hover(
                (e) => { $j(e.currentTarget).css("color", "rgba(" + matches.slice(1).map((m) => { return parseInt(m, 16); }).concat('0.5') + ")"); },
                (e) => { $j(e.currentTarget).css("color", "inherit"); }
            );
        }
        $j(".o_content .o_tabs .ui-widget-header .ui-state-disabled a").css({ cursor: "not-allowed", "pointer-events": "all" });

        // Couleur du texte des paragraphes, libellés et tableaux contenus
        $j(".o_content p, .o_content .o_label, .o_content label, .o_content table").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
        return this;
    }

    /**
     * Ajoute les événements propres à la boîte.
     *
     * @returns {Boite} L'instance courante pour le chaînage.
     */
    event() {
        /** @sequence Fermer une boîte via la croix */
        $j("#" + this._id + "Close").click(() => { this.masquer(); });
        return this;
    }
});
