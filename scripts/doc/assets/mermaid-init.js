(function () {
    var ELK_CDN_URL = "https://cdn.jsdelivr.net/npm/@mermaid-js/layout-elk@0/dist/mermaid-layout-elk.esm.min.mjs";
    var elkReadyPromise = null;
    var elkAvailable = false;
    var panZoomInstances = [];
    var escapeBound = false;
    var themeObserverBound = false;
    var renderSeq = 0;
    var svgIdCounter = 0;

    if (typeof mermaid !== "undefined" && typeof mermaid.initialize === "function") {
        mermaid.initialize({ startOnLoad: false });
    }

    function getMermaidTheme() {
        var scheme = document.body && document.body.getAttribute("data-md-color-scheme");
        return scheme === "slate" ? "dark" : "default";
    }

    function ensureElkRegistered() {
        if (elkReadyPromise) return elkReadyPromise;
        elkReadyPromise = (async function () {
            if (typeof mermaid === "undefined" || typeof mermaid.registerLayoutLoaders !== "function") {
                return false;
            }
            try {
                var mod = await import(ELK_CDN_URL);
                var loaders = mod && (mod.default || mod.elkLayouts || mod);
                if (loaders) {
                    mermaid.registerLayoutLoaders(loaders);
                    elkAvailable = true;
                    return true;
                }
            } catch (err) {
                if (typeof console !== "undefined" && console.warn) {
                    console.warn("Outiiil Docs: impossible de charger @mermaid-js/layout-elk, repli sur dagre.", err);
                }
            }
            return false;
        })();
        return elkReadyPromise;
    }

    function initMermaidConfig(useElk) {
        mermaid.initialize({
            startOnLoad: false,
            theme: getMermaidTheme(),
            securityLevel: "loose",
            maxTextSize: 500000,
            layout: useElk ? "elk" : "dagre",
            useMaxWidth: false,
            flowchart: {
                useMaxWidth: false,
                htmlLabels: true,
                curve: "basis"
            },
            class: {
                useMaxWidth: false
            }
        });
    }

    function getSvgNaturalSize(svg) {
        var vb = svg.viewBox && svg.viewBox.baseVal;
        if (vb && vb.width > 0 && vb.height > 0) {
            return { width: vb.width, height: vb.height };
        }
        var rect = svg.getBoundingClientRect();
        return {
            width: rect.width > 0 ? rect.width : 0,
            height: rect.height > 0 ? rect.height : 0
        };
    }

    function computeContainerHeight(natH) {
        var maxViewportH = Math.round(window.innerHeight * 0.72);
        var cap = Math.max(320, Math.min(maxViewportH, 740));
        return Math.max(220, Math.min(Math.round(natH) + 32, cap));
    }

    function applyReadableView(pz, container, natW, natH) {
        if (container.clientWidth <= 0 || container.clientHeight <= 0) return;
        pz.resize();
        pz.fit();
        pz.center();
        var sizes = pz.getSizes();
        var fitZoom = sizes.realZoom || 1;
        var targetZoom = fitZoom;

        if (fitZoom > 1) {
            targetZoom = 1;
        } else if (fitZoom < 0.75) {
            var availW = Math.max(container.clientWidth - 24, 240);
            var widthFit = availW / Math.max(natW, 1);
            targetZoom = Math.min(1, Math.max(0.75, widthFit));
        }

        if (Math.abs(targetZoom - fitZoom) > 0.001) {
            pz.zoomBy(targetZoom / fitZoom);
        }

        var updated = pz.getSizes();
        var z = updated.realZoom || targetZoom;
        var renderedW = natW * z;
        var renderedH = natH * z;
        var cw = container.clientWidth;
        var ch = container.clientHeight;
        var panX = renderedW <= cw ? (cw - renderedW) / 2 : 16;
        var panY = renderedH <= ch ? (ch - renderedH) / 2 : 16;
        pz.pan({ x: panX, y: panY });
    }

    function bindGlobalEscape() {
        if (escapeBound) return;
        escapeBound = true;
        document.addEventListener("keydown", function (ev) {
            if (ev.key !== "Escape") return;
            var openFs = document.querySelectorAll(".mermaid-wrapper.is-fullscreen");
            if (openFs.length === 0) return;
            openFs.forEach(function (wrap) {
                var btn = wrap.querySelector('[data-action="fullscreen"]');
                if (btn) btn.click();
            });
        });
    }

    function enhanceDiagram(container) {
        var svg = container.querySelector("svg");
        if (!svg) return;

        var nat = getSvgNaturalSize(svg);
        if (nat.width <= 0 || nat.height <= 0) return;

        svg.style.maxWidth = "none";

        var wrapper = container.closest(".mermaid-wrapper");
        if (!wrapper) {
            wrapper = document.createElement("div");
            wrapper.className = "mermaid-wrapper";
            container.parentNode.insertBefore(wrapper, container);

            var toolbar = document.createElement("div");
            toolbar.className = "mermaid-toolbar";
            toolbar.innerHTML =
                '<span class="mermaid-toolbar-hint">Glisser pour d\u00e9placer \u00b7 Ctrl + molette pour zoomer</span>' +
                '<div class="mermaid-toolbar-actions">' +
                '<button type="button" class="mermaid-toolbar-btn" data-action="zoom-out" title="Zoom arri\u00e8re">\u2212</button>' +
                '<button type="button" class="mermaid-toolbar-btn" data-action="zoom-in" title="Zoom avant">+</button>' +
                '<button type="button" class="mermaid-toolbar-btn" data-action="reset" title="Taille lisible">1:1</button>' +
                '<button type="button" class="mermaid-toolbar-btn" data-action="fit" title="Ajuster \u00e0 la fen\u00eatre">Tout voir</button>' +
                '<button type="button" class="mermaid-toolbar-btn" data-action="fullscreen" title="Mode plein \u00e9cran">Plein \u00e9cran</button>' +
                "</div>";
            wrapper.appendChild(toolbar);
            wrapper.appendChild(container);
        }

        if (typeof window.svgPanZoom !== "function") {
            wrapper.classList.remove("has-pan-zoom");
            svg.setAttribute("width", String(Math.ceil(nat.width)));
            svg.setAttribute("height", String(Math.ceil(nat.height)));
            container.style.height = "";
            return;
        }

        wrapper.classList.add("has-pan-zoom");
        if (!wrapper.classList.contains("is-fullscreen")) {
            container.style.height = computeContainerHeight(nat.height) + "px";
        } else {
            container.style.height = "";
        }
        svg.setAttribute("width", "100%");
        svg.setAttribute("height", "100%");

        var rect = svg.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            wrapper.classList.remove("has-pan-zoom");
            svg.setAttribute("width", String(Math.ceil(nat.width)));
            svg.setAttribute("height", String(Math.ceil(nat.height)));
            container.style.height = "";
            return;
        }

        var pz = window.svgPanZoom(svg, {
            zoomEnabled: true,
            panEnabled: true,
            controlIconsEnabled: false,
            fit: true,
            center: true,
            minZoom: 0.05,
            maxZoom: 15,
            zoomScaleSensitivity: 0.25,
            mouseWheelZoomEnabled: false
        });
        panZoomInstances.push(pz);
        applyReadableView(pz, container, nat.width, nat.height);

        if (!container.getAttribute("data-wheel-bound")) {
            container.setAttribute("data-wheel-bound", "1");
            container.addEventListener("wheel", function (ev) {
                var isFs = wrapper.classList.contains("is-fullscreen");
                if (!isFs && !ev.ctrlKey && !ev.metaKey) return;
                ev.preventDefault();
                var box = container.getBoundingClientRect();
                var point = { x: ev.clientX - box.left, y: ev.clientY - box.top };
                var factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
                pz.zoomAtPointBy(factor, point);
            }, { passive: false });
        }

        var toolbarEl = wrapper.querySelector(".mermaid-toolbar");
        if (toolbarEl) {
            var oldActions = toolbarEl.querySelector(".mermaid-toolbar-actions");
            var clone = oldActions.cloneNode(true);
            oldActions.parentNode.replaceChild(clone, oldActions);

            clone.addEventListener("click", function (ev) {
                var btn = ev.target.closest("button[data-action]");
                if (!btn) return;
                var action = btn.getAttribute("data-action");
                if (action === "zoom-in") {
                    pz.zoomIn();
                } else if (action === "zoom-out") {
                    pz.zoomOut();
                } else if (action === "reset") {
                    applyReadableView(pz, container, nat.width, nat.height);
                } else if (action === "fit") {
                    pz.resize();
                    pz.fit();
                    pz.center();
                } else if (action === "fullscreen") {
                    var entering = !wrapper.classList.contains("is-fullscreen");
                    wrapper.classList.toggle("is-fullscreen", entering);
                    document.documentElement.classList.toggle("mermaid-fullscreen-open", entering);
                    btn.textContent = entering ? "Quitter plein \u00e9cran" : "Plein \u00e9cran";
                    if (entering) {
                        container.style.height = "";
                    } else {
                        container.style.height = computeContainerHeight(nat.height) + "px";
                    }
                    requestAnimationFrame(function () {
                        pz.resize();
                        applyReadableView(pz, container, nat.width, nat.height);
                    });
                }
            });
        }

        bindGlobalEscape();
    }

    function destroyPanZoomInstances() {
        while (panZoomInstances.length > 0) {
            var pz = panZoomInstances.pop();
            try {
                if (pz && typeof pz.destroy === "function") pz.destroy();
            } catch (e) { /* ignore */ }
        }
    }

    function collectAndPrepareContainers(forceRerender) {
        var targets = [];
        var preElements = document.querySelectorAll("pre.mermaid");
        preElements.forEach(function (pre) {
            var codeEl = pre.querySelector("code");
            var source = (codeEl ? codeEl.textContent : pre.textContent) || "";
            if (!source.trim()) return;
            var container = document.createElement("div");
            container.className = "outiiil-mermaid";
            container.setAttribute("data-mermaid-source", source);
            container.setAttribute("data-processed", "true");
            pre.replaceWith(container);
            targets.push(container);
        });

        document.querySelectorAll("div.outiiil-mermaid, div.mermaid").forEach(function (el) {
            if (!el.getAttribute("data-mermaid-source")) {
                if (el.querySelector("svg")) return;
                var txt = (el.textContent || "").trim();
                if (!txt) return;
                el.setAttribute("data-mermaid-source", txt);
            }
            if (el.classList.contains("mermaid") && !el.classList.contains("outiiil-mermaid")) {
                el.classList.remove("mermaid");
                el.classList.add("outiiil-mermaid");
                el.setAttribute("data-processed", "true");
            }
            if (forceRerender || !el.getAttribute("data-outiiil-rendered")) {
                if (targets.indexOf(el) === -1) targets.push(el);
            }
        });

        return targets;
    }

    async function renderSingleNode(container, source, useElk) {
        initMermaidConfig(useElk);
        var id = "outiiil-mermaid-" + (++svgIdCounter);
        var result = await mermaid.render(id, source);
        container.innerHTML = result.svg;
        if (typeof result.bindFunctions === "function") {
            result.bindFunctions(container);
        }
        container.setAttribute("data-outiiil-rendered", "1");
        return true;
    }

    async function renderMermaid(forceRerender) {
        if (typeof mermaid === "undefined") return;
        var mySeq = ++renderSeq;

        var targets = collectAndPrepareContainers(forceRerender);
        if (targets.length === 0) return;

        await ensureElkRegistered();
        if (mySeq !== renderSeq) return;

        if (forceRerender) {
            destroyPanZoomInstances();
        }

        for (var i = 0; i < targets.length; i++) {
            if (mySeq !== renderSeq) return;
            var container = targets[i];
            var source = (container.getAttribute("data-mermaid-source") || "").trim();
            if (!source) continue;

            var ok = false;
            try {
                ok = await renderSingleNode(container, source, elkAvailable);
            } catch (err) {
                if (elkAvailable) {
                    try {
                        ok = await renderSingleNode(container, source, false);
                    } catch (err2) {
                        if (typeof console !== "undefined" && console.error) {
                            console.error("Outiiil Docs: erreur rendu Mermaid", err2);
                        }
                    }
                } else if (typeof console !== "undefined" && console.error) {
                    console.error("Outiiil Docs: erreur rendu Mermaid", err);
                }
            }
            if (mySeq !== renderSeq) return;
            if (ok) {
                enhanceDiagram(container);
            }
        }
    }

    function bindThemeObserver() {
        if (themeObserverBound || !document.body || typeof MutationObserver === "undefined") return;
        themeObserverBound = true;
        var lastScheme = getMermaidTheme();
        var observer = new MutationObserver(function () {
            var nextScheme = getMermaidTheme();
            if (nextScheme !== lastScheme) {
                lastScheme = nextScheme;
                renderMermaid(true);
            }
        });
        observer.observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });
    }

    function start() {
        bindThemeObserver();
        renderMermaid(false);
    }

    if (typeof document$ !== "undefined" && document$.subscribe) {
        document$.subscribe(function () {
            destroyPanZoomInstances();
            start();
        });
    } else if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }
})();
