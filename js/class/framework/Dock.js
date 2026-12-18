/**
 * Dock.js
 * Gère la barre d'outils globale (dock) affichée sur les pages Fourmizzz et l'ouverture de ses boîtes.
 */

/**
 * Classe pour la gestion des différents outils globaux à Fourmizzz via la barre d'outils (dock).
 *
 * @class Dock
 */
Utils.register(class Dock {
    // --- Propriétés privées ---

    /**
     * Code HTML du conteneur du dock et de ses boutons d'outils.
     * @private
     * @type {string}
     */
    #html = '';

    /**
     * Instance de la boîte du lanceur de ponte.
     * @private
     * @type {BoitePonte}
     */
    #boitePonte = null;

    /**
     * Instance de la boîte des outils pour chasseur.
     * @private
     * @type {BoiteChasse}
     */
    #boiteChasse = null;

    /**
     * Instance de la boîte du simulateur de combat.
     * @private
     * @type {BoiteCombat}
     */
    #boiteCombat = null;

    /**
     * Instance de la boîte du traceur de joueurs et d'alliances.
     * @private
     * @type {BoiteTraceur}
     */
    #boiteTraceur = null;

    /**
     * Instance de la boîte de la carte du serveur.
     * @private
     * @type {BoiteMap}
     */
    #boiteMap = null;

    /**
     * Instance de la boîte des paramètres utilisateur.
     * @private
     * @type {BoiteParametre}
     */
    #boiteParametre = null;

    /**
     * Instance de la boîte de signalement de bug.
     * @private
     * @type {BoiteSignalement}
     */
    #boiteSignalement = null;

    /**
     * Instance de la boîte de documentation intégrée.
     * @private
     * @type {BoiteDocumentation}
     */
    #boiteDocumentation = null;

    /**
     * Construit le dock en initialisant son gabarit HTML et les instances de boîtes associées.
     */
    constructor() {
        // --- Structure HTML du dock ---

        this.#html = `<div id="o_toolbarOutiiil" class="${monProfilUtilisateur.parametre["dockPosition"].valeur == "1" ? "o_toolbarBas" : "o_toolbarDroite"}" ${monProfilUtilisateur.parametre["dockVisible"].valeur == 1 ? "" : "style='display:none'"}>
            <div id="o_toolbarItem1" class="o_toolbarItem" title="Ponte"><span id="o_itemPonte" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem2" class="o_toolbarItem" title="Chasse"><span id="o_itemChasse" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem3" class="o_toolbarItem" title="Combat"><span id="o_itemCombat" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem4" class="o_toolbarItem" title="Traceur"><span id="o_itemTraceur" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem5" class="o_toolbarItem" title="Carte"><span id="o_itemMap" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem6" class="o_toolbarItem" title="Préférence"><span id="o_itemParametre" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem7" class="o_toolbarItem" title="Signaler un bug"><span id="o_itemBug" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            <div id="o_toolbarItem8" class="o_toolbarItem" title="Documentation"><span id="o_itemDoc" style="background-image: url(__IMG_SPRITE_MENU__)"/></div>
            </div>`;

        // --- Instances des boîtes rattachées au dock ---

        this.#boitePonte = new BoitePonte();
        this.#boiteChasse = new BoiteChasse();
        this.#boiteCombat = new BoiteCombat();
        this.#boiteTraceur = new BoiteTraceur();
        this.#boiteMap = new BoiteMap();
        this.#boiteParametre = new BoiteParametre();
        this.#boiteSignalement = new BoiteSignalement();
        this.#boiteDocumentation = new BoiteDocumentation();
    }

    /**
     * Injecte le dock dans la page, configure ses infobulles et attache ses événements utilisateur.
     *
     * @async
     * @returns {Promise<void>}
     */
    async afficher() {
        // --- Injection du DOM et résolution du sprite ---

        // Résout l'URL du sprite au moment du rendu (et non au chargement de constants.js) :
        // en production, le bridge peut ne pas encore avoir défini data-outiiil-base-url lors
        // de l'évaluation de constants.js, auquel cas getExtensionURL() renverrait une URL
        // vide ou relative et les boutons du dock apparaîtraient vides. La récupérer ici
        // (une fois le bridge prêt) corrige cette course sans modifier le comportement en dev.
        const SPRITE_URL = Utils.getExtensionURL("images/sprite_menu.png");
        $j("body").append(this.#html.replace(/__IMG_SPRITE_MENU__/g, SPRITE_URL));

        // --- Initialisation des infobulles selon l'ancrage du dock ---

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

        // --- Gestion de l'affichage dynamique au survol du bord de l'écran ---

        // Si le dock est configuré en mode masqué, il apparaît lorsque le curseur s'approche du bord correspondant
        if (monProfilUtilisateur.parametre["dockVisible"].valeur == "0") {
            /** @sequence Révéler ou masquer le dock au déplacement du pointeur */
            $j(document).mousemove((e) => {
                if (monProfilUtilisateur.parametre["dockPosition"].valeur == "1") { // Dock positionné en bas
                    if ($j(window).height() - e.pageY < 60)
                        $j("#o_toolbarOutiiil").slideDown(500);
                    else
                        $j("#o_toolbarOutiiil").slideUp(500);
                } else { // Dock positionné à droite
                    if ($j(window).width() - e.pageX < 60)
                        $j("#o_toolbarOutiiil").show("slide", { direction: "right" }, 500);
                    else
                        $j("#o_toolbarOutiiil").hide("slide", { direction: "right" }, 500);
                }
            });
        }

        // --- Gestion du clic sur les boutons d'outils du dock ---

        /** @sequence Ouvrir la boîte de l'outil choisi dans le dock */
        $j(".o_toolbarItem").click(async (e) => {
            // Identifie l'outil sélectionné et affiche la boîte correspondante
            switch ($j(e.currentTarget).find("span").attr("id")) {
                case "o_itemPonte":
                    await this.#boitePonte.afficher();
                    break;
                case "o_itemChasse":
                    await this.#boiteChasse.afficher();
                    break;
                case "o_itemCombat":
                    await this.#boiteCombat.afficher();
                    break;
                case "o_itemTraceur":
                    await this.#boiteTraceur.afficher();
                    break;
                case "o_itemMap":
                    await this.#boiteMap.afficher();
                    break;
                case "o_itemParametre":
                    await this.#boiteParametre.afficher();
                    break;
                case "o_itemBug":
                    await this.#boiteSignalement.afficher();
                    break;
                case "o_itemDoc":
                    await this.#boiteDocumentation.afficher();
                    break;
                default:
                    break;
            }
        });
    }
});
