/*
 * Boite.js
 * Hraesvelg
 **********************************************************************/

/**
 * Classe abstraite pour la creation de boite.
 *
 * @class Boite
 * @constructor
 */
Utils.register(class Boite {
    /**
     * Configuration globale par défaut des boîtes.
     * @static
     * @property CONFIG
     * @type {Object}
     */
    static CONFIG = {
        resizable: true,
        minWidth: 150,
        minHeight: 100
    };

    constructor(idBoite, titre, content = "", options = {}) {
        /**
        * id de la boite.
        *
        * @private
        * @property titre
        * @type string
        */
        this._id = idBoite;
        /**
        * titre de la boite.
        *
        * @private
        * @property titre
        * @type string
        */
        this._titre = titre;
        /**
        * Contenue html de la boite.
        *
        * @private
        * @property content
        * @type string
        */
        this._content = content;
        /**
        * Options de la boite.
        *
        * @protected
        * @property _options
        * @type Object
        */
        this._options = Object.assign({}, Boite.CONFIG, typeof options === "boolean" ? { resizable: options } : options);
    }
    /**
    * Supprime la boite.
    *
    * @method desctructor
    */
    destructor() {
        $j("#" + this._id).remove();
    }
    /**
    * Affiche la boite.
    *
    * @method afficher
    */
    async afficher() {
        let bCreate = false;
        if (!$j("#" + this._id).length) {
            $j("body").append(`<div id='${this._id}' class='o_content'><span class='o_titre'>${this._titre}</span><div id="${this._id}Close" class='o_close'><b/><b/><b/><b/></div>${this._content}</div>`);
            $j("#" + this._id)
                .css({ top: (Math.random() * 100 + 50) + "px", left: (Math.random() * 250 + 100) + "px" })
                .draggable({ handle: ".o_titre", stack: "div" });
            bCreate = true;
            if (this._options.resizable) {
                this.initResizable();
            }
        }
        $j("#" + this._id).show(EFFET[monProfilUtilisateur.parametre["boiteShow"].valeur].toLowerCase(), () => {
            $j(".o_content").css({
                "background-color": monProfilUtilisateur.parametre["couleur1"].valeur,
                "border-color": monProfilUtilisateur.parametre["couleur3"].valeur
            });
        });
        return bCreate;
    }

    /**
     * Initialise le redimensionnement multi-directionnel de la boîte sur ses 4 bords
     * et 4 angles, modifiant la forme du curseur de la souris (flèches).
     *
     * @method initResizable
     */
    initResizable() {
        const $box = $j("#" + this._id);
        if ($box.find(".o_resizer").length) return;

        const directions = ["n", "s", "e", "w", "nw", "ne", "se", "sw"];
        directions.forEach((dir) => {
            $box.append('<div class="o_resizer o_resizer_' + dir + '" data-dir="' + dir + '"></div>');
        });

        let activeDir = null;
        let startX, startY, startW, startH, startTop, startLeft;

        $box.on("mousedown", ".o_resizer", (e) => {
            e.preventDefault();
            e.stopPropagation();
            activeDir = $j(e.currentTarget).data("dir");

            const box = $box[0];
            startX = e.clientX;
            startY = e.clientY;
            startW = box.offsetWidth;
            startH = box.offsetHeight;
            startTop = box.offsetTop;
            startLeft = box.offsetLeft;

            const minW = this._options.minWidth || Boite.CONFIG.minWidth || 150;
            const minH = this._options.minHeight || Boite.CONFIG.minHeight || 100;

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

            const onUp = () => {
                activeDir = null;
                $j(document).off("mousemove", onMove).off("mouseup", onUp);
            };

            $j(document).on("mousemove", onMove).on("mouseup", onUp);
        });
    }

    /**
     * Hook appelé lors du redimensionnement de la boîte.
     * Peut être surchargé par les sous-classes.
     *
     * @method onResize
     */
    onResize() {
    }
    /**
    * Cache la boite avec un effet de slide.
    *
    * @method masquer
    * @private
    */
    masquer() {
        $j("#" + this._id).hide(EFFET[monProfilUtilisateur.parametre["boiteHide"].valeur].toLowerCase());
        return this;
    }
    /**
    * Applique le style propre à la boite.
    *
    * @method css
    */
    css() {
        $j(".o_titre").css("color", monProfilUtilisateur.parametre["couleurTitre"].valeur);
        $j(".o_content").css({
            "background-color": monProfilUtilisateur.parametre["couleur1"].valeur,
            "border-color": monProfilUtilisateur.parametre["couleur3"].valeur
        });
        $j(".o_close b:nth-child(1)").css("border-top-color", monProfilUtilisateur.parametre["couleur1"].valeur);
        $j(".o_close b:nth-child(2)").css("border-left-color", monProfilUtilisateur.parametre["couleur1"].valeur);
        $j(".o_close b:nth-child(3)").css("border-bottom-color", monProfilUtilisateur.parametre["couleur1"].valeur);
        $j(".o_close b:nth-child(4)").css("border-right-color", monProfilUtilisateur.parametre["couleur1"].valeur);
        $j(".o_close").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur).hover(
            (e) => { $j(e.currentTarget).animate({ "background-color": "#bb3333" }, 400); },
            (e) => { $j(e.currentTarget).animate({ "background-color": monProfilUtilisateur.parametre["couleur2"].valeur }, 400); }
        );
        $j(".o_tabs > .ui-widget-header").css("border-bottom-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        $j(".o_tabs .ui-widget-header .ui-tabs-anchor").css("background-color", monProfilUtilisateur.parametre["couleur2"].valeur);
        $j(".o_content .o_tabs .ui-widget-header a").unbind("mouseenter mouseleave").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
        $j(".o_content .o_tabs .ui-widget-header li:not(.ui-state-active) a").css("color", "inherit");
        let matches = monProfilUtilisateur.parametre["couleurTexte"].valeur.match(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i);
        if (matches) {
            $j(".o_content .o_tabs .ui-widget-header li:not(.ui-state-active):not(.ui-state-disabled) a").hover(
                (e) => { $j(e.currentTarget).css("color", "rgba(" + matches.slice(1).map((m) => { return parseInt(m, 16); }).concat('0.5') + ")"); },
                (e) => { $j(e.currentTarget).css("color", "inherit"); }
            );
        }
        $j(".o_content .o_tabs .ui-widget-header .ui-state-disabled a").css({ cursor: "not-allowed", "pointer-events": "all" });
        $j(".o_content p, .o_content .o_label, .o_content label, .o_content table").css("color", monProfilUtilisateur.parametre["couleurTexte"].valeur);
        return this;
    }
    /**
    * Ajoute les evenements propres à la boite.
    *
    * @method event
    */
    event() {
        $j("#" + this._id + "Close").click((e) => { this.masquer(); });
        return this;
    }
});
