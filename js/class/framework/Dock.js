/**
* Classe pour la gestion des différents outils globals à fourmizzz.
*
* @class Dock
* @constructor
* @extends Boite
*/
Utils.register(class Dock {
    constructor() {
        /**
        *
        */
        this._html = `<div id="o_toolbarOutiiil" class="${monProfilUtilisateur.parametre["dockPosition"].valeur == "1" ? "o_toolbarBas" : "o_toolbarDroite"}" ${monProfilUtilisateur.parametre["dockVisible"].valeur == 1 ? "" : "style='display:none'"}>
            <div id="o_toolbarItem1" class="o_toolbarItem" title="Ponte"><span id="o_itemPonte" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem2" class="o_toolbarItem" title="Chasse"><span id="o_itemChasse" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem3" class="o_toolbarItem" title="Combat"><span id="o_itemCombat" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem4" class="o_toolbarItem" title="Traceur"><span id="o_itemTraceur" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem5" class="o_toolbarItem" title="Carte"><span id="o_itemMap" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem6" class="o_toolbarItem" title="Préférence"><span id="o_itemParametre" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem7" class="o_toolbarItem" title="Signaler un bug"><span id="o_itemBug" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem8" class="o_toolbarItem" title="Documentation"><span id="o_itemDoc" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            </div>`;
        /**
        *
        */
        this._boitePonte = new BoitePonte();
        /**
        *
        */
        this._boiteChasse = new BoiteChasse();
        /**
        *
        */
        this._boiteCombat = new BoiteCombat();
        /**
        *
        */
        this._boiteTraceur = new BoiteTraceur();
        /**
        *
        */
        this._boiteMap = new BoiteMap();
        /**
        *
        */
        this._boiteParametre = new BoiteParametre();
        /**
        *
        */
        this._boiteSignalement = new BoiteSignalement();
        /**
         *
         */
        this._boiteDocumentation = new BoiteDocumentation();
    }
    /**
    * Affiche la boite.
    *
    * @method afficher
    */
    async afficher() {
        // Resolve the sprite URL at render time (not at constants.js load time):
        // in production the bridge may not have set data-outiiil-base-url yet when
        // constants.js is evaluated, so getExtensionURL() would return an empty/relative
        // URL and the dock buttons would show as blank. Fetching it here (after the
        // bridge is ready) fixes the race without changing dev behaviour.
        const SPRITE_URL = Utils.getExtensionURL("images/sprite_menu.png");
        $j("body").append(this._html.replace(/__IMG_SPRITE_MENU__/g, SPRITE_URL));
        $j(".o_toolbarDroite .o_toolbarItem").tooltip({
            tooltipClass: "warning-tooltip",
            content: function () { return $j(this).prop("title"); },
            position: { my: "left+10 center", at: "right center" },
            hide: { effect: "fade", duration: 10 }
        });
        $j(".o_toolbarBas .o_toolbarItem").tooltip({
            tooltipClass: "warning-tooltip",
            content: function () { return $j(this).prop("title"); },
            position: { my: "center top", at: "center bottom+10" },
            hide: { effect: "fade", duration: 10 }
        });
        // selon la pref on cache l'element
        if (monProfilUtilisateur.parametre["dockVisible"].valeur == "0") {
            $j(document).mousemove((e) => {
                if (monProfilUtilisateur.parametre["dockPosition"].valeur == "1") { // boite en bas
                    if ($j(window).height() - e.pageY < 60)
                        $j("#o_toolbarOutiiil").slideDown(500);
                    else
                        $j("#o_toolbarOutiiil").slideUp(500);
                } else { // boite à droite
                    if ($j(window).width() - e.pageX < 60)
                        $j("#o_toolbarOutiiil").show("slide", { direction: "right" }, 500);
                    else
                        $j("#o_toolbarOutiiil").hide("slide", { direction: "right" }, 500);
                }
            });
        }
        // evenement sur le clic d'un item de la boite d'outil
        $j(".o_toolbarItem").click(async (e) => {
            // affichage de la boite
            switch ($j(e.currentTarget).find("span").attr("id")) {
                case "o_itemPonte":
                    await this._boitePonte.afficher();
                    break;
                case "o_itemChasse":
                    await this._boiteChasse.afficher();
                    break;
                case "o_itemCombat":
                    await this._boiteCombat.afficher();
                    break;
                case "o_itemTraceur":
                    await this._boiteTraceur.afficher();
                    break;
                case "o_itemMap":
                    await this._boiteMap.afficher();
                    break;
                case "o_itemParametre":
                    await this._boiteParametre.afficher();
                    break;
                case "o_itemBug":
                    await this._boiteSignalement.afficher();
                    break;
                case "o_itemDoc":
                    await this._boiteDocumentation.afficher();
                    break;
                default:
                    break;
            }
        });
    }
});
