/*
 * Documentation.js
 * Boîte du dock permettant de consulter la documentation intégrée au bundle
 * et d'ouvrir les références techniques (doc auto MkDocs ou dépôt GitHub).
 * Hraesvelg
 **********************************************************************/

/**
 * URL de repli de la documentation technique auto-générée (MkDocs) servie par GitHub Pages.
 * Utilisée pour ouvrir dans un nouvel onglet navigateur tout lien qui n'est pas un autre
 * guide du bundle lorsque la globale `window.OUTIIIL_DOC_BASE_URL` (injectée par `build_bundle.py`)
 * est absente.
 *
 * @const
 * @type {string}
 */
const OUTIIIL_DOC_PAGES_FALLBACK_URL = 'https://arpegorpsgh.github.io/Outiiil/doc/';

/**
 * URL locale de la documentation technique (MkDocs) servie par `scripts/serve_doc.py`.
 * En mode développement (`DEV_MODE = true`), les liens hors bundle pointent vers cette URL
 * locale (et non vers GitHub Pages). Le port par défaut de `serve_doc.py` est 8765.
 *
 * @const
 * @type {string}
 */
const OUTIIIL_DOC_LOCAL_DEV_URL = 'http://127.0.0.1:8765/';

/**
 * Base GitHub du dépôt (branche `dev`), utilisée pour les liens vers des fichiers ou dossiers
 * qui ne possèdent pas de page dédiée dans la documentation auto-générée (ex. scripts, JSON, dossiers).
 *
 * @const
 * @type {string}
 */
const OUTIIIL_REPO_GITHUB_BASE_URL = 'https://github.com/ArpegorPSGH/Outiiil/';

/**
 * Boîte du dock permettant de consulter la documentation intégrée au bundle
 * (versionnée avec le runtime, listée dans `version.json` sous la clé `"docs"`).
 *
 * Chaque fichier de documentation donne lieu à un onglet (titre = title du fichier).
 * Le Markdown est rendu côté client via la lib `marked` et s'accompagne d'un plan
 * (table des matières) en arbre repliable : seuls les titres h2 sont visibles par
 * défaut, les niveaux inférieurs (h3, h4…) se développent via un chevron à gauche
 * de chaque titre. Le plan est placé dans une colonne à gauche du contenu et peut
 * être masqué/affiché via une poignée verticale sur son bord droit.
 *
 * En mode développement, le contenu est résolu par le background via le pont RPC
 * (`postMessage`) car le runtime, injecté dans le monde MAIN de fourmizzz.fr, est
 * soumis au CSP/CORS de la page et ne peut pas `fetch()` l'extension directement.
 *
 * @class BoiteDocumentation
 * @extends Boite
 */
Utils.register(class BoiteDocumentation extends Boite {
    /**
     * Liste des documents `{file, title}` issue du manifeste ou de la découverte dev.
     *
     * @private
     * @type {?Array<Object>}
     */
    #docs = null;

    /**
     * Cache du texte brut des documents déjà chargés (`file -> texte`).
     *
     * @private
     * @type {Map<string, string>}
     */
    #cache = new Map();

    /**
     * Ensemble des index d'onglets déjà rendus afin d'éviter un double rendu.
     *
     * @private
     * @type {Set<number>}
     */
    #rendered = new Set();

    /**
     * Indique si le composant jQuery UI Tabs a déjà été initialisé.
     *
     * @private
     * @type {boolean}
     */
    #tabsReady = false;

    /**
     * Initialise la boîte Documentation avec son conteneur d'onglets et ses dimensions minimales.
     */
    constructor() {
        const content = `<div id="o_tabsDoc" class="o_tabs">
            <ul class="o_docTabsNav"></ul>
        </div>`;
        super("o_boiteDocumentation", "Documentation", content, { minWidth: 450, minHeight: 300 });
    }

    // --- Cycle de vie de la boîte ---

    /**
     * Affiche la boîte. À la première création, dimensionne la fenêtre, charge la liste
     * des documents et construit les onglets.
     *
     * @async
     * @override
     * @returns {Promise<BoiteDocumentation>} Instance courante pour le chaînage.
     */
    async afficher() {
        const bCreate = await super.afficher();
        if (bCreate) {
            const vw = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
            const vh = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
            const initW = Math.min(1100, Math.max(750, Math.floor(vw * 0.75)));
            const initH = Math.min(750, Math.max(500, Math.floor(vh * 0.70)));
            const initTop = 30;
            const initLeft = Math.max(60, Math.floor((vw - initW) / 2 + 100));

            $j("#o_boiteDocumentation").css({
                width: initW + "px",
                height: initH + "px",
                top: initTop + "px",
                left: initLeft + "px"
            });

            await this.#loadList();
        }
        await this.css().event();
        return this;
    }

    /**
     * Applique le style propre à la boîte (thème utilisateur sur le plan et les contenus Markdown).
     *
     * @override
     * @returns {BoiteDocumentation} Instance courante pour le chaînage.
     */
    css() {
        super.css();
        const couleurTexte = monProfilUtilisateur.parametre["couleurTexte"].valeur;
        const couleur2 = monProfilUtilisateur.parametre["couleur2"].valeur;
        const couleur1 = monProfilUtilisateur.parametre["couleur1"].valeur;

        $j("#o_boiteDocumentation .o_docToc").css({
            "background-color": couleur1,
            "color": couleurTexte
        });
        $j("#o_boiteDocumentation .o_docTocHandle").css({
            "background-color": couleur2,
            "color": couleurTexte
        });
        $j("#o_boiteDocumentation .o_docTocHandleChevron, #o_boiteDocumentation .o_docTocChevron").css("color", couleurTexte);
        $j("#o_boiteDocumentation .o_docTocItemHeader a, #o_boiteDocumentation .o_docContent a").css("color", couleurTexte);
        $j("#o_boiteDocumentation .o_docContent h1, #o_boiteDocumentation .o_docContent h2, " +
            "#o_boiteDocumentation .o_docContent h3, #o_boiteDocumentation .o_docContent h4, " +
            "#o_boiteDocumentation .o_docContent h5, #o_boiteDocumentation .o_docContent h6").css("color", couleurTexte);
        $j("#o_boiteDocumentation .o_docContent p, #o_boiteDocumentation .o_docContent li, " +
            "#o_boiteDocumentation .o_docContent td, #o_boiteDocumentation .o_docContent th, " +
            "#o_boiteDocumentation .o_docContent code, #o_boiteDocumentation .o_docContent blockquote, " +
            "#o_boiteDocumentation .o_docToc").css("color", couleurTexte);
        return this;
    }

    /**
     * Attache les événements propres à la boîte (repli du plan, arbre TOC, ancres et redimensionnement).
     *
     * @override
     * @returns {BoiteDocumentation} Instance courante pour le chaînage.
     */
    event() {
        super.event();

        /** @sequence Afficher ou masquer la colonne du plan de lecture */
        $j("#o_tabsDoc").off("click", ".o_docTocHandle").on("click", ".o_docTocHandle", (e) => {
            e.preventDefault();
            const $handle = $j(e.currentTarget);
            const $inner = $handle.closest(".o_docInner");
            const hide = !$inner.hasClass("o_docTocHidden");
            $inner.toggleClass("o_docTocHidden", hide);
            $handle.find(".o_docTocHandleChevron").text(hide ? ">" : "<");
            $handle.attr("title", hide ? "Afficher le plan" : "Masquer le plan");
            this.#updateTocWidth();
        });

        /** @sequence Déplier ou replier un sous-niveau de titres dans le plan */
        $j("#o_tabsDoc").off("click", ".o_docTocChevron").on("click", ".o_docTocChevron", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const $chevron = $j(e.currentTarget);
            if ($chevron.hasClass("o_docTocChevronPlaceholder")) return;
            $chevron.closest(".o_docTocItem").toggleClass("open");
            this.#updateTocWidth();
        });

        /** @sequence Naviguer vers une section du document depuis le plan */
        $j("#o_tabsDoc").off("click", ".o_docTocLink").on("click", ".o_docTocLink", (e) => {
            const href = $j(e.currentTarget).attr("href");
            if (href && href.indexOf("#") === 0) {
                e.preventDefault();
                const id = href.substring(1);
                const $target = $j("#o_tabsDoc .o_docContent [id='" + id + "']");
                if ($target.length) {
                    $target[0].scrollIntoView({ behavior: "smooth", block: "start" });
                }
            }
        });

        // Recalcul de la largeur du plan lors du redimensionnement de la fenêtre
        /** @sequence Recalculer la largeur du plan de lecture au redimensionnement de la fenêtre */
        $j(window).off("resize.o_doc").on("resize.o_doc", () => {
            this.#updateTocWidth();
        });
        return this;
    }

    /**
     * Callback déclenché lors du redimensionnement de la boîte pour réajuster le plan.
     *
     * @override
     */
    onResize() {
        this.#updateTocWidth();
    }

    // --- Mise en page du plan et chargement des onglets ---

    /**
     * Ajuste la largeur de la colonne du plan : conserve un pourcentage fixe (28%) de la
     * largeur totale de la boîte, plafonné à la largeur de la plus longue ligne de titre visible.
     *
     * @private
     * @param {jQuery} [panel] - Panneau d'onglet ciblé (par défaut le panneau visible).
     */
    #updateTocWidth(panel) {
        const $panel = panel || $j("#o_tabsDoc .o_docPanel:visible");
        if (!$panel.length) return;
        const $wrapper = $panel.find(".o_docTocWrapper");
        if (!$wrapper.length || $wrapper.closest(".o_docInner").hasClass("o_docTocHidden")) return;

        const $box = $j("#o_boiteDocumentation");
        const boxWidth = $box.outerWidth() || 800;
        const targetWidth = boxWidth * 0.28;

        // Mesure sans retour à la ligne de la plus longue entrée de plan visible
        let maxTitleWidth = 0;
        $panel.find(".o_docTocItemHeader:visible").each((_, header) => {
            const $link = $j(header).find(".o_docTocLink");
            const oldWS = $link.css("white-space");
            $link.css("white-space", "nowrap");
            const width = header.scrollWidth + 24;
            $link.css("white-space", oldWS);
            if (width > maxTitleWidth) maxTitleWidth = width;
        });

        if (maxTitleWidth > 0) {
            const finalWidth = Math.min(targetWidth, maxTitleWidth);
            $wrapper.css("width", Math.max(120, finalWidth) + "px");
        } else {
            $wrapper.css("width", targetWidth + "px");
        }
    }

    /**
     * Récupère la liste des documents en mode dev (découverte dynamique via le background)
     * ou en mode prod (manifeste embarqué dans le bundle), puis construit les onglets.
     *
     * @async
     * @private
     * @returns {Promise<void>}
     */
    async #loadList() {
        const devModeAttr = document.documentElement.getAttribute('data-outiiil-dev-mode');
        const devModeReadyVal = (window.browserAPI && window.browserAPI._devModeReady)
            ? await window.browserAPI._devModeReady
            : false;
        const devMode = devModeAttr === 'true' ||
            (window.browserAPI && window.browserAPI._isDevMode === true) ||
            devModeReadyVal === true;

        let docs = [];
        if (devMode) {
            // Mode dev : découverte dynamique des fichiers locaux via le background
            docs = await this.#fetchDocListFromBackground();
        } else {
            // Mode prod : utilisation directe de la liste embarquée dans le bundle (OUTIIIL_DOC_MANIFEST)
            docs = window.OUTIIIL_DOC_MANIFEST || [];
        }

        this.#docs = Array.isArray(docs) ? docs : [];
        this.#buildTabs();
    }

    /**
     * Construit les onglets jQuery UI (un par document) et déclenche le rendu du premier.
     *
     * @private
     */
    #buildTabs() {
        const nav = $j("#o_tabsDoc > ul.o_docTabsNav");
        nav.empty();
        $j("#o_tabsDoc > .o_docPanel").remove();

        const pageUrl = window.location.href.split("#")[0];

        if (!this.#docs.length) {
            const emptyHref = pageUrl + "#o_doc_empty";
            nav.append('<li class="o_docNavItem"><a href="' + emptyHref + '">Documentation</a></li>');
            $j("#o_tabsDoc").append('<div class="o_docPanel" data-file="" id="o_doc_empty">' +
                '<p style="padding:12px;">Aucune documentation disponible. Lancez <code>python scripts/lib/build_bundle.py</code> puis rechargez la page.</p></div>');
            if (!this.#tabsReady) {
                $j("#o_tabsDoc").tabs({
                    hide: { duration: 0 },
                    beforeLoad: (event) => { event.preventDefault(); }
                }).removeClass("ui-widget");
                this.#tabsReady = true;
            }
            return;
        }

        this.#docs.forEach((doc, i) => {
            const tabId = "o_doc_" + i;
            const fullHref = pageUrl + "#" + tabId;
            nav.append('<li class="o_docNavItem" data-idx="' + i + '"><a href="' + fullHref + '">' +
                BoiteDocumentation.escape(doc.title || doc.file) + '</a></li>');
            $j("#o_tabsDoc").append('<div id="' + tabId + '" class="o_docPanel" data-idx="' + i + '" ' +
                'data-file="' + BoiteDocumentation.escape(doc.file) + '" ' +
                'style="padding:0;border:0;outline:none;"></div>');
        });

        $j("#o_tabsDoc").tabs({
            hide: { duration: 0 },
            show: { duration: 0 },
            beforeLoad: (event) => {
                event.preventDefault();
            },
            activate: (e, ui) => {
                this.#onTabActivated(ui.newPanel);
                this.css();
            }
        }).removeClass("ui-widget");
        this.#tabsReady = true;

        // Rendu explicite du premier onglet car `activate` n'est pas émis à l'initialisation
        const activeIdx = $j("#o_tabsDoc").tabs("option", "active");
        this.#onTabActivated($j("#o_doc_" + activeIdx));
    }

    /**
     * Déclenche le rendu différé d'un onglet lors de sa première sélection.
     *
     * @async
     * @private
     * @param {jQuery} panel - Panneau jQuery de l'onglet activé.
     * @returns {Promise<void>}
     */
    async #onTabActivated(panel) {
        const idx = parseInt(panel.data("idx"), 10);
        if (isNaN(idx) || !this.#docs[idx]) return;
        if (this.#rendered.has(idx)) return;
        this.#rendered.add(idx);
        panel.html('<p style="padding:12px;">Chargement de la documentation…</p>');
        await this.#renderDoc(this.#docs[idx], panel);
    }

    /**
     * Résout le texte Markdown d'un document (cache, globale bundle ou RPC background) puis l'affiche.
     *
     * @async
     * @private
     * @param {Object} doc - Descripteur du document `{file, title}`.
     * @param {jQuery} panel - Panneau cible dans le DOM.
     * @returns {Promise<void>}
     */
    async #renderDoc(doc, panel) {
        let text = this.#cache.get(doc.file);
        if (text === undefined) {
            const texts = window.OUTIIIL_DOC_TEXTS || {};
            if (doc.file && texts[doc.file] !== undefined) {
                text = texts[doc.file];
            } else if (doc.file) {
                // En mode dev (sans bundle), récupération via le background qui accède aux URLs d'extension
                text = await BoiteDocumentation.#fetchDocViaBackground(doc.file);
            } else {
                text = "";
            }
            if (text) this.#cache.set(doc.file, text);
        }
        const rendered = this.#renderMarkdown(text);
        panel.html(rendered.html);
        // Réécriture des liens après insertion dans le DOM afin de conserver les handlers click sur les nœuds réels
        this.#rewriteLinks(panel.find(".o_docContent"), rendered.usedHeadings, doc);
        this.css();
        this.#updateTocWidth(panel);
    }

    // --- Communication RPC avec le background ---

    /**
     * Récupère la liste des documents auprès du background via `postMessage`.
     *
     * @async
     * @private
     * @returns {Promise<Array<Object>>} Liste des documents `{file, title}`.
     */
    async #fetchDocListFromBackground() {
        const requestId = '__outiiil_doc_list_' + Date.now() + '_' + Math.random().toString(36).slice(2);
        return new Promise((resolve) => {
            const handler = (event) => {
                const data = event.data;
                if (!data || data.target !== 'outiiil' || data.type !== 'GET_DOC_LIST_RESPONSE') return;
                if (data.requestId !== requestId) return;
                window.removeEventListener('message', handler);
                resolve(data.docs || []);
            };
            window.addEventListener('message', handler);
            window.postMessage({
                type: 'GET_DOC_LIST',
                target: 'outiiil',
                requestId: requestId
            }, '*');
            // Timeout de secours si le background ne répond pas
            setTimeout(() => {
                window.removeEventListener('message', handler);
                resolve([]);
            }, 15000);
        });
    }

    /**
     * Récupère le texte brut d'un fichier de documentation auprès du background.
     *
     * @static
     * @async
     * @private
     * @param {string} file - Chemin du fichier Markdown.
     * @returns {Promise<string>} Contenu Markdown du document (chaîne vide en cas d'échec).
     */
    static async #fetchDocViaBackground(file) {
        const requestId = '__outiiil_doc_' + Date.now() + '_' + Math.random().toString(36).slice(2);
        return new Promise((resolve) => {
            const handler = (event) => {
                const data = event.data;
                if (!data || data.target !== 'outiiil' || data.type !== 'GET_DOC_RESPONSE') return;
                if (data.requestId !== requestId) return;
                window.removeEventListener('message', handler);
                if (data.ok && data.result) {
                    resolve(data.result.text || "");
                } else {
                    resolve("");
                }
            };
            window.addEventListener('message', handler);
            window.postMessage({
                type: 'GET_DOC',
                target: 'outiiil',
                file: file,
                requestId: requestId
            }, '*');
            setTimeout(() => {
                window.removeEventListener('message', handler);
                resolve("");
            }, 10000);
        });
    }

    // --- Rendu Markdown, plan et résolution des liens ---

    /**
     * Convertit le Markdown en HTML et génère l'arbre du plan de lecture.
     * La réécriture des liens est effectuée après insertion dans le DOM par `#renderDoc`.
     *
     * @private
     * @param {string} md - Contenu Markdown brut.
     * @returns {{html: string, usedHeadings: Set<string>}} HTML complet et ancres attribuées aux titres.
     */
    #renderMarkdown(md) {
        let html = "";
        if (typeof marked !== "undefined" && typeof marked.parse === "function") {
            // marked n'ajoute pas d'id aux titres par défaut ; on les génère pour synchroniser ancres et plan
            html = marked.parse(md || "", { gfm: true, breaks: true });
        } else {
            html = "<pre>" + BoiteDocumentation.escape(md || "") + "</pre>";
        }

        const $root = $j("<div>").html(html);
        const usedHeadings = new Set();
        const tocEntries = [];

        // Attribution d'un identifiant unique à chaque titre et collecte pour le plan
        $root.find("h1,h2,h3,h4,h5,h6").each((_, h) => {
            const $h = $j(h);
            const text = $h.text();
            let id = BoiteDocumentation.slugify(text);
            const base = id;
            let n = 1;
            while (usedHeadings.has(id)) { id = base + "-" + (n++); }
            usedHeadings.add(id);
            $h.attr("id", id);
            tocEntries.push({ level: parseInt(h.tagName.charAt(1), 10), id: id, text: text });
        });

        const tocHtml = this.#buildTocTree(tocEntries);

        const htmlFinal = '<div class="o_docInner">' +
            '<div class="o_docTocWrapper">' +
            '<nav class="o_docToc">' + tocHtml + '</nav>' +
            '</div>' +
            '<div class="o_docTocHandle" title="Masquer le plan">' +
            '<span class="o_docTocHandleChevron">&lt;</span>' +
            '</div>' +
            '<div class="o_docContent">' + $root.html() + "</div>" +
            "</div>";
        return { html: htmlFinal, usedHeadings };
    }

    /**
     * Construit l'arbre hiérarchique du plan de lecture à partir de la liste plate des titres.
     * Seuls les titres de niveau >= 2 (h2…) apparaissent dans le plan (h1 étant le titre d'onglet).
     *
     * @private
     * @param {Array<{level: number, id: string, text: string}>} entries - Liste des titres extraits.
     * @returns {string} HTML du plan hiérarchique.
     */
    #buildTocTree(entries) {
        const items = entries.filter(e => e.level >= 2);
        if (!items.length) return "";

        // Construction de l'arbre hiérarchique via une pile de parents
        const root = { level: 1, children: [] };
        const stack = [root];

        for (const entry of items) {
            while (stack.length > 1 && stack[stack.length - 1].level >= entry.level) {
                stack.pop();
            }
            const node = { level: entry.level, id: entry.id, text: entry.text, children: [] };
            stack[stack.length - 1].children.push(node);
            stack.push(node);
        }

        return this.#renderTocNodes(root.children, true);
    }

    /**
     * Effectue le rendu HTML récursif des nœuds du plan de lecture.
     *
     * @private
     * @param {Array<Object>} nodes - Nœuds à rendre.
     * @param {boolean} [isRoot=false] - `true` pour la liste racine (titres h2).
     * @returns {string} HTML du `<ul>`.
     */
    #renderTocNodes(nodes, isRoot = false) {
        if (!nodes.length) return "";
        const listClass = isRoot ? "o_docTocList" : "o_docTocSub";
        let html = '<ul class="' + listClass + '">';
        for (const node of nodes) {
            const hasChildren = node.children.length > 0;
            html += '<li class="o_docTocItem">';
            html += '<div class="o_docTocItemHeader">';
            if (hasChildren) {
                html += '<span class="o_docTocChevron"></span>';
            } else {
                html += '<span class="o_docTocChevronPlaceholder"></span>';
            }
            html += '<a href="#' + node.id + '" class="o_docTocLink">' + BoiteDocumentation.escape(node.text) + '</a>';
            html += '</div>';
            html += this.#renderTocNodes(node.children);
            html += '</li>';
        }
        html += "</ul>";
        return html;
    }

    /**
     * Réécrit les liens Markdown pour qu'ils se comportent correctement dans la boîte :
     *  - ancre intra-fichier (`#frag`) → ancre interne (défilement dans la boîte) ;
     *  - lien absolu externe (`http`/`https`) → nouvel onglet navigateur après vérification ;
     *  - lien vers un autre guide du bundle → changement d'onglet dans la boîte ;
     *  - autre fichier/dossier du dépôt → doc auto si existante, sinon branche `dev` sur GitHub.
     *
     * @private
     * @param {jQuery} $root - Conteneur jQuery du contenu Markdown rendu.
     * @param {Set<string>} usedHeadings - Ancres de titres attribuées dans le document.
     * @param {Object} doc - Descripteur du document courant `{file, title}`.
     */
    #rewriteLinks($root, usedHeadings, doc) {
        const docs = this.#docs || [];
        const knownFiles = new Map();
        docs.forEach((d, idx) => {
            const base = d.file ? d.file.split("/").pop().toLowerCase() : "";
            if (base) knownFiles.set(base, { file: d.file, idx: idx });
        });
        const currentFile = (doc && doc.file) ? doc.file : "";
        const currentBase = currentFile ? currentFile.split("/").pop().toLowerCase() : "";

        $root.find("a[href]").each((_, a) => {
            const $a = $j(a);
            const href = $a.attr("href") || "";
            if (!href) return;

            // Lien absolu externe (http/https) : ouverture contrôlée dans un nouvel onglet
            if (/^https?:\/\//i.test(href)) {
                /** @sequence Ouvrir un lien externe depuis la documentation après vérification */
                $a.off("click.doccheck").on("click.doccheck", (e) => {
                    e.preventDefault();
                    this.#openDocLink(href);
                });
                return;
            }
            // Autres schémas (mailto:, tel:, etc.) : laissés intacts
            if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return;

            const fragIdx = href.indexOf("#");
            const filePart = fragIdx >= 0 ? href.substring(0, fragIdx) : href;
            let frag = fragIdx >= 0 ? href.substring(fragIdx + 1) : "";
            const qIdx = frag.indexOf("?");
            if (qIdx >= 0) frag = frag.substring(0, qIdx);

            const fileBase = filePart ? filePart.split("/").pop().toLowerCase() : "";

            // Lien intra-fichier : résolution vers l'ancre interne slugifiée
            if (!filePart || fileBase === currentBase) {
                if (frag) {
                    const id = BoiteDocumentation.slugify(decodeURIComponent(frag));
                    if (usedHeadings.has(id)) {
                        $a.attr("href", "#" + id);
                    } else {
                        $a.get(0).removeAttribute("href");
                    }
                } else {
                    $a.get(0).removeAttribute("href");
                }
                return;
            }

            // Lien vers un autre guide du bundle : bascule d'onglet dans la boîte
            if (knownFiles.has(fileBase)) {
                const target = knownFiles.get(fileBase);
                $a.attr("href", "#" + (frag ? encodeURIComponent(frag) : ""));
                /** @sequence Changer d'onglet vers un autre guide de la documentation */
                $a.off("click.doc").on("click.doc", (e) => {
                    e.preventDefault();
                    this.#switchToDoc(target.idx, frag);
                });
                return;
            }

            // Tout autre fichier/dossier du dépôt : page API auto-générée ou GitHub branche dev
            const docHref = this.#resolveDocLink(filePart);
            $a.attr({ href: docHref });
            /** @sequence Ouvrir une référence technique ou un fichier du dépôt */
            $a.off("click.doccheck").on("click.doccheck", (e) => {
                e.preventDefault();
                this.#openDocLink(docHref);
            });
        });
    }

    /**
     * Résout l'URL cible d'un lien de fichier du dépôt :
     *  - `js/class/<categorie>/<Nom>.js` → `<doc>/api/<categorie>/<Nom>/` ;
     *  - `js/<fichier>.js` (racine) → `<doc>/api/globales/<fichier>/` ;
     *  - autre fichier/dossier → `blob/dev/…` ou `tree/dev/…` sur GitHub.
     *
     * @private
     * @param {string} filePart - Chemin relatif du fichier cible (sans ancre).
     * @returns {string} URL absolue résolue.
     */
    #resolveDocLink(filePart) {
        // Normalisation du chemin relatif (suppression de `./`, `../` et backslashes)
        const rel = String(filePart || "")
            .replace(/\\/g, "/")
            .replace(/^(?:\.\/)+/, "")
            .replace(/^(?:\.\.\/)+/, "");

        // Classe du framework ou métier : redirection vers sa page API MkDocs
        let m = rel.match(/^js\/class\/([^/]+)\/([^/]+)\.js$/);
        if (m) {
            return this.#docPagesBaseUrl() + "api/" + m[1] + "/" + m[2] + "/";
        }
        // Script racine js/<fichier>.js : redirection vers sa page globales MkDocs
        m = rel.match(/^js\/([^/]+)\.js$/);
        if (m) {
            return this.#docPagesBaseUrl() + "api/globales/" + m[1] + "/";
        }
        // Autre fichier ou dossier : lien direct sur la branche dev de GitHub
        const estDossier = !rel || rel.endsWith("/") || !rel.includes(".");
        const type = estDossier ? "tree" : "blob";
        return OUTIIIL_REPO_GITHUB_BASE_URL + type + "/dev/" + rel.replace(/\/+$/, "");
    }

    /**
     * Retourne l'URL de base de la documentation technique auto-générée selon le mode courant.
     *
     * @private
     * @returns {string} URL de base terminée par `/`.
     */
    #docPagesBaseUrl() {
        let base;
        if (this.#isDevMode()) {
            base = OUTIIIL_DOC_LOCAL_DEV_URL;
        } else {
            base = (typeof window !== "undefined" && window.OUTIIIL_DOC_BASE_URL)
                ? window.OUTIIIL_DOC_BASE_URL
                : OUTIIIL_DOC_PAGES_FALLBACK_URL;
        }
        return base.endsWith("/") ? base : base + "/";
    }

    /**
     * Ouvre un lien de documentation dans un nouvel onglet après vérification de joignabilité
     * via le background. Un onglet vierge est ouvert de façon synchrone dans le geste utilisateur
     * pour contourner le blocage des pop-ups, puis fermé si l'hôte ne répond pas.
     *
     * @async
     * @private
     * @param {string} url - URL absolue à ouvrir.
     * @returns {Promise<void>}
     */
    async #openDocLink(url) {
        let win = null;
        try { win = window.open("about:blank", "_blank"); } catch (e) { win = null; }
        if (win) { try { win.opener = null; } catch (e) { /* ignore */ } }

        const reachable = await BoiteDocumentation.#checkUrlViaBackground(url);
        if (reachable) {
            if (win && !win.closed) {
                win.location.href = url;
            } else {
                window.open(url, "_blank", "noopener");
            }
        } else {
            if (win && !win.closed) win.close();
            $j.toast({
                ...TOAST_WARNING,
                text: "Adresse inaccessible. Pour la doc locale, double-cliquez sur `ouvrir_doc.bat'` ou lancez `python scripts/serve_doc.py` puis réessayez."
            });
        }
    }

    /**
     * Vérifie via le background qu'une URL est joignable.
     *
     * @static
     * @async
     * @private
     * @param {string} url - URL absolue à tester.
     * @returns {Promise<boolean>} `true` si l'URL répond, `false` sinon.
     */
    static async #checkUrlViaBackground(url) {
        const requestId = '__outiiil_check_url_' + Date.now() + '_' + Math.random().toString(36).slice(2);
        return new Promise((resolve) => {
            const handler = (event) => {
                const data = event.data;
                if (!data || data.target !== 'outiiil' || data.type !== 'CHECK_URL_RESPONSE') return;
                if (data.requestId !== requestId) return;
                window.removeEventListener('message', handler);
                resolve(!!(data.ok && data.reachable));
            };
            window.addEventListener('message', handler);
            window.postMessage({
                type: 'CHECK_URL',
                target: 'outiiil',
                url: url,
                requestId: requestId
            }, '*');
            setTimeout(() => {
                window.removeEventListener('message', handler);
                resolve(false);
            }, 6000);
        });
    }

    /**
     * Indique si l'extension fonctionne en mode développement (`DEV_MODE = true`).
     *
     * @private
     * @returns {boolean} `true` en mode développement, sinon `false`.
     */
    #isDevMode() {
        const attr = (typeof document !== "undefined")
            ? document.documentElement.getAttribute('data-outiiil-dev-mode')
            : null;
        if (attr === 'true') return true;
        if (attr === 'false') return false;
        return !!(typeof window !== "undefined" && window.browserAPI && window.browserAPI._isDevMode === true);
    }

    /**
     * Bascule sur l'onglet d'un autre document et défile jusqu'à l'ancre demandée si présente.
     *
     * @async
     * @private
     * @param {number} idx - Index de l'onglet cible.
     * @param {string} frag - Fragment d'ancre éventuel.
     * @returns {Promise<void>}
     */
    async #switchToDoc(idx, frag) {
        if (!this.#docs[idx]) {
            $j.toast({ ...TOAST_ERROR, text: "Document introuvable dans la documentation." });
            return;
        }
        const $tabs = $j("#o_tabsDoc");
        $tabs.tabs("option", "active", idx);
        const panel = $j("#o_doc_" + idx);
        if (!this.#rendered.has(idx)) {
            await this.#renderDoc(this.#docs[idx], panel);
        }
        if (frag) {
            const id = BoiteDocumentation.slugify(decodeURIComponent(frag));
            const $target = $j("#o_doc_" + idx + " .o_docContent [id='" + id + "']");
            if ($target.length) {
                $target[0].scrollIntoView({ behavior: "smooth", block: "start" });
            }
        }
    }

    // --- Utilitaires statiques ---

    /**
     * Convertit un texte en ancre URL normalisée (sans accents ni ponctuation),
     * garantissant la correspondance entre titres et liens internes.
     *
     * @static
     * @param {string} str - Texte du titre ou fragment à normaliser.
     * @returns {string} Ancre normalisée.
     */
    static slugify(str) {
        return String(str || "")
            .toLowerCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[^\w\s-]/g, "")
            .trim()
            .replace(/\s+/g, "-")
            .replace(/-+/g, "-")
            .replace(/^-+|-+$/g, "");
    }

    /**
     * Échappe les caractères spéciaux HTML d'une chaîne pour une insertion sûre dans le DOM.
     *
     * @static
     * @param {*} html - Valeur à échapper.
     * @returns {string} Chaîne échappée.
     */
    static escape(html) {
        return String(html == null ? "" : html)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
});
