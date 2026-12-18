#!/usr/bin/env node
/**
 * scripts/doc/extract_docs.js
 * Extracteur incrémental de documentation statique (API JSDoc + diagrammes de classes)
 * et dynamique (diagrammes de flux par graphe d'appels borné par MAX_DEPTH).
 *
 * Utilise `js/lib/acorn.js` (aucune dépendance npm externe).
 * Cache AST par fichier dans `.doc_cache/` et écriture conditionnelle dans `.doc_build/src/`
 * pour optimiser `mkdocs build --dirty`.
 */

'use strict';

/**
 * Module Node.js `fs` (lecture/écriture de fichiers système).
 *
 * @type {Object}
 */
const fs = require('fs');
/**
 * Module Node.js `path` (manipulation de chemins).
 *
 * @type {Object}
 */
const path = require('path');
/**
 * Module Node.js `crypto` (hachage cryptographique).
 *
 * @type {Object}
 */
const crypto = require('crypto');

/**
 * Racine du projet (répertoire contenant `scripts/` et `js/`).
 *
 * @type {string}
 */
const BASE_DIR = path.resolve(__dirname, '..', '..');
/**
 * Parser AST (acorn) utilisé pour l'analyse syntaxique des sources JS.
 *
 * @type {Object}
 */
const acorn = require(path.join(BASE_DIR, 'js', 'lib', 'acorn.js'));

/**
 * Version du parseur AST (utilisée pour l'invalidation du cache AST).
 * À incrémenter à chaque évolution des règles de détection/analyse
 * (ex. nouveaux types d'écouteurs ou d'événements reconnus) afin que
 * les fichiers inchangés soient ré-analysés et le cache invalide.
 *
 * @type {string}
 */
const PARSER_VERSION = '1.1.0';
/**
 * Profondeur maximale d'expansion des appels dans les diagrammes de flux.
 *
 * @type {number}
 */
const MAX_DEPTH_DEFAULT = 3;

/**
 * Répertoire du cache AST.
 *
 * @type {string}
 */
const CACHE_DIR = path.join(BASE_DIR, '.doc_cache');
/**
 * Sous-répertoire du cache AST.
 *
 * @type {string}
 */
const AST_CACHE_DIR = path.join(CACHE_DIR, 'ast');
/**
 * Répertoire de build de la documentation (`.doc_build/`).
 *
 * @type {string}
 */
const BUILD_DIR = path.join(BASE_DIR, '.doc_build');
/**
 * Répertoire source de la documentation générée (`.doc_build/src/`).
 *
 * @type {string}
 */
const SRC_DIR = path.join(BUILD_DIR, 'src');

// ---------------------------------------------------------------------------
// CLI Arguments
// ---------------------------------------------------------------------------
/**
 * Analyse les arguments CLI de l'extracteur (options --force, --verbose, --max-depth).
 *
 * @param {Array<string>} argv - Arguments complets (process.argv).
 * @returns {Object} Options : {maxDepth, force, verbose}.
 */
function parseArgs(argv) {
    const opts = {
        maxDepth: MAX_DEPTH_DEFAULT,
        force: false,
        verbose: false
    };
    for (let i = 2; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--force' || arg === '--full') {
            opts.force = true;
        } else if (arg === '--verbose' || arg === '-v') {
            opts.verbose = true;
        } else if (arg === '--max-depth' && i + 1 < argv.length) {
            const val = parseInt(argv[++i], 10);
            if (!Number.isNaN(val) && val >= 1 && val <= 10) {
                opts.maxDepth = val;
            }
        }
    }
    return opts;
}

// ---------------------------------------------------------------------------
// File & Hash helpers
// ---------------------------------------------------------------------------
/**
 * Calcule l'empreinte SHA-256 hexadécimale d'une chaîne.
 *
 * @param {string} text - Texte à hacher.
 * @returns {string} Empreinte hexadécimale (64 caractères).
 */
function sha256(text) {
    return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Crée récursivement un répertoire.
 *
 * @param {string} dirPath - Chemin du répertoire à créer.
 * @returns {void}
 */
function ensureDir(dirPath) {
    fs.mkdirSync(dirPath, { recursive: true });
}

/**
 * Écrit un fichier seulement s'il a changé (conserve le cache d'invalidation).
 *
 * @param {string} filePath - Chemin du fichier destination.
 * @param {string} content - Contenu à écrire.
 * @returns {boolean} True si le fichier a été écrit, false s'il était déjà identique.
 */
function writeIfChanged(filePath, content) {
    ensureDir(path.dirname(filePath));
    if (fs.existsSync(filePath)) {
        const existing = fs.readFileSync(filePath, 'utf8');
        if (existing === content) {
            return false;
        }
    }
    fs.writeFileSync(filePath, content, 'utf8');
    return true;
}

/**
 * Supprime récursivement les fichiers du répertoire racine absents de expectedRelPaths.
 *
 * @param {string} rootDir - Racine du répertoire à nettoyer.
 * @param {Set<string>} expectedRelPaths - Chemins relatifs des fichiers à conserver.
 * @returns {number} Nombre de fichiers supprimés.
 */
function removeStaleFiles(rootDir, expectedRelPaths) {
    if (!fs.existsSync(rootDir)) return 0;
    let removed = 0;
    function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full);
                if (fs.readdirSync(full).length === 0) {
                    fs.rmdirSync(full);
                }
            } else {
                const rel = path.relative(rootDir, full).replace(/\\/g, '/');
                if (!expectedRelPaths.has(rel)) {
                    fs.unlinkSync(full);
                    removed++;
                }
            }
        }
    }
    walk(rootDir);
    return removed;
}

/**
 * Convertit un chemin en forme POSIX (séparateurs `/`).
 *
 * @param {string} p - Chemin source.
 * @returns {string} Chemin au format POSIX.
 */
function toPosix(p) {
    return p.replace(/\\/g, '/');
}

/**
 * Calcule la partie directory d'un fichier source de classe, relative à la racine `js/class/`,
 * en conservant les sous-dossiers (ex. `parametre/commande/`).
 *
 * @param {string} fileRel - Chemin du fichier source de la classe (ex. `js/class/parametre/commande/DateApres.js`).
 * @returns {string} Chemin relatif à la racine `js/class/`, au format POSIX.
 */
function sourceDirToClassRoot(fileRel) {
    let rel = toPosix(fileRel || '');
    if (rel.startsWith('js/class/')) {
        rel = rel.slice('js/class/'.length);
    } else if (rel.startsWith('js/')) {
        rel = rel.slice(3);
    }
    const idx = rel.lastIndexOf('/');
    return idx >= 0 ? rel.slice(0, idx + 1) : '';
}

/**
 * Calcule le chemin relatif d'une page API de classe, en reflétant la structure
 * des dossiers du code source (sous-dossiers inclus).
 * Ex. `js/class/parametre/commande/DateApres.js` avec le nom de classe `DateApres`
 * -> `api/parametre/commande/DateApres.md`.
 *
 * @param {string} fileRel - Chemin du fichier source de la classe.
 * @param {string} className - Nom de la classe (nom du fichier de sortie).
 * @returns {string} Chemin relatif de la page API (POSIX).
 */
function classApiRelPath(fileRel, className) {
    return `api/${sourceDirToClassRoot(fileRel)}${className}.md`;
}

/**
 * Calcule le chemin relatif d'un diagramme de flux d'interactions d'une classe,
 * en reflétant la structure des dossiers du code source.
 * Ex. `js/class/parametre/commande/Options.js` avec le nom de classe `Options`
 * -> `diagrammes/flux/interactions/parametre/commande/Options.md`.
 *
 * @param {string} fileRel - Chemin du fichier source de la classe.
 * @param {string} className - Nom de la classe (nom du fichier de sortie).
 * @returns {string} Chemin relatif du diagramme (POSIX).
 */
function classInteractionRelPath(fileRel, className) {
    return `diagrammes/flux/interactions/${sourceDirToClassRoot(fileRel)}${className}.md`;
}

/**
 * Calcule un lien Markdown relatif vers un fichier, à partir des chemins relatifs
 * de la racine de génération (ex. depuis `api/page/Attaquer.md` vers
 * `api/framework/Page.md` -> `../framework/Page.md`).
 *
 * @param {string} fromFile - Chemin du fichier source (POSIX, relatif à la racine).
 * @param {string} toFile - Chemin du fichier cible (POSIX, relatif à la racine).
 * @returns {string} Lien Markdown relatif.
 */
function mdLinkRel(fromFile, toFile) {
    const fromDir = path.posix.dirname(toPosix(fromFile));
    return path.posix.relative(fromDir, toFile);
}

/**
 * Normalise un fragment d'ancre selon les règles de slugification ASCII de MkDocs (`toc`).
 *
 * @param {string} frag - Fragment brut (après `#`).
 * @returns {string} Fragment normalisé compatible MkDocs.
 */
function slugifyMkdocsAnchor(frag) {
    return String(frag || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/[-\s]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/**
 * Adapte les liens Markdown des guides manuels (`documentation/*.md`) pour le site MkDocs :
 * - normalise les ancres internes (`#...` et `guide.md#...`) pour correspondre aux IDs MkDocs ;
 * - redirige les liens relatifs vers des fichiers/dossiers du dépôt (`../...`) vers la page API
 *   générée (si le fichier correspond à une classe documentée) ou vers GitHub (`blob/dev/` / `tree/dev/`).
 *
 * @param {string} content - Contenu Markdown brut du guide.
 * @param {Map<string, string>} classDocByFile - Mapping chemin JS relatif -> chemin API MkDocs.
 * @returns {string} Contenu Markdown adapté pour `.doc_build/src/guides/`.
 */
function rewriteGuideLinksForMkdocs(content, classDocByFile) {
    const githubBase = 'https://github.com/ArpegorPSGH/Outiiil';
    const parts = content.split(/(```[\s\S]*?```)/g);

    return parts.map((part, idx) => {
        // Ne pas modifier les blocs de code clôturés
        if (idx % 2 === 1) return part;

        return part.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
            if (!href || /^[a-z]+:/i.test(href) || href.startsWith('//')) {
                return match;
            }

            const hashIdx = href.indexOf('#');
            const filePart = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
            const rawFrag = hashIdx >= 0 ? href.slice(hashIdx + 1) : '';
            const normFrag = rawFrag ? '#' + slugifyMkdocsAnchor(decodeURIComponent(rawFrag)) : '';

            // Lien vers un fichier ou dossier du dépôt hors `documentation/`
            if (filePart.startsWith('../')) {
                const repoRel = filePart.slice(3).replace(/^\.\//, '');
                if (!repoRel.startsWith('guides/') && !repoRel.startsWith('api/') &&
                    !repoRel.startsWith('diagrammes/') && !repoRel.startsWith('assets/')) {
                    if (classDocByFile.has(repoRel) && !rawFrag) {
                        return `[${label}](../${classDocByFile.get(repoRel)})`;
                    }
                    const kind = repoRel.endsWith('/') || !repoRel.includes('.') ? 'tree' : 'blob';
                    return `[${label}](${githubBase}/${kind}/dev/${repoRel}${rawFrag ? '#' + rawFrag : ''})`;
                }
            }

            // Lien intra-guide ou vers un autre guide frère (`fichier.md#ancre`)
            return `[${label}](${filePart}${normFrag})`;
        });
    }).join('');
}

// ---------------------------------------------------------------------------
// JSDoc Parser
// ---------------------------------------------------------------------------
/**
 * Parse un bloc de commentaire JSDoc brut en objet structuré.
 *
 * @param {string} rawCommentValue - Valeur brute du commentaire (sans son délimiteur).
 * @returns {Object} Objet avec description, tags (@param, @returns, @throws, ...) et drapeaux (isStatic, isPrivate, ...).
 */
function parseJsDocBlock(rawCommentValue) {
    const lines = rawCommentValue
        .replace(/^\*/, '')
        .split(/\r?\n/)
        .map(line => line.replace(/^\s*\* ?/, '').replace(/\s+$/, ''));

    const descriptionLines = [];
    const tags = [];
    let currentTag = null;

    for (const line of lines) {
        const trimmed = line.trim();
        const tagMatch = trimmed.match(/^@([a-zA-Z0-9_-]+)(?:\s+(.*))?$/);
        if (tagMatch) {
            if (currentTag) tags.push(currentTag);
            currentTag = {
                tag: tagMatch[1],
                rest: (tagMatch[2] || '').trim()
            };
        } else if (currentTag) {
            if (trimmed.length > 0) {
                currentTag.rest = currentTag.rest ? `${currentTag.rest} ${trimmed}` : trimmed;
            }
        } else {
            descriptionLines.push(line);
        }
    }
    if (currentTag) tags.push(currentTag);

    // Trim leading/trailing empty description lines
    while (descriptionLines.length > 0 && descriptionLines[0].trim() === '') descriptionLines.shift();
    while (descriptionLines.length > 0 && descriptionLines[descriptionLines.length - 1].trim() === '') descriptionLines.pop();

    const parsed = {
        description: descriptionLines.join('\n').trim(),
        className: null,
        extendsName: null,
        params: [],
        returns: null,
        type: null,
        typedef: null,
        properties: [],
        throws: [],
        sequence: null,
        isStatic: false,
        isPrivate: false,
        isProtected: false,
        isOverride: false,
        isAsync: false,
        isGlobal: false,
        isConst: false,
        rawTags: []
    };

    for (const t of tags) {
        const tagLower = t.tag.toLowerCase();
        parsed.rawTags.push({ tag: tagLower, rest: t.rest });

        if (tagLower === 'class') {
            const m = t.rest.match(/^\{?([A-Za-z0-9_$]+)\}?/);
            if (m) parsed.className = m[1];
        } else if (tagLower === 'classdesc' || tagLower === 'description' || tagLower === 'desc') {
            if (!parsed.description && t.rest) parsed.description = t.rest;
        } else if (tagLower === 'extends' || tagLower === 'augments') {
            const m = t.rest.match(/^\{?([A-Za-z0-9_$]+)\}?/);
            if (m) parsed.extendsName = m[1];
        } else if (tagLower === 'param' || tagLower === 'arg' || tagLower === 'argument') {
            parsed.params.push(parseParamOrProp(t.rest));
        } else if (tagLower === 'property' || tagLower === 'prop') {
            parsed.properties.push(parseParamOrProp(t.rest));
        } else if (tagLower === 'returns' || tagLower === 'return') {
            parsed.returns = parseTypedRest(t.rest);
        } else if (tagLower === 'type') {
            const tr = parseTypedRest(t.rest);
            parsed.type = tr.type || t.rest.replace(/^\{|\}$/g, '').trim();
            if (!parsed.description && tr.description) parsed.description = tr.description;
        } else if (tagLower === 'typedef') {
            const tr = parseTypedRest(t.rest);
            parsed.typedef = { type: tr.type || 'Object', name: tr.description.split(/\s+/)[0] || '' };
        } else if (tagLower === 'throws' || tagLower === 'exception') {
            parsed.throws.push(parseTypedRest(t.rest));
        } else if (tagLower === 'sequence') {
            parsed.sequence = t.rest;
        } else if (tagLower === 'static') {
            parsed.isStatic = true;
        } else if (tagLower === 'private') {
            parsed.isPrivate = true;
        } else if (tagLower === 'protected') {
            parsed.isProtected = true;
        } else if (tagLower === 'override') {
            parsed.isOverride = true;
        } else if (tagLower === 'async') {
            parsed.isAsync = true;
        } else if (tagLower === 'global') {
            parsed.isGlobal = true;
        } else if (tagLower === 'const' || tagLower === 'constant') {
            parsed.isConst = true;
        }
    }

    return parsed;
}

/**
 * Extrait le type englobé par accolades du texte de signature typée.
 *
 * @param {string} str - Texte de la signature typée (ex. `{string} nom - desc`).
 * @returns {Object} {type, remainder} — type extrait et reste du texte.
 */
function extractBracedType(str) {
    const trimmed = str.trim();
    if (!trimmed.startsWith('{')) {
        return { type: null, remainder: trimmed };
    }
    let depth = 0;
    for (let i = 0; i < trimmed.length; i++) {
        if (trimmed[i] === '{') depth++;
        else if (trimmed[i] === '}') {
            depth--;
            if (depth === 0) {
                return {
                    type: trimmed.slice(1, i).trim(),
                    remainder: trimmed.slice(i + 1).trim()
                };
            }
        }
    }
    return { type: null, remainder: trimmed };
}

/**
 * Parse le reste d'une balise typée (`@returns {Type} desc`).
 *
 * @param {string} rest - Texte après le type.
 * @returns {Object} {type, description}.
 */
function parseTypedRest(rest) {
    const { type, remainder } = extractBracedType(rest);
    const cleanedDesc = remainder.replace(/^-\s*/, '').trim();
    return { type: type || '', description: cleanedDesc };
}

/**
 * Parse une balise `@param`/`@property` (avec ou sans type englobé).
 *
 * @param {string} rest - Texte de la balise.
 * @returns {Object} {type, name, optional, defaultValue, description}.
 */
function parseParamOrProp(rest) {
    const { type, remainder } = extractBracedType(rest);
    let name = '';
    let optional = false;
    let defaultValue = null;
    let desc = remainder;

    const bracketMatch = remainder.match(/^\[([^\]]+)\](?:\s*(?:-\s*)?(.*))?$/);
    if (bracketMatch) {
        optional = true;
        const inner = bracketMatch[1].trim();
        const eqIdx = inner.indexOf('=');
        if (eqIdx !== -1) {
            name = inner.slice(0, eqIdx).trim();
            defaultValue = inner.slice(eqIdx + 1).trim();
        } else {
            name = inner;
        }
        desc = (bracketMatch[2] || '').trim();
    } else {
        const plainMatch = remainder.match(/^([A-Za-z0-9_$.#]+)(?:\s*(?:-\s*)?(.*))?$/);
        if (plainMatch) {
            name = plainMatch[1];
            desc = (plainMatch[2] || '').replace(/^-\s*/, '').trim();
        }
    }

    return {
        type: type || '',
        name,
        optional,
        defaultValue,
        description: desc
    };
}

/**
 * Recherche le JSDoc le plus proche d'un nœud AST dans la liste de commentaires.
 *
 * @param {number} nodeStart - Position de début du nœud AST.
 * @param {Array<Object>} comments - Commentaires attachés au source.
 * @param {string} source - Code source (pour tester les espaces entre commentaire et nœud).
 * @param {boolean} [allowEnclosingCallBefore=false] - Autorise un appel enveloppant entre le commentaire et le nœud.
 * @returns {Object|null} JSDoc parsé, ou null si aucun commentaire direct.
 */
function findPrecedingJsDoc(nodeStart, comments, source, allowEnclosingCallBefore = false) {
    if (!comments || comments.length === 0) return null;
    let best = null;
    for (let i = comments.length - 1; i >= 0; i--) {
        const c = comments[i];
        if (c.type !== 'Block' || !c.value.startsWith('*')) continue;
        if (c.end <= nodeStart) {
            const gap = source.slice(c.end, nodeStart);
            const allowedPattern = allowEnclosingCallBefore
                ? /^[\s;()A-Za-z0-9_$.]*$/
                : /^[\s;]*$/;
            if (allowedPattern.test(gap)) {
                best = c;
            }
            break;
        }
    }
    return best ? parseJsDocBlock(best.value) : null;
}

// ---------------------------------------------------------------------------
// AST Expression / Statement Helpers
// ---------------------------------------------------------------------------
/**
 * Formate un nœud AST en une chaîne tronquée à maxLen.
 *
 * @param {Object} node - Nœud AST.
 * @param {string} source - Code source (pour extraire la sous-chaîne).
 * @param {number} [maxLen=120] - Longueur maximale de la chaîne.
 * @returns {string} Code source tronqué et normalisé.
 */
function snippet(node, source, maxLen = 120) {
    if (!node) return '';
    let s = source.slice(node.start, node.end).replace(/\s+/g, ' ').trim();
    if (s.length > maxLen) {
        s = s.slice(0, maxLen - 3) + '...';
    }
    return s;
}

/**
 * Extrait le nom d'une propriété d'un nœud AST (identifiant ou littéral).
 *
 * @param {Object} keyNode - Nœud clé (Identifier, Literal ou PrivateIdentifier).
 * @param {boolean} [computed=false] - Indique si la clé est calculée.
 * @returns {string} Nom de la propriété (vide si non déterminable).
 */
function getPropName(keyNode, computed = false) {
    if (!keyNode) return '';
    if (!computed) {
        if (keyNode.type === 'Identifier') return keyNode.name;
        if (keyNode.type === 'PrivateIdentifier') return '#' + keyNode.name;
        if (keyNode.type === 'Literal') return String(keyNode.value);
    }
    return '';
}

/**
 * Formate un paramètre de fonction AST (identifiant, valeur par défaut ou littéral).
 *
 * @param {Object} p - Nœud paramètre.
 * @param {string} source - Code source (pour extraire les sous-chaînes).
 * @returns {string} Représentation du paramètre.
 */
function formatParamNode(p, source) {
    if (!p) return '';
    if (p.type === 'Identifier') return p.name;
    if (p.type === 'AssignmentPattern') {
        return `${formatParamNode(p.left, source)} = ${snippet(p.right, source, 40)}`;
    }
    if (p.type === 'RestElement') {
        return `...${formatParamNode(p.argument, source)}`;
    }
    return snippet(p, source, 40);
}

/**
 * Extrait les informations de la cible d'un appel (receiver, méthode, raw).
 *
 * @param {Object} calleeNode - Nœud callee (Identifier ou MemberExpression).
 * @param {string} source - Code source (pour extraire le code source).
 * @returns {Object} {raw, receiver, method} — cible d'appel sous forme textuelle.
 */
function getCalleeInfo(calleeNode, source) {
    if (!calleeNode) return { raw: '', receiver: null, method: null };
    if (calleeNode.type === 'Identifier') {
        return { raw: calleeNode.name, receiver: null, method: calleeNode.name };
    }
    if (calleeNode.type === 'MemberExpression') {
        const prop = calleeNode.computed
            ? `[${snippet(calleeNode.property, source, 30)}]`
            : (calleeNode.property.type === 'PrivateIdentifier'
                ? '#' + calleeNode.property.name
                : calleeNode.property.name);
        let receiver = null;
        if (calleeNode.object.type === 'ThisExpression') {
            receiver = 'this';
        } else if (calleeNode.object.type === 'Super') {
            receiver = 'super';
        } else if (calleeNode.object.type === 'Identifier') {
            receiver = calleeNode.object.name;
        } else if (calleeNode.object.type === 'MemberExpression') {
            receiver = snippet(calleeNode.object, source, 60);
        } else if (calleeNode.object.type === 'CallExpression') {
            const inner = getCalleeInfo(calleeNode.object.callee, source);
            receiver = inner.raw ? `${inner.raw}(...)` : snippet(calleeNode.object, source, 50);
        } else {
            receiver = snippet(calleeNode.object, source, 50);
        }
        return {
            raw: `${receiver}.${prop}`,
            receiver,
            method: prop
        };
    }
    return { raw: snippet(calleeNode, source, 60), receiver: null, method: null };
}

/**
 * Extrait les bindings de types locaux à partir du JSDoc des paramètres.
 *
 * @param {Object} fnNode - Nœud fonction AST.
 * @param {Object|null} jsdoc - JSDoc parsé de la fonction (ou null).
 * @param {string} source - Code source (pour typage des nœuds init).
 * @returns {Object} Mapping nom de paramètre -> type.
 */
function extractLocalTypeBindings(fnNode, jsdoc, source) {
    const bindings = {};
    if (jsdoc && jsdoc.params) {
        for (const p of jsdoc.params) {
            if (p.name && p.type) {
                const cleanType = p.type.replace(/^Promise<(.+)>$/, '$1').replace(/\|null|\|undefined/g, '').trim();
                bindings[p.name] = cleanType;
            }
        }
    }
    return bindings;
}

/**
 * Extrait les relations déclaratives d'une propriété statique (FONCTIONNALITES, PARAMETRES_OBJET, ATTRIBUTS_OBJET, classeObjetsForumContenus, LOCATION_HISTORY).
 *
 * @param {string} propName - Nom de la propriété statique.
 * @param {Object} valueNode - Nœud de la valeur (ArrayExpression, Identifier, ...).
 * @param {string} source - Code source (pour extraire le code source des valeurs).
 * @returns {Object|null} Données de relations ou null si non applicable.
 */
function extractStaticRelations(propName, valueNode, source) {
    if (!valueNode) return null;
    if (propName === 'FONCTIONNALITES' && valueNode.type === 'ArrayExpression') {
        const items = [];
        for (const el of valueNode.elements) {
            if (!el) continue;
            if (el.type === 'Identifier') {
                items.push({ kind: 'class', name: el.name });
            } else if (el.type === 'MemberExpression') {
                const text = snippet(el, source, 80);
                const m = text.match(/(?:this\.prototype|[A-Za-z0-9_$]+\.prototype)\.([A-Za-z0-9_$]+)$/);
                if (m) {
                    items.push({ kind: 'localMethod', name: m[1] });
                } else {
                    items.push({ kind: 'expr', name: text });
                }
            }
        }
        return items;
    }
    if (propName === 'PARAMETRES_OBJET' && valueNode.type === 'ArrayExpression') {
        const versions = [];
        for (const vEl of valueNode.elements) {
            if (vEl && vEl.type === 'ArrayExpression') {
                const list = [];
                for (const pEl of vEl.elements) {
                    if (pEl && pEl.type === 'Identifier') list.push(pEl.name);
                }
                versions.push(list);
            }
        }
        return versions;
    }
    if (propName === 'ATTRIBUTS_OBJET' && valueNode.type === 'ArrayExpression') {
        return valueNode.elements
            .filter(el => el && el.type === 'Identifier')
            .map(el => el.name);
    }
    if (propName === 'classeObjetsForumContenus' && valueNode.type === 'Identifier') {
        return valueNode.name;
    }
    if (propName === 'LOCATION_HISTORY' && valueNode.type === 'ArrayExpression') {
        const locs = [];
        for (const el of valueNode.elements) {
            if (el && el.type === 'ObjectExpression') {
                const obj = {};
                for (const prop of el.properties) {
                    if (prop.type === 'Property') {
                        const k = getPropName(prop.key, prop.computed);
                        if (prop.value.type === 'Literal') obj[k] = prop.value.value;
                    }
                }
                locs.push(obj);
            }
        }
        return locs;
    }
    return null;
}

// ---------------------------------------------------------------------------
// Control Flow & Call IR Extractor (for Flowcharts & UI Interactions)
// ---------------------------------------------------------------------------
/**
 * Receivers/interneurs ignorés pour les diagrammes de flux (appels sans sens).
 *
 * @type {Set<string>}
 */
const IGNORED_CALL_PREFIXES = new Set(['console', 'Math', 'JSON', 'Object', 'Array', 'Number', 'String', 'Boolean', 'Date', 'RegExp', 'Promise', 'Set', 'Map', 'WeakMap', 'WeakSet', 'Error', 'Reflect', 'parseInt', 'parseFloat', 'isNaN', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'encodeURIComponent', 'decodeURIComponent', 'moment', 'numeral', 'Highcharts']);
/**
 * Méthodes ignorées dans les diagrammes de flux (opérations de collection/statistiques).
 *
 * @type {Set<string>}
 */
const IGNORED_METHODS = new Set(['push', 'pop', 'shift', 'unshift', 'slice', 'splice', 'map', 'filter', 'reduce', 'forEach', 'some', 'every', 'find', 'findIndex', 'includes', 'indexOf', 'join', 'split', 'trim', 'replace', 'match', 'test', 'toLowerCase', 'toUpperCase', 'startsWith', 'endsWith', 'substring', 'toString', 'valueOf', 'has', 'get', 'set', 'add', 'delete', 'keys', 'values', 'entries', 'from', 'isArray', 'assign', 'stringify', 'parse', 'resolve', 'reject', 'log', 'warn', 'error', 'info', 'debug', 'format', 'isValid', 'isMoment', 'isAfter', 'isBefore', 'diff', 'unix', 'clone']);

/**
 * Types d'événements considérés comme des interactions utilisateur lors de la
 * détection d'écouteurs UI (`.on(type, ...)`, `addEventListener(type, ...)`).
 * L'ancre de début de chaîne permet de gérer les événements multiples
 * (`"input spin"`, `"mouseout focusout"`) et les espaces de noms jQuery
 * (`"resize.o_doc"`), ainsi que les événements préfixés des widgets jQuery UI
 * (`spin`/`spinchange`/`spinstop` pour le spinner, `slide`/`slidechange` pour le slider).
 * Les événements internes (`message`, `DOMContentLoaded`, `success`/`error`,
 * `beforeunload`, etc.) ne figurent volontairement pas dans cette liste.
 *
 * @type {RegExp}
 */
const USER_EVENT_PATTERN = /^(click|dblclick|contextmenu|change|submit|input|reset|select|keydown|keypress|keyup|mousedown|mouseup|mousemove|mouseover|mouseout|mouseenter|mouseleave|focus|blur|focusin|focusout|scroll|resize|wheel|touchstart|touchmove|touchend|pointerdown|pointermove|pointerup|dragstart|dragover|drop|spin|slide)/i;

/**
 * Raccourcis jQuery d'attache d'un écouteur utilisateur (`.change(fn)`,
 * `.keyup(fn)`, `.scroll(fn)`, etc.). Seuls les noms correspondant à de vraies
 * interactions utilisateur y figurent ; appelés sans argument (déclenchement
 * programmatique, ex. `$j("#message").focus()`), ils ne sont pas détectés.
 * Le pseudo-événement `.hover(entré, sorti)` (style purement cosmétique) en est exclu.
 *
 * @type {Set<string>}
 */
const JQUERY_EVENT_SHORTCUTS = new Set(['blur', 'change', 'contextmenu', 'dblclick', 'focus', 'focusin', 'focusout', 'keydown', 'keypress', 'keyup', 'mousedown', 'mouseenter', 'mouseleave', 'mousemove', 'mouseout', 'mouseover', 'mouseup', 'resize', 'scroll', 'select', 'submit']);

/**
 * Détermine si un appel est intéressant pour les diagrammes de flux.
 *
 * @param {Object} calleeInfo - Infos de la cible d'appel ({raw, receiver, method}).
 * @returns {boolean} True si l'appel doit figurer dans le diagramme.
 */
function isInterestingCall(calleeInfo) {
    if (!calleeInfo || !calleeInfo.raw) return false;
    if (calleeInfo.receiver && IGNORED_CALL_PREFIXES.has(calleeInfo.receiver)) return false;
    if (!calleeInfo.receiver && IGNORED_CALL_PREFIXES.has(calleeInfo.method)) return false;
    if (calleeInfo.method && IGNORED_METHODS.has(calleeInfo.method) && calleeInfo.receiver !== 'this' && calleeInfo.receiver !== 'super') {
        return false;
    }
    // Filter pure jQuery DOM query / styling chains unless event registration or ajax
    if (calleeInfo.receiver && (calleeInfo.receiver.startsWith('$j(') || calleeInfo.receiver.startsWith('$(') || calleeInfo.receiver.startsWith('$'))) {
        const jqDomOps = new Set(['find', 'closest', 'parent', 'parents', 'children', 'next', 'prev', 'eq', 'first', 'last', 'attr', 'prop', 'data', 'val', 'text', 'html', 'css', 'addClass', 'removeClass', 'toggleClass', 'hasClass', 'show', 'hide', 'toggle', 'append', 'prepend', 'after', 'before', 'remove', 'empty', 'each', 'is', 'length', 'off', 'trigger', 'focus', 'blur']);
        if (jqDomOps.has(calleeInfo.method)) return false;
    }
    if (calleeInfo.raw === '$j' || calleeInfo.raw === '$') return false;
    return true;
}

/**
 * Détecte un enregistrement d'écouteur UI déclenché par une interaction utilisateur :
 * `$j(...).onActionSecurisee(...)`, `$j(...).on(type, ...)`, `.click(fn)`, les raccourcis
 * jQuery (`.change(fn)`, `.keyup(fn)`, etc.) et `addEventListener(type, ...)`, pour tout
 * type d'événement utilisateur (`USER_EVENT_PATTERN` / `JQUERY_EVENT_SHORTCUTS`).
 * Ne sont pas détectés : les initialisations de widgets (`.slider({...})`,
 * `.spinner({...})`, etc.), les événements internes (`message`, `success`, etc.),
 * le pseudo-événement `.hover(...)` et les déclenchements programmatiques sans handler.
 * Le libellé du nœud de flux provient du tag `@sequence` du JSDoc placé immédiatement
 * au-dessus de l'appel, sinon du repli technique `eventType sélecteur`.
 * Les écouteurs enregistrés à l'intérieur du handler d'un autre écouteur (ex. le
 * suivi `mousemove`/`mouseup` d'un glissement initié par `mousedown`) sont propagés
 * vers `outListeners` afin de rester visibles dans les diagrammes.
 *
 * @param {Object} callNode - Nœud CallExpression.
 * @param {string} source - Code source (pour extraire les sélecteurs et commentaires).
 * @param {Array<Object>} comments - Commentaires attachés au source.
 * @param {string|null} enclosingClass - Classe englobante (ou null).
 * @param {string|null} enclosingMethod - Méthode englobante (ou null).
 * @param {Array<Object>} [outListeners] - Tableau de sortie pour les écouteurs imbriqués (facultatif).
 * @returns {Object|null} Informations de l'écouteur (label, eventType, isSecured, ...) ou null.
 */
function detectUiListenerCall(callNode, source, comments, enclosingClass, enclosingMethod, outListeners) {
    const callee = callNode.callee;
    if (!callee || callee.type !== 'MemberExpression') return null;
    const methodName = getPropName(callee.property, callee.computed);
    const args = callNode.arguments || [];

    let eventType = null;
    let isSecured = false;
    let handlerNode = null;
    let selector = snippet(callee.object, source, 70);
    // Unwrap .off(...).on(...) / .on(...).on(...) / .off().click(...) : le sélecteur
    // retombe sur le receveur initial de la chaîne d'enregistrement
    if (callee.object.type === 'CallExpression' && callee.object.callee.type === 'MemberExpression') {
        const innerM = getPropName(callee.object.callee.property, callee.object.callee.computed);
        if (innerM === 'off' || innerM === 'on') {
            selector = snippet(callee.object.callee.object, source, 70);
        }
    }

    if (methodName === 'onActionSecurisee' && args.length >= 3) {
        eventType = args[0].type === 'Literal' ? String(args[0].value) : snippet(args[0], source, 25);
        isSecured = true;
        handlerNode = args[2];
    } else if (methodName === 'on' && args.length >= 2) {
        const ev = args[0].type === 'Literal' ? String(args[0].value) : snippet(args[0], source, 25);
        if (USER_EVENT_PATTERN.test(ev)) {
            eventType = ev;
            handlerNode = args[args.length - 1];
            if (args.length >= 3 && args[1].type === 'Literal') {
                selector = `${selector} [${args[1].value}]`;
            }
        }
    } else if (methodName === 'click' && args.length >= 1) {
        eventType = 'click';
        handlerNode = args[args.length - 1];
    } else if (methodName === 'addEventListener' && args.length >= 2) {
        const ev = args[0].type === 'Literal' ? String(args[0].value) : snippet(args[0], source, 25);
        if (USER_EVENT_PATTERN.test(ev)) {
            eventType = ev;
            handlerNode = args[1];
        }
    } else if (JQUERY_EVENT_SHORTCUTS.has(methodName) && args.length >= 1) {
        eventType = methodName;
        handlerNode = args[args.length - 1];
    }

    if (!eventType || !handlerNode) return null;

    const isFn = handlerNode.type === 'ArrowFunctionExpression' || handlerNode.type === 'FunctionExpression';
    let boundMethod = null;
    if (!isFn) {
        // Check this.foo.bind(this) or this.foo
        if (handlerNode.type === 'CallExpression' && handlerNode.callee.type === 'MemberExpression' &&
            getPropName(handlerNode.callee.property) === 'bind') {
            const targetInfo = getCalleeInfo(handlerNode.callee.object, source);
            boundMethod = targetInfo.raw;
        } else if (handlerNode.type === 'MemberExpression' || handlerNode.type === 'Identifier') {
            boundMethod = snippet(handlerNode, source, 60);
        } else {
            return null;
        }
    }

    const jsdoc = findPrecedingJsDoc(callNode.start, comments, source, true);
    const line = callNode.loc ? callNode.loc.start.line : 0;
    const label = (jsdoc && jsdoc.sequence)
        ? jsdoc.sequence
        : `${eventType} ${selector}`.replace(/\s+/g, ' ').trim();

    let bodyIr = [];
    let localBindings = {};
    if (isFn && handlerNode.body) {
        localBindings = extractLocalTypeBindings(handlerNode, jsdoc, source);
        const bodyStmts = handlerNode.body.type === 'BlockStatement'
            ? handlerNode.body.body
            : [{ type: 'ReturnStatement', argument: handlerNode.body, start: handlerNode.body.start, end: handlerNode.body.end, loc: handlerNode.body.loc }];
        // Propage les écouteurs imbriqués (ex. mousemove/mouseup attachés dans un handler mousedown)
        bodyIr = extractStatementsIr(bodyStmts, source, comments, localBindings, enclosingClass, enclosingMethod, outListeners || []);
    }

    return {
        label,
        eventType,
        selector,
        isSecured,
        enclosingClass: enclosingClass || null,
        enclosingMethod: enclosingMethod || null,
        boundMethod,
        line,
        localBindings,
        ir: bodyIr
    };
}

/**
 * Collecte récursivement les appels d'une expression, en respectant l'ordre d'exécution.
 *
 * @param {Object} expr - Nœud d'expression.
 * @param {string} source - Code source (pour extraire les sous-chaînes).
 * @param {boolean} isAwaited - Indique si l'expression est dans un await.
 * @param {Array<Object>} outCalls - Tableau de sortie pour les appels intéressants.
 * @param {Array<Object>} outListeners - Tableau de sortie pour les écouteurs UI.
 * @param {Array<Object>} comments - Commentaires attachés au source.
 * @param {Object} localBindings - Mapping des bindings locaux.
 * @param {string|null} enclosingClass - Classe englobante (ou null).
 * @param {string|null} enclosingMethod - Méthode englobante (ou null).
 * @returns {void}
 */
function collectCallsInExpr(expr, source, isAwaited, outCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod) {
    if (!expr || typeof expr !== 'object') return;

    if (expr.type === 'AwaitExpression') {
        collectCallsInExpr(expr.argument, source, true, outCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
        return;
    }

    if (expr.type === 'NewExpression') {
        for (const a of (expr.arguments || [])) {
            collectCallsInExpr(a, source, false, outCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
        }
        if (expr.callee && expr.callee.type === 'Identifier' && !IGNORED_CALL_PREFIXES.has(expr.callee.name)) {
            outCalls.push({
                kind: 'new',
                className: expr.callee.name,
                raw: `new ${expr.callee.name}()`,
                receiver: null,
                method: 'constructor',
                isAwait: isAwaited,
                line: expr.loc ? expr.loc.start.line : 0
            });
        }
        return;
    }

    if (expr.type === 'CallExpression') {
        const listener = detectUiListenerCall(expr, source, comments, enclosingClass, enclosingMethod, outListeners);
        if (listener) {
            outListeners.push(listener);
            // Do not double-expand callback body inside the parent registration method; record registration only
            outCalls.push({
                kind: 'listener',
                raw: `${listener.isSecured ? 'onActionSecurisee' : listener.eventType}(${listener.selector})`,
                receiver: null,
                method: null,
                isAwait: false,
                line: listener.line
            });
            return;
        }

        // Recurse into callee object and arguments first (execution order)
        if (expr.callee && expr.callee.type === 'MemberExpression') {
            collectCallsInExpr(expr.callee.object, source, false, outCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
        }
        for (const a of (expr.arguments || [])) {
            // If callback argument is a function passed to executerTransaction/then/etc., capture its inner calls too
            if (a && (a.type === 'ArrowFunctionExpression' || a.type === 'FunctionExpression')) {
                const bodyStmts = a.body.type === 'BlockStatement'
                    ? a.body.body
                    : [{ type: 'ReturnStatement', argument: a.body }];
                const nested = extractStatementsIr(bodyStmts, source, comments, localBindings, enclosingClass, enclosingMethod, outListeners);
                // Flatten nested calls into outCalls or keep in callback? Let's keep calls from inline callbacks
                flattenCallsFromIr(nested, outCalls);
            } else {
                collectCallsInExpr(a, source, false, outCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
            }
        }

        const info = getCalleeInfo(expr.callee, source);
        if (isInterestingCall(info)) {
            outCalls.push({
                kind: 'call',
                raw: info.raw,
                receiver: info.receiver,
                method: info.method,
                isAwait: isAwaited,
                line: expr.loc ? expr.loc.start.line : 0
            });
        }
        return;
    }

    // Generic AST child traversal for expressions
    for (const key of Object.keys(expr)) {
        if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue;
        const val = expr[key];
        if (Array.isArray(val)) {
            for (const item of val) {
                if (item && typeof item.type === 'string') {
                    collectCallsInExpr(item, source, false, outCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
                }
            }
        } else if (val && typeof val.type === 'string' && val.type !== 'FunctionExpression' && val.type !== 'ArrowFunctionExpression') {
            collectCallsInExpr(val, source, false, outCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
        }
    }
}

/**
 * Aplatit une liste d'IR (nœuds de flux) dans la liste d'appels de sortie.
 *
 * @param {Array<Object>} irList - Liste d'IR.
 * @param {Array<Object>} outCalls - Tableau de sortie pour les appels.
 * @returns {void}
 */
function flattenCallsFromIr(irList, outCalls) {
    for (const node of irList) {
        if (node.kind === 'call' || node.kind === 'new') {
            outCalls.push(node);
        } else if (node.calls) {
            outCalls.push(...node.calls);
        }
        if (node.then) flattenCallsFromIr(node.then, outCalls);
        if (node.else) flattenCallsFromIr(node.else, outCalls);
        if (node.body) flattenCallsFromIr(node.body, outCalls);
        if (node.tryBlock) flattenCallsFromIr(node.tryBlock, outCalls);
        if (node.catchBlock) flattenCallsFromIr(node.catchBlock, outCalls);
        if (node.finallyBlock) flattenCallsFromIr(node.finallyBlock, outCalls);
        if (node.cases) {
            for (const c of node.cases) flattenCallsFromIr(c.body, outCalls);
        }
    }
}

/**
 * Convertit des statements AST en IR (nœuds de flux) de façon récursive.
 * Les fonctions imbriquées (déclarées en statements internes) ne produisent pas
 * d'IR, mais leur corps est parcouru pour collecter les écouteurs utilisateur
 * dans `outListeners`.
 *
 * @param {Array<Object>} stmts - Statements AST.
 * @param {string} source - Code source (pour extraire les sous-chaînes).
 * @param {Array<Object>} comments - Commentaires attachés au source.
 * @param {Object} localBindings - Mapping des bindings locaux.
 * @param {string|null} enclosingClass - Classe englobante (ou null).
 * @param {string|null} enclosingMethod - Méthode englobante (ou null).
 * @param {Array<Object>} outListeners - Tableau de sortie pour les écouteurs UI.
 * @returns {Array<Object>} Liste d'IR.
 */
function extractStatementsIr(stmts, source, comments, localBindings, enclosingClass, enclosingMethod, outListeners) {
    const ir = [];
    if (!Array.isArray(stmts)) return ir;

    for (const stmt of stmts) {
        if (!stmt) continue;

        if (stmt.type === 'VariableDeclaration') {
            const varDoc = findPrecedingJsDoc(stmt.start, comments, source, false);
            for (const decl of stmt.declarations) {
                if (decl.id && decl.id.type === 'Identifier') {
                    const varName = decl.id.name;
                    if (varDoc && varDoc.type) {
                        localBindings[varName] = varDoc.type.replace(/^Promise<(.+)>$/, '$1').replace(/\|null|\|undefined/g, '').trim();
                    } else if (decl.init) {
                        let initNode = decl.init;
                        if (initNode.type === 'AwaitExpression') initNode = initNode.argument;
                        if (initNode.type === 'NewExpression' && initNode.callee && initNode.callee.type === 'Identifier') {
                            localBindings[varName] = initNode.callee.name;
                        }
                    }
                }
                if (decl.init) {
                    const calls = [];
                    collectCallsInExpr(decl.init, source, false, calls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
                    for (const c of calls) {
                        if (decl.id && decl.id.type === 'Identifier' && c.kind === 'call') {
                            c.assignedTo = decl.id.name;
                        }
                        ir.push(c);
                    }
                }
            }
        } else if (stmt.type === 'ExpressionStatement') {
            // Check assignment `foo = new Bar()` or `this._foo = new Bar()`
            if (stmt.expression.type === 'AssignmentExpression') {
                const left = snippet(stmt.expression.left, source, 50);
                let right = stmt.expression.right;
                if (right.type === 'AwaitExpression') right = right.argument;
                if (right.type === 'NewExpression' && right.callee && right.callee.type === 'Identifier') {
                    localBindings[left] = right.callee.name;
                }
            }
            const calls = [];
            collectCallsInExpr(stmt.expression, source, false, calls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
            for (const c of calls) ir.push(c);
        } else if (stmt.type === 'IfStatement') {
            const testCalls = [];
            collectCallsInExpr(stmt.test, source, false, testCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
            const thenStmts = stmt.consequent.type === 'BlockStatement' ? stmt.consequent.body : [stmt.consequent];
            const elseStmts = stmt.alternate
                ? (stmt.alternate.type === 'BlockStatement' ? stmt.alternate.body : [stmt.alternate])
                : [];
            ir.push({
                kind: 'if',
                test: snippet(stmt.test, source, 70),
                testCalls,
                then: extractStatementsIr(thenStmts, source, comments, { ...localBindings }, enclosingClass, enclosingMethod, outListeners),
                else: extractStatementsIr(elseStmts, source, comments, { ...localBindings }, enclosingClass, enclosingMethod, outListeners)
            });
        } else if (stmt.type === 'SwitchStatement') {
            const discCalls = [];
            collectCallsInExpr(stmt.discriminant, source, false, discCalls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
            const cases = [];
            for (const cs of stmt.cases) {
                cases.push({
                    label: cs.test ? snippet(cs.test, source, 40) : 'default',
                    body: extractStatementsIr(cs.consequent, source, comments, { ...localBindings }, enclosingClass, enclosingMethod, outListeners)
                });
            }
            ir.push({
                kind: 'switch',
                discriminant: snippet(stmt.discriminant, source, 60),
                discCalls,
                cases
            });
        } else if (stmt.type === 'ForStatement' || stmt.type === 'ForOfStatement' || stmt.type === 'ForInStatement' || stmt.type === 'WhileStatement' || stmt.type === 'DoWhileStatement') {
            let header = 'loop';
            if (stmt.type === 'ForOfStatement') header = `for (${snippet(stmt.left, source, 30)} of ${snippet(stmt.right, source, 40)})`;
            else if (stmt.type === 'ForInStatement') header = `for (${snippet(stmt.left, source, 30)} in ${snippet(stmt.right, source, 40)})`;
            else if (stmt.type === 'ForStatement') header = `for (${snippet(stmt.test, source, 50) || '...'})`;
            else if (stmt.type === 'WhileStatement') header = `while (${snippet(stmt.test, source, 50)})`;
            else if (stmt.type === 'DoWhileStatement') header = `do...while (${snippet(stmt.test, source, 50)})`;

            const bodyStmts = stmt.body.type === 'BlockStatement' ? stmt.body.body : [stmt.body];
            ir.push({
                kind: 'loop',
                header,
                body: extractStatementsIr(bodyStmts, source, comments, { ...localBindings }, enclosingClass, enclosingMethod, outListeners)
            });
        } else if (stmt.type === 'TryStatement') {
            const tryBlock = extractStatementsIr(stmt.block.body, source, comments, { ...localBindings }, enclosingClass, enclosingMethod, outListeners);
            const catchBlock = stmt.handler
                ? extractStatementsIr(stmt.handler.body.body, source, comments, { ...localBindings }, enclosingClass, enclosingMethod, outListeners)
                : [];
            const finallyBlock = stmt.finalizer
                ? extractStatementsIr(stmt.finalizer.body, source, comments, { ...localBindings }, enclosingClass, enclosingMethod, outListeners)
                : [];
            ir.push({ kind: 'try', tryBlock, catchBlock, finallyBlock });
        } else if (stmt.type === 'ReturnStatement') {
            const calls = [];
            if (stmt.argument) {
                collectCallsInExpr(stmt.argument, source, false, calls, outListeners, comments, localBindings, enclosingClass, enclosingMethod);
            }
            ir.push({
                kind: 'return',
                value: stmt.argument ? snippet(stmt.argument, source, 60) : 'void',
                calls
            });
        } else if (stmt.type === 'ThrowStatement') {
            ir.push({
                kind: 'throw',
                value: stmt.argument ? snippet(stmt.argument, source, 60) : 'Error'
            });
        } else if (stmt.type === 'BlockStatement') {
            ir.push(...extractStatementsIr(stmt.body, source, comments, localBindings, enclosingClass, enclosingMethod, outListeners));
        } else if (stmt.type === 'FunctionDeclaration' && stmt.id) {
            // Fonctions imbriquées (ex. helpers déclarés dans une fonction) : on ne les
            // représente pas dans l'IR de flux, mais on descend dans leur corps pour
            // collecter les écouteurs utilisateur qu'elles enregistrent
            extractStatementsIr(stmt.body.body, source, comments, localBindings, enclosingClass, stmt.id.name, outListeners);
        }
    }
    return ir;
}

// ---------------------------------------------------------------------------
// File AST Analyzer
// ---------------------------------------------------------------------------
/**
 * Détermine la catégorie d'un fichier source selon son chemin.
 *
 * @param {string} relPath - Chemin relatif du fichier.
 * @returns {string} Catégorie (framework, page, fonctionnalite, objet, parametre, attribut, boite, autre ou globales).
 */
function getCategoryFromPath(relPath) {
    const p = toPosix(relPath);
    if (p.startsWith('js/class/framework/')) return 'framework';
    if (p.startsWith('js/class/page/')) return 'page';
    if (p.startsWith('js/class/fonctionnalite/')) return 'fonctionnalite';
    if (p.startsWith('js/class/objet/')) return 'objet';
    if (p.startsWith('js/class/parametre/')) return 'parametre';
    if (p.startsWith('js/class/attribut/')) return 'attribut';
    if (p.startsWith('js/class/boite/')) return 'boite';
    if (p.startsWith('js/class/autre/')) return 'autre';
    return 'globales';
}

/**
 * Analyse un fichier source : classes, fonctions, constantes, écouteurs et IR principal.
 *
 * @param {string} relPath - Chemin relatif du fichier.
 * @param {string} source - Contenu du fichier source.
 * @returns {Object} Résultat d'analyse du fichier.
 */
function analyzeFile(relPath, source) {
    const comments = [];
    let ast;
    try {
        ast = acorn.parse(source, {
            ecmaVersion: 'latest',
            sourceType: 'script',
            allowHashBang: true,
            locations: true,
            onComment: comments
        });
    } catch (err) {
        ast = acorn.parse(source, {
            ecmaVersion: 'latest',
            sourceType: 'module',
            allowHashBang: true,
            locations: true,
            onComment: comments
        });
    }

    const category = getCategoryFromPath(relPath);
    const result = {
        file: toPosix(relPath),
        category,
        classes: [],
        functions: [],
        constants: [],
        typedefs: [],
        globalInstances: {},
        listeners: [],
        mainEntryIr: null
    };

    // Standalone @typedef comments
    for (const c of comments) {
        if (c.type === 'Block' && c.value.startsWith('*')) {
            const parsed = parseJsDocBlock(c.value);
            if (parsed.typedef && parsed.typedef.name) {
                result.typedefs.push({
                    name: parsed.typedef.name,
                    type: parsed.typedef.type,
                    description: parsed.description,
                    properties: parsed.properties,
                    line: c.loc ? c.loc.start.line : 0
                });
            }
        }
    }

    function extractClassNode(classNode, enclosingStmtStart) {
        const jsdocDirect = findPrecedingJsDoc(classNode.start, comments, source, false);
        const jsdocEnclosing = enclosingStmtStart !== null
            ? findPrecedingJsDoc(enclosingStmtStart, comments, source, false)
            : null;
        const jsdoc = jsdocDirect || jsdocEnclosing;

        const name = (classNode.id && classNode.id.name) || (jsdoc && jsdoc.className) || path.basename(relPath, '.js');
        const superClass = (classNode.superClass && snippet(classNode.superClass, source, 60)) || (jsdoc && jsdoc.extendsName) || null;

        const cls = {
            name,
            superClass,
            superClassFromAst: Boolean(classNode.superClass),
            file: toPosix(relPath),
            category,
            line: classNode.loc ? classNode.loc.start.line : 0,
            jsdoc,
            staticProperties: [],
            instanceProperties: [],
            constructorInfo: null,
            methods: [],
            relations: {
                fonctionnalites: null,
                parametresObjet: null,
                attributsObjet: null,
                classeContenue: null,
                locations: null
            },
            fieldTypes: {}
        };

        for (const member of classNode.body.body) {
            const memberDoc = findPrecedingJsDoc(member.start, comments, source, false);
            if (member.type === 'PropertyDefinition') {
                const propName = getPropName(member.key, member.computed);
                const valSnippet = member.value ? snippet(member.value, source, 140) : 'undefined';
                const isPrivate = propName.startsWith('#') || (memberDoc && memberDoc.isPrivate);
                const propInfo = {
                    name: propName,
                    static: Boolean(member.static),
                    private: isPrivate,
                    value: valSnippet,
                    line: member.loc ? member.loc.start.line : 0,
                    jsdoc: memberDoc
                };

                if (memberDoc && memberDoc.type) {
                    cls.fieldTypes[`this.${propName}`] = memberDoc.type.replace(/\|null|\|undefined/g, '').trim();
                } else if (member.value && member.value.type === 'NewExpression' && member.value.callee && member.value.callee.type === 'Identifier') {
                    cls.fieldTypes[`this.${propName}`] = member.value.callee.name;
                }

                if (member.static) {
                    cls.staticProperties.push(propInfo);
                    const relData = extractStaticRelations(propName, member.value, source);
                    if (relData !== null) {
                        if (propName === 'FONCTIONNALITES') cls.relations.fonctionnalites = relData;
                        else if (propName === 'PARAMETRES_OBJET') cls.relations.parametresObjet = relData;
                        else if (propName === 'ATTRIBUTS_OBJET') cls.relations.attributsObjet = relData;
                        else if (propName === 'classeObjetsForumContenus') cls.relations.classeContenue = relData;
                        else if (propName === 'LOCATION_HISTORY') cls.relations.locations = relData;
                    }
                } else {
                    cls.instanceProperties.push(propInfo);
                }
            } else if (member.type === 'MethodDefinition') {
                const methodName = getPropName(member.key, member.computed);
                const fnNode = member.value;
                const params = (fnNode.params || []).map(p => formatParamNode(p, source));
                const localBindings = { ...cls.fieldTypes, ...extractLocalTypeBindings(fnNode, memberDoc, source) };
                const methodListeners = [];
                const stmts = fnNode.body ? fnNode.body.body : [];

                if (member.kind === 'constructor') {
                    // Extract documented `this._x = ...` assignments in constructor
                    for (const s of stmts) {
                        if (s.type === 'ExpressionStatement' && s.expression.type === 'AssignmentExpression' &&
                            s.expression.left.type === 'MemberExpression' && s.expression.left.object.type === 'ThisExpression') {
                            const fName = getPropName(s.expression.left.property, s.expression.left.computed);
                            const fDoc = findPrecedingJsDoc(s.start, comments, source, false);
                            let rhs = s.expression.right;
                            if (rhs.type === 'NewExpression' && rhs.callee && rhs.callee.type === 'Identifier') {
                                cls.fieldTypes[`this.${fName}`] = rhs.callee.name;
                                localBindings[`this.${fName}`] = rhs.callee.name;
                            } else if (fDoc && fDoc.type) {
                                cls.fieldTypes[`this.${fName}`] = fDoc.type.replace(/\|null|\|undefined/g, '').trim();
                            }
                            if (fName && !cls.instanceProperties.some(p => p.name === fName)) {
                                cls.instanceProperties.push({
                                    name: fName,
                                    static: false,
                                    private: fName.startsWith('#') || fName.startsWith('_') || (fDoc && fDoc.isPrivate),
                                    value: snippet(s.expression.right, source, 100),
                                    line: s.loc ? s.loc.start.line : 0,
                                    jsdoc: fDoc
                                });
                            }
                        }
                    }
                }

                const ir = extractStatementsIr(stmts, source, comments, localBindings, name, methodName, methodListeners);
                result.listeners.push(...methodListeners);

                const isPrivate = methodName.startsWith('#') || (memberDoc && memberDoc.isPrivate);
                const mInfo = {
                    name: methodName,
                    kind: member.kind, // 'constructor' | 'method' | 'get' | 'set'
                    static: Boolean(member.static),
                    async: Boolean(fnNode.async),
                    private: isPrivate,
                    protected: Boolean(memberDoc && memberDoc.isProtected),
                    override: Boolean(memberDoc && memberDoc.isOverride),
                    params,
                    line: member.loc ? member.loc.start.line : 0,
                    jsdoc: memberDoc,
                    localBindings,
                    ir
                };

                if (member.kind === 'constructor') {
                    cls.constructorInfo = mInfo;
                } else {
                    cls.methods.push(mInfo);
                }
            }
        }
        result.classes.push(cls);
    }

    // Walk top-level statements
    for (const stmt of ast.body) {
        if (stmt.type === 'ClassDeclaration') {
            extractClassNode(stmt, stmt.start);
        } else if (stmt.type === 'ExpressionStatement') {
            const expr = stmt.expression;
            // Utils.register(class X ...)
            if (expr.type === 'CallExpression' && expr.callee.type === 'MemberExpression' &&
                expr.callee.object.type === 'Identifier' && expr.callee.object.name === 'Utils' &&
                getPropName(expr.callee.property) === 'register' &&
                expr.arguments[0] && expr.arguments[0].type === 'ClassExpression') {
                extractClassNode(expr.arguments[0], stmt.start);
                continue;
            }

            // main.js IIFE: !async function() { ... }()
            let fnExpr = null;
            if (expr.type === 'UnaryExpression' && expr.argument.type === 'CallExpression' &&
                (expr.argument.callee.type === 'FunctionExpression' || expr.argument.callee.type === 'ArrowFunctionExpression')) {
                fnExpr = expr.argument.callee;
            } else if (expr.type === 'CallExpression' &&
                (expr.callee.type === 'FunctionExpression' || expr.callee.type === 'ArrowFunctionExpression')) {
                fnExpr = expr.callee;
            }

            if (fnExpr && fnExpr.body && fnExpr.body.type === 'BlockStatement') {
                const iifeBindings = {};
                const iifeListeners = [];
                for (const innerStmt of fnExpr.body.body) {
                    if (innerStmt.type === 'FunctionDeclaration' && innerStmt.id) {
                        const fDoc = findPrecedingJsDoc(innerStmt.start, comments, source, false);
                        const lb = extractLocalTypeBindings(innerStmt, fDoc, source);
                        const fnListeners = [];
                        const ir = extractStatementsIr(innerStmt.body.body, source, comments, lb, null, innerStmt.id.name, fnListeners);
                        result.listeners.push(...fnListeners);
                        result.functions.push({
                            name: innerStmt.id.name,
                            async: Boolean(innerStmt.async),
                            params: innerStmt.params.map(p => formatParamNode(p, source)),
                            line: innerStmt.loc ? innerStmt.loc.start.line : 0,
                            jsdoc: fDoc,
                            localBindings: lb,
                            ir
                        });
                    } else if (innerStmt.type === 'ExpressionStatement' && innerStmt.expression.type === 'AssignmentExpression') {
                        const left = innerStmt.expression.left;
                        let right = innerStmt.expression.right;
                        const aDoc = findPrecedingJsDoc(innerStmt.start, comments, source, false);
                        if (left.type === 'MemberExpression' && left.object.type === 'Identifier' && left.object.name === 'window') {
                            const gName = getPropName(left.property, left.computed);
                            if (gName && aDoc) {
                                result.constants.push({
                                    name: `window.${gName}`,
                                    kind: 'global',
                                    value: snippet(right, source, 100),
                                    line: innerStmt.loc ? innerStmt.loc.start.line : 0,
                                    jsdoc: aDoc
                                });
                            }
                            if (right.type === 'AwaitExpression') right = right.argument;
                            if (right.type === 'NewExpression' && right.callee && right.callee.type === 'Identifier' && gName) {
                                result.globalInstances[gName] = right.callee.name;
                                iifeBindings[gName] = right.callee.name;
                                iifeBindings[`window.${gName}`] = right.callee.name;
                            }
                        }
                    } else if (innerStmt.type === 'VariableDeclaration') {
                        const vDoc = findPrecedingJsDoc(innerStmt.start, comments, source, false);
                        if (vDoc) {
                            for (const decl of innerStmt.declarations) {
                                if (!decl.id || decl.id.type !== 'Identifier') continue;
                                result.constants.push({
                                    name: decl.id.name,
                                    kind: innerStmt.kind,
                                    value: decl.init ? snippet(decl.init, source, 100) : 'undefined',
                                    line: innerStmt.loc ? innerStmt.loc.start.line : 0,
                                    jsdoc: vDoc
                                });
                            }
                        }
                    }
                }
                if (toPosix(relPath) === 'js/main.js') {
                    result.mainEntryIr = extractStatementsIr(fnExpr.body.body, source, comments, iifeBindings, null, 'main()', iifeListeners);
                    result.listeners.push(...iifeListeners);
                }
                continue;
            }

            // Top-level listener registrations or $j.fn.onActionSecurisee = ...
            const topListeners = [];
            const topCalls = [];
            collectCallsInExpr(expr, source, false, topCalls, topListeners, comments, {}, null, path.basename(relPath, '.js'));
            result.listeners.push(...topListeners);
        } else if (stmt.type === 'FunctionDeclaration' && stmt.id) {
            const fDoc = findPrecedingJsDoc(stmt.start, comments, source, false);
            const lb = extractLocalTypeBindings(stmt, fDoc, source);
            const fnListeners = [];
            const ir = extractStatementsIr(stmt.body.body, source, comments, lb, null, stmt.id.name, fnListeners);
            result.listeners.push(...fnListeners);
            result.functions.push({
                name: stmt.id.name,
                async: Boolean(stmt.async),
                params: stmt.params.map(p => formatParamNode(p, source)),
                line: stmt.loc ? stmt.loc.start.line : 0,
                jsdoc: fDoc,
                localBindings: lb,
                ir
            });
        } else if (stmt.type === 'VariableDeclaration') {
            const vDoc = findPrecedingJsDoc(stmt.start, comments, source, false);
            for (const decl of stmt.declarations) {
                if (!decl.id || decl.id.type !== 'Identifier') continue;
                const vName = decl.id.name;
                // Ignore library aliases or internal noise unless documented or in constants.js / background.js / bridge.js
                const isConstFile = toPosix(relPath) === 'js/constants.js' || toPosix(relPath) === 'js/background.js' || toPosix(relPath) === 'js/bridge.js';
                if (vDoc || isConstFile || stmt.kind === 'const') {
                    result.constants.push({
                        name: vName,
                        kind: stmt.kind,
                        value: decl.init ? snippet(decl.init, source, 100) : 'undefined',
                        line: stmt.loc ? stmt.loc.start.line : 0,
                        jsdoc: vDoc
                    });
                }
            }
        }
    }

    return result;
}

// ---------------------------------------------------------------------------
// Incremental Cache Manager
// ---------------------------------------------------------------------------
/**
 * Charge les fichiers JS sources (bundle_sources.json + socle) avec cache AST incrémentale.
 *
 * @param {Object} opts - Options (force pour forcer la re-analyse).
 * @returns {Object} {parsedFiles, docGuides, stats}.
 */
function loadSourceFiles(opts) {
    const bundleCfg = JSON.parse(fs.readFileSync(path.join(BASE_DIR, 'bundle_sources.json'), 'utf8'));
    const jsList = [];
    const seen = new Set();

    for (const rel of (bundleCfg.js || [])) {
        const p = toPosix(rel);
        if (p.startsWith('js/lib/')) continue;
        if (!seen.has(p) && fs.existsSync(path.join(BASE_DIR, p))) {
            seen.add(p);
            jsList.push(p);
        }
    }
    for (const socleFile of ['js/background.js', 'js/bridge.js']) {
        if (!seen.has(socleFile) && fs.existsSync(path.join(BASE_DIR, socleFile))) {
            seen.add(socleFile);
            jsList.push(socleFile);
        }
    }

    ensureDir(AST_CACHE_DIR);
    const cacheIndexPath = path.join(CACHE_DIR, 'index.json');
    let cacheIndex = {};
    if (!opts.force && fs.existsSync(cacheIndexPath)) {
        try {
            cacheIndex = JSON.parse(fs.readFileSync(cacheIndexPath, 'utf8'));
        } catch (e) {
            cacheIndex = {};
        }
    }

    const nextCacheIndex = {};
    const parsedFiles = [];
    let reParsedCount = 0;
    let cachedCount = 0;

    for (const rel of jsList) {
        const abs = path.join(BASE_DIR, rel);
        const content = fs.readFileSync(abs, 'utf8');
        const hash = sha256(`${PARSER_VERSION}:${content}`);
        const cacheFileName = rel.replace(/[^A-Za-z0-9_.-]/g, '__') + '.json';
        const cacheFilePath = path.join(AST_CACHE_DIR, cacheFileName);

        const prev = cacheIndex[rel];
        if (!opts.force && prev && prev.hash === hash && fs.existsSync(cacheFilePath)) {
            try {
                const cachedData = JSON.parse(fs.readFileSync(cacheFilePath, 'utf8'));
                parsedFiles.push(cachedData);
                nextCacheIndex[rel] = prev;
                cachedCount++;
                continue;
            } catch (e) {
                // Fall through to re-parse
            }
        }

        const analyzed = analyzeFile(rel, content);
        fs.writeFileSync(cacheFilePath, JSON.stringify(analyzed), 'utf8');
        nextCacheIndex[rel] = { hash, cacheFile: cacheFileName };
        parsedFiles.push(analyzed);
        reParsedCount++;
    }

    // Prune stale cache files
    const expectedCacheFiles = new Set(Object.values(nextCacheIndex).map(v => v.cacheFile));
    for (const entry of fs.readdirSync(AST_CACHE_DIR)) {
        if (!expectedCacheFiles.has(entry)) {
            fs.unlinkSync(path.join(AST_CACHE_DIR, entry));
        }
    }
    fs.writeFileSync(cacheIndexPath, JSON.stringify(nextCacheIndex, null, 2), 'utf8');

    return {
        parsedFiles,
        docGuides: (bundleCfg.docs || []).map(toPosix),
        stats: { totalJs: jsList.length, reParsedCount, cachedCount }
    };
}

// ---------------------------------------------------------------------------
// Markdown Formatting helpers
// ---------------------------------------------------------------------------
/**
 * Échappe une cellule de tableau Markdown (pipe, retours à la ligne).
 *
 * @param {string} text - Texte brut.
 * @returns {string} Cellule Markdown sûre.
 */
function mdEscapeCell(text) {
    if (!text) return '—';
    return String(text)
        .replace(/\|/g, '\\|')
        .replace(/\r?\n/g, ' ')
        .trim() || '—';
}

/**
 * Formate un type pour l'affichage entre backticks, en échappant ` et |.
 *
 * @param {string} typeStr - Type brut (ex. `{string}`).
 * @returns {string} Type formaté pour Markdown.
 */
function mdTypeCode(typeStr) {
    if (!typeStr) return '—';
    return `\`${String(typeStr).replace(/`/g, '\\`').replace(/\|/g, '\\|')}\``;
}

/**
 * Convertit un nom en identifiant Mermaid sûr (remplace les caractères non alphanumériques).
 *
 * @param {string} str - Nom brut.
 * @returns {string} Identifiant Mermaid sûr.
 */
function sanitizeMermaidId(str) {
    let id = String(str || 'node').replace(/[^A-Za-z0-9_]/g, '_');
    if (/^[0-9]/.test(id)) id = 'N_' + id;
    if (id === 'end' || id === 'class' || id === 'subgraph' || id === 'style' || id === 'click') {
        id = 'n_' + id;
    }
    return id || 'N_node';
}

/**
 * Nettoie et tronque une étiquette pour les diagrammes Mermaid.
 *
 * @param {string} str - Étiquette brute.
 * @param {number} [maxLen=70] - Longueur maximale de l'étiquette.
 * @returns {string} Étiquette sûre pour Mermaid.
 */
function sanitizeMermaidLabel(str, maxLen = 70) {
    let s = String(str || '')
        .replace(/\r?\n/g, ' ')
        .replace(/"/g, "'")
        .replace(/\[/g, '(')
        .replace(/\]/g, ')')
        .replace(/\{/g, '(')
        .replace(/\}/g, ')')
        .replace(/;/g, ',')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\s+/g, ' ')
        .trim();
    if (s.length > maxLen) {
        s = s.slice(0, maxLen - 3) + '...';
    }
    return s || '...';
}

/**
 * Formate la signature d'une méthode (static/async/kind + paramètres).
 *
 * @param {Object} m - Informations de la méthode.
 * @param {string|null} [className=null] - Nom de la classe (pour le constructeur).
 * @returns {string} Signature formatée.
 */
function formatMethodSignature(m, className = null) {
    const parts = [];
    if (m.static) parts.push('static');
    if (m.async) parts.push('async');
    if (m.kind === 'get') parts.push('get');
    if (m.kind === 'set') parts.push('set');
    const prefix = parts.length ? parts.join(' ') + ' ' : '';
    const fnName = m.kind === 'constructor' ? `constructor` : m.name;
    return `${prefix}${fnName}(${(m.params || []).join(', ')})`;
}

/**
 * Génère la section Markdown d'une méthode (titre, badges, description, paramètres, retour).
 *
 * @param {Object} m - Informations de la méthode.
 * @param {string} [headingLevel='###'] - Niveau de titre Markdown.
 * @returns {string} Markdown de la méthode.
 */
function renderMethodMd(m, headingLevel = '###') {
    const lines = [];
    const badges = [];
    if (m.static) badges.push('`static`');
    if (m.async) badges.push('`async`');
    if (m.private) badges.push('`private`');
    if (m.protected) badges.push('`protected`');
    if (m.override) badges.push('`override`');
    if (m.kind === 'get') badges.push('`getter`');
    if (m.kind === 'set') badges.push('`setter`');

    const title = m.kind === 'constructor' ? 'constructor' : m.name;
    lines.push(`${headingLevel} \`${title}(${(m.params || []).join(', ')})\``);
    lines.push('');
    if (badges.length) {
        lines.push(`${badges.join(' ')} — *ligne ${m.line}*`);
        lines.push('');
    }
    if (m.jsdoc && m.jsdoc.description) {
        lines.push(m.jsdoc.description);
        lines.push('');
    }
    lines.push('```js');
    lines.push(formatMethodSignature(m));
    lines.push('```');
    lines.push('');

    if (m.jsdoc && m.jsdoc.params && m.jsdoc.params.length > 0) {
        lines.push('**Paramètres :**');
        lines.push('');
        lines.push('| Nom | Type | Optionnel | Description |');
        lines.push('|---|---|---|---|');
        for (const p of m.jsdoc.params) {
            const opt = p.optional ? (p.defaultValue !== null ? `Oui (\`${p.defaultValue}\`)` : 'Oui') : 'Non';
            lines.push(`| \`${mdEscapeCell(p.name)}\` | ${mdTypeCode(p.type)} | ${opt} | ${mdEscapeCell(p.description)} |`);
        }
        lines.push('');
    }
    if (m.jsdoc && m.jsdoc.returns) {
        lines.push(`**Retour :** ${mdTypeCode(m.jsdoc.returns.type)}${m.jsdoc.returns.description ? ' — ' + m.jsdoc.returns.description : ''}`);
        lines.push('');
    }
    if (m.jsdoc && m.jsdoc.throws && m.jsdoc.throws.length > 0) {
        for (const th of m.jsdoc.throws) {
            lines.push(`**Exception :** ${mdTypeCode(th.type)}${th.description ? ' — ' + th.description : ''}`);
            lines.push('');
        }
    }
    return lines.join('\n');
}

/**
 * Génère la page API d'une classe (en-têtes, propriétés, constructeur, méthodes).
 *
 * @param {Object} cls - Informations de la classe.
 * @param {Map} classRegistry - Registre des classes (pour les liens).
 * @param {Map} subClassesMap - Registre des sous-classes par classe parente.
 * @returns {string} Markdown de la page de classe.
 */
function renderClassPage(cls, classRegistry, subClassesMap) {
    const lines = [];
    // Chemin de la page API courante, utilisé pour calculer les liens relatifs
    const currentRel = classApiRelPath(cls.file, cls.name);
    // Lien Markdown vers la page API d'une classe (par son nom), relatif à la page courante
    const classLink = (name) => {
        const c = classRegistry.get(name);
        if (!c) return `\`${name}\``;
        return `[${c.name}](${mdLinkRel(currentRel, classApiRelPath(c.file, c.name))})`;
    };
    lines.push(`# ${cls.name}`);
    lines.push('');
    lines.push(`**Fichier source :** \`${cls.file}\` (ligne ${cls.line})  `);
    lines.push(`**Catégorie :** \`${cls.category}\`  `);
    if (cls.superClass) {
        const parentLink = classLink(cls.superClass);
        lines.push(`**Hérite de :** ${parentLink}  `);
    }
    const children = subClassesMap.get(cls.name) || [];
    if (children.length > 0) {
        const links = children.slice().sort().map(childName => classLink(childName));
        lines.push(`**Sous-classes :** ${links.join(', ')}  `);
    }
    lines.push('');

    if (cls.jsdoc && cls.jsdoc.description) {
        lines.push(cls.jsdoc.description);
        lines.push('');
    }

    // Outiiil declarative links summary
    const hasRelations = cls.relations.fonctionnalites || cls.relations.parametresObjet ||
        cls.relations.attributsObjet || cls.relations.classeContenue || cls.relations.locations;
    if (hasRelations) {
        lines.push('## Configuration déclarative (Framework Outiiil)');
        lines.push('');
        if (cls.relations.locations && cls.relations.locations.length > 0) {
            lines.push('- **Lieux de stockage (`LOCATION_HISTORY`) :**');
            for (const loc of cls.relations.locations) {
                lines.push(`  - Section \`${loc.section || '?'}\` — visibilité \`${loc.visibilite || '?'}\`, lieu \`${loc.lieu || '?'}\``);
            }
        }
        if (cls.relations.classeContenue) {
            const link = classLink(cls.relations.classeContenue);
            lines.push(`- **Sous-objets contenus (\`classeObjetsForumContenus\`) :** ${link}`);
        }
        if (cls.relations.fonctionnalites) {
            lines.push('- **Fonctionnalités (`FONCTIONNALITES`) :**');
            for (const item of cls.relations.fonctionnalites) {
                if (item.kind === 'class') {
                    const link = classLink(item.name);
                    lines.push(`  - Classe : ${link}`);
                } else {
                    lines.push(`  - Méthode locale : \`${item.name}()\``);
                }
            }
        }
        if (cls.relations.parametresObjet) {
            lines.push('- **Paramètres (`PARAMETRES_OBJET`) :**');
            cls.relations.parametresObjet.forEach((verList, idx) => {
                const links = verList.map(pName => classLink(pName));
                lines.push(`  - Version ${idx} : ${links.join(', ')}`);
            });
        }
        if (cls.relations.attributsObjet && cls.relations.attributsObjet.length > 0) {
            const links = cls.relations.attributsObjet.map(aName => classLink(aName));
            lines.push(`- **Attributs (\`ATTRIBUTS_OBJET\`) :** ${links.join(', ')}`);
        }
        lines.push('');
    }

    // Link to dynamic flowchart and class diagram if Page
    if (cls.superClass === 'Page') {
        const classDiagramRel = mdLinkRel(currentRel, `diagrammes/classes/pages/${cls.name}.md`);
        const flowPageRel = mdLinkRel(currentRel, `diagrammes/flux/pages/${cls.name}.md`);
        lines.push(`> **Diagramme de classes :** [Classes de la page ${cls.name}](${classDiagramRel})  `);
        lines.push(`> **Flux d'exécution :** [Diagramme de chargement de la page ${cls.name}](${flowPageRel})`);
        lines.push('');
    }

    if (cls.staticProperties.length > 0) {
        lines.push('## Propriétés statiques');
        lines.push('');
        lines.push('| Nom | Type | Valeur par défaut | Description |');
        lines.push('|---|---|---|---|');
        for (const p of cls.staticProperties) {
            const t = p.jsdoc && p.jsdoc.type ? p.jsdoc.type : '';
            const desc = p.jsdoc && p.jsdoc.description ? p.jsdoc.description : '';
            lines.push(`| \`${p.name}\` | ${mdTypeCode(t)} | \`${mdEscapeCell(p.value)}\` | ${mdEscapeCell(desc)} |`);
        }
        lines.push('');
    }

    if (cls.instanceProperties.length > 0) {
        lines.push('## Propriétés d\'instance');
        lines.push('');
        lines.push('| Nom | Visibilité | Type | Valeur initiale | Description |');
        lines.push('|---|---|---|---|---|');
        for (const p of cls.instanceProperties) {
            const vis = p.private ? '`private`' : 'public';
            const t = p.jsdoc && p.jsdoc.type ? p.jsdoc.type : '';
            const desc = p.jsdoc && p.jsdoc.description ? p.jsdoc.description : '';
            lines.push(`| \`${p.name}\` | ${vis} | ${mdTypeCode(t)} | \`${mdEscapeCell(p.value)}\` | ${mdEscapeCell(desc)} |`);
        }
        lines.push('');
    }

    if (cls.constructorInfo) {
        lines.push('## Constructeur');
        lines.push('');
        lines.push(renderMethodMd(cls.constructorInfo, '###'));
    }

    const publicMethods = cls.methods.filter(m => !m.private);
    const privateMethods = cls.methods.filter(m => m.private);

    if (publicMethods.length > 0) {
        lines.push('## Méthodes publiques et protégées');
        lines.push('');
        for (const m of publicMethods) {
            lines.push(renderMethodMd(m, '###'));
        }
    }

    if (privateMethods.length > 0) {
        lines.push('## Méthodes privées (`#`)');
        lines.push('');
        for (const m of privateMethods) {
            lines.push(renderMethodMd(m, '###'));
        }
    }

    return lines.join('\n');
}

/**
 * Génère la page API d'un fichier global (typedefs, constantes, fonctions).
 *
 * @param {Object} fileRec - Analyse du fichier.
 * @returns {string} Markdown de la page.
 */
function renderGlobalFilePage(fileRec) {
    const lines = [];
    const baseName = path.basename(fileRec.file, '.js');
    lines.push(`# ${baseName} (\`${fileRec.file}\`)`);
    lines.push('');

    if (fileRec.typedefs.length > 0) {
        lines.push('## Types définis (`@typedef`)');
        lines.push('');
        for (const td of fileRec.typedefs) {
            lines.push(`### \`${td.name}\` (${mdTypeCode(td.type)})`);
            lines.push('');
            if (td.description) {
                lines.push(td.description);
                lines.push('');
            }
            if (td.properties.length > 0) {
                lines.push('| Propriété | Type | Optionnel | Description |');
                lines.push('|---|---|---|---|');
                for (const p of td.properties) {
                    lines.push(`| \`${mdEscapeCell(p.name)}\` | ${mdTypeCode(p.type)} | ${p.optional ? 'Oui' : 'Non'} | ${mdEscapeCell(p.description)} |`);
                }
                lines.push('');
            }
        }
    }

    if (fileRec.constants.length > 0) {
        lines.push('## Constantes et variables globales');
        lines.push('');
        lines.push('| Nom | Déclaration | Type | Valeur | Description |');
        lines.push('|---|---|---|---|---|');
        for (const c of fileRec.constants) {
            const t = c.jsdoc && c.jsdoc.type ? c.jsdoc.type : '';
            const desc = c.jsdoc && c.jsdoc.description ? c.jsdoc.description : '';
            lines.push(`| \`${c.name}\` | \`${c.kind}\` | ${mdTypeCode(t)} | \`${mdEscapeCell(c.value)}\` | ${mdEscapeCell(desc)} |`);
        }
        lines.push('');
    }

    if (fileRec.functions.length > 0) {
        lines.push('## Fonctions');
        lines.push('');
        for (const f of fileRec.functions) {
            lines.push(renderMethodMd(f, '###'));
        }
    }

    if (fileRec.constants.length === 0 && fileRec.functions.length === 0 && fileRec.typedefs.length === 0) {
        lines.push('*Aucune fonction ou constante globale déclarée directement au niveau module.*');
        lines.push('');
    }

    return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Class Diagram Generators (Mermaid classDiagram)
// ---------------------------------------------------------------------------
/**
 * Normalise un type pour Mermaid (supprime accolades, backticks, etc.).
 *
 * @param {string} typeStr - Type brut.
 * @returns {string} Type simplifié pour Mermaid.
 */
function sanitizeMermaidType(typeStr) {
    if (!typeStr) return 'any';
    let s = String(typeStr);
    let prev;
    do {
        prev = s;
        s = s.replace(/\{[^{}]*\}/g, 'Object');
    } while (s !== prev);
    s = s
        .replace(/`/g, '')
        .replace(/</g, '~')
        .replace(/>/g, '~')
        .replace(/\|/g, '/')
        .replace(/\*/g, 'any')
        .replace(/\s+/g, '')
        .trim();
    if (s.length > 40) s = s.slice(0, 37) + '...';
    return s || 'any';
}

/**
 * Formate un nœud de classe Mermaid (nom, propriétés statiques, méthodes publiques).
 *
 * @param {Object} cls - Informations de la classe.
 * @param {boolean} [includeMembers=true] - Inclure les membres de la classe.
 * @returns {string} Lignes du nœud de classe.
 */
function formatClassNodeForDiagram(cls, includeMembers = true) {
    const lines = [];
    const safeName = sanitizeMermaidId(cls.name);
    lines.push(`    class ${safeName} {`);
    if (includeMembers) {
        for (const p of cls.staticProperties.slice(0, 6)) {
            const t = p.jsdoc && p.jsdoc.type ? sanitizeMermaidType(p.jsdoc.type) : 'any';
            lines.push(`        +${t} ${p.name}$`);
        }
        for (const m of cls.methods.filter(x => !x.private).slice(0, 8)) {
            const vis = m.protected ? '#' : '+';
            const ret = m.jsdoc && m.jsdoc.returns && m.jsdoc.returns.type
                ? ' ' + sanitizeMermaidType(m.jsdoc.returns.type)
                : '';
            lines.push(`        ${vis}${m.name}()${m.static ? '$' : ''}${ret}`);
        }
    }
    lines.push('    }');
    return lines.join('\n');
}

/**
 * Choisit l'orientation d'un diagramme de classes selon le nombre de nœuds et arêtes.
 *
 * @param {Set} nodes - Nœuds du diagramme.
 * @param {Array<Object>} edges - Arêtes du diagramme.
 * @param {boolean} hasDetailedNodes - Indique si les nœuds sont détaillés.
 * @returns {'LR'|'TD'} Orientation choisie.
 */
function chooseClassDiagramDirection(nodes, edges, hasDetailedNodes) {
    const outDegree = new Map();
    const inDegree = new Map();
    for (const n of nodes) {
        outDegree.set(n, 0);
        inDegree.set(n, 0);
    }
    for (const e of edges) {
        if (e.from) outDegree.set(e.from, (outDegree.get(e.from) || 0) + 1);
        if (e.to) inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
    }
    let maxFanOut = 0;
    let rootCount = 0;
    for (const n of nodes) {
        const deg = Math.max(outDegree.get(n) || 0, inDegree.get(n) || 0);
        if (deg > maxFanOut) maxFanOut = deg;
        if ((inDegree.get(n) || 0) === 0) rootCount++;
    }
    const nodeCount = nodes.size;
    if (maxFanOut >= 4 || nodeCount >= 8 || (hasDetailedNodes && (maxFanOut >= 3 || nodeCount >= 5 || rootCount >= 3))) {
        return 'LR';
    }
    return 'TD';
}

/**
 * Génère le bloc Mermaid d'un diagramme de classes (classDiagram + direction).
 *
 * @param {string} heading - Titre du diagramme.
 * @param {Array<string>} nodeLines - Lignes de nœuds de classe.
 * @param {Array<Object>} edges - Arêtes du diagramme.
 * @param {boolean} hasDetailedNodes - Indique si les nœuds sont détaillés.
 * @returns {string} Bloc Markdown Mermaid.
 */
function buildClassDiagramMd(heading, nodeLines, edges, hasDetailedNodes) {
    const nodes = new Set();
    for (const nl of nodeLines) {
        const m = nl.match(/^\s*class\s+([A-Za-z0-9_$-]+)/);
        if (m) nodes.add(m[1]);
    }
    for (const e of edges) {
        if (e.from) nodes.add(e.from);
        if (e.to) nodes.add(e.to);
    }
    const direction = chooseClassDiagramDirection(nodes, edges, hasDetailedNodes);
    const lines = [heading, '', '```mermaid', 'classDiagram'];
    if (direction === 'LR') {
        lines.push('    direction LR');
    }
    for (const nl of nodeLines) {
        lines.push(nl);
    }
    for (const e of edges) {
        lines.push(e.line);
    }
    lines.push('```', '');
    return lines.join('\n');
}

/**
 * Génère les diagrammes de classes (framework, par page, boîtes/autres, par objet).
 *
 * @param {Array<Object>} allClasses - Toutes les classes analysées.
 * @param {Map} classRegistry - Registre des classes (pour les liens).
 * @returns {Array<Object>} Liste de diagrammes ({relPath, title, content}).
 */
function generateClassDiagrams(allClasses, classRegistry) {
    const diagrams = [];

    // 1. Framework core
    const frameworkClasses = allClasses.filter(c => c.category === 'framework');
    {
        const nodeLines = frameworkClasses.map(cls => formatClassNodeForDiagram(cls, true));
        const edges = [];
        for (const cls of frameworkClasses) {
            if (cls.superClass && (classRegistry.has(cls.superClass) || cls.superClassFromAst)) {
                const from = sanitizeMermaidId(cls.superClass);
                const to = sanitizeMermaidId(cls.name);
                edges.push({ from, to, line: `    ${from} <|-- ${to}` });
            }
        }
        edges.push({ from: 'Page', to: 'FonctionnaliteAlliance', line: '    Page o-- FonctionnaliteAlliance : FONCTIONNALITES' });
        edges.push({ from: 'ObjetForum', to: 'ParametreObjetForum', line: '    ObjetForum *-- ParametreObjetForum : PARAMETRES_OBJET' });
        edges.push({ from: 'ObjetForum', to: 'AttributObjet', line: '    ObjetForum *-- AttributObjet : ATTRIBUTS_OBJET' });
        edges.push({ from: 'ObjetForum', to: 'ObjetForum', line: '    ObjetForum o-- ObjetForum : classeObjetsForumContenus' });
        edges.push({ from: 'FonctionnaliteAlliance', to: 'Page', line: '    FonctionnaliteAlliance --> Page : page' });
        edges.push({ from: 'FonctionnaliteAlliance', to: 'Transaction', line: '    FonctionnaliteAlliance ..> Transaction : executerTransaction' });
        diagrams.push({
            relPath: 'diagrammes/classes/framework.md',
            title: 'Framework',
            content: buildClassDiagramMd('# Diagramme de classes — Framework', nodeLines, edges, true)
        });
    }

    // 2. One focused diagram per Page subclass (Page + FONCTIONNALITES)
    const pageClasses = allClasses.filter(c => c.category === 'page');
    for (const pCls of pageClasses) {
        const nodeLines = [];
        const edges = [];
        const addedNodes = new Set();

        if (pCls.superClass) {
            const sup = sanitizeMermaidId(pCls.superClass);
            if (!addedNodes.has(sup)) {
                addedNodes.add(sup);
                nodeLines.push(`    class ${sup}`);
            }
            const pName = sanitizeMermaidId(pCls.name);
            edges.push({ from: sup, to: pName, line: `    ${sup} <|-- ${pName}` });
        }
        addedNodes.add(sanitizeMermaidId(pCls.name));
        nodeLines.push(formatClassNodeForDiagram(pCls, true));

        if (pCls.relations.fonctionnalites) {
            const pName = sanitizeMermaidId(pCls.name);
            for (const item of pCls.relations.fonctionnalites) {
                if (item.kind !== 'class' || !classRegistry.has(item.name)) continue;
                const featCls = classRegistry.get(item.name);
                const fName = sanitizeMermaidId(featCls.name);
                if (featCls.superClass) {
                    const fSup = sanitizeMermaidId(featCls.superClass);
                    if (!addedNodes.has(fSup)) {
                        addedNodes.add(fSup);
                        nodeLines.push(`    class ${fSup}`);
                    }
                    edges.push({ from: fSup, to: fName, line: `    ${fSup} <|-- ${fName}` });
                }
                if (!addedNodes.has(fName)) {
                    addedNodes.add(fName);
                    nodeLines.push(formatClassNodeForDiagram(featCls, true));
                }
                edges.push({ from: pName, to: fName, line: `    ${pName} *-- ${fName} : FONCTIONNALITES` });
            }
        }

        diagrams.push({
            relPath: `diagrammes/classes/pages/${pCls.name}.md`,
            title: pCls.name,
            content: buildClassDiagramMd(`# Diagramme de classes — Page \`${pCls.name}\``, nodeLines, edges, true)
        });
    }

    // 3. Boîtes & Autres (Boite déjà détaillée dans le diagramme Framework)
    const boiteAutreClasses = allClasses.filter(c => c.category === 'boite' || c.category === 'autre');
    {
        const nodeLines = ['    class Boite'];
        const edges = [];
        for (const cls of boiteAutreClasses) {
            nodeLines.push(formatClassNodeForDiagram(cls, true));
            if (cls.superClass) {
                const sup = sanitizeMermaidId(cls.superClass);
                const name = sanitizeMermaidId(cls.name);
                edges.push({ from: sup, to: name, line: `    ${sup} <|-- ${name}` });
            }
        }
        diagrams.push({
            relPath: 'diagrammes/classes/boites-autres.md',
            title: 'Boîtes et Autres',
            content: buildClassDiagramMd('# Diagramme de classes — Boîtes et Classes métier', nodeLines, edges, true)
        });
    }

    // 4. One focused diagram per ObjetForum (hierarchy + PARAMETRES_OBJET + ATTRIBUTS_OBJET + classeObjetsForumContenus)
    const objetClasses = allClasses.filter(c => c.category === 'objet');
    for (const objCls of objetClasses) {
        const nodeLines = [`    class ${sanitizeMermaidId(objCls.superClass || 'ObjetForum')}`, formatClassNodeForDiagram(objCls, true)];
        const edges = [];
        const objName = sanitizeMermaidId(objCls.name);

        if (objCls.superClass) {
            const sup = sanitizeMermaidId(objCls.superClass);
            edges.push({ from: sup, to: objName, line: `    ${sup} <|-- ${objName}` });
        }
        if (objCls.relations.classeContenue) {
            const child = sanitizeMermaidId(objCls.relations.classeContenue);
            const childCls = classRegistry.get(objCls.relations.classeContenue);
            if (childCls) {
                nodeLines.push(formatClassNodeForDiagram(childCls, true));
                if (childCls.superClass) {
                    const sup = sanitizeMermaidId(childCls.superClass);
                    edges.push({ from: sup, to: child, line: `    ${sup} <|-- ${child}` });
                }
            }
            edges.push({ from: objName, to: child, line: `    ${objName} *-- ${child} : contient` });
        }
        const addedParams = new Set();
        if (objCls.relations.parametresObjet) {
            for (const verList of objCls.relations.parametresObjet) {
                for (const pName of verList) {
                    if (addedParams.has(pName)) continue;
                    addedParams.add(pName);
                    const safeP = sanitizeMermaidId(pName);
                    const pCls = classRegistry.get(pName);
                    if (pCls) {
                        nodeLines.push(formatClassNodeForDiagram(pCls, true));
                        if (pCls.superClass) {
                            const sup = sanitizeMermaidId(pCls.superClass);
                            edges.push({ from: sup, to: safeP, line: `    ${sup} <|-- ${safeP}` });
                        }
                    }
                    edges.push({ from: objName, to: safeP, line: `    ${objName} *-- ${safeP} : paramètre` });
                }
            }
        }
        if (objCls.relations.attributsObjet) {
            for (const aName of objCls.relations.attributsObjet) {
                const safeA = sanitizeMermaidId(aName);
                const aCls = classRegistry.get(aName);
                if (aCls) {
                    nodeLines.push(formatClassNodeForDiagram(aCls, true));
                    if (aCls.superClass) {
                        const sup = sanitizeMermaidId(aCls.superClass);
                        edges.push({ from: sup, to: safeA, line: `    ${sup} <|-- ${safeA}` });
                    }
                }
                edges.push({ from: objName, to: safeA, line: `    ${objName} o-- ${safeA} : attribut` });
            }
        }
        diagrams.push({
            relPath: `diagrammes/classes/objets/${objCls.name}.md`,
            title: objCls.name,
            content: buildClassDiagramMd(`# Diagramme de classes — Objet \`${objCls.name}\``, nodeLines, edges, true)
        });
    }

    return diagrams;
}

// ---------------------------------------------------------------------------
// Dynamic Flowchart Generator (Mermaid flowchart TD with subgraph entry/exit)
// ---------------------------------------------------------------------------
/**
 * Génère les diagrammes de flux dynamiques (chargement global, ActionSecurisee, pages, interactions).
 *
 * @param {Array<Object>} allClasses - Toutes les classes analysées.
 * @param {Array<Object>} allFunctions - Toutes les fonctions globales.
 * @param {Object} globalInstances - Instances globales (receiver -> classe).
 * @param {number} maxDepth - Profondeur maximale d'expansion des appels.
 * @returns {Array<Object>} Liste de diagrammes de flux.
 */
function buildFlowchartGenerator(allClasses, allFunctions, globalInstances, maxDepth) {
    const classMap = new Map();
    for (const c of allClasses) classMap.set(c.name, c);

    const funcMap = new Map();
    for (const f of allFunctions) funcMap.set(f.name, f);

    function findMethodInHierarchy(className, methodName) {
        let cur = className;
        const seen = new Set();
        while (cur && !seen.has(cur)) {
            seen.add(cur);
            const cls = classMap.get(cur);
            if (!cls) break;
            const m = cls.methods.find(x => x.name === methodName);
            if (m) return { className: cls.name, method: m };
            cur = cls.superClass;
        }
        return null;
    }

    function resolveCallTarget(call, currentClass, localBindings, pageContextClass) {
        if (call.kind === 'leaf') return null;
        if (call.kind === 'new') {
            const cls = classMap.get(call.className);
            if (cls && cls.constructorInfo) {
                return { className: cls.name, thisClass: cls.name, method: cls.constructorInfo };
            }
            return null;
        }
        if (!call.method) return null;

        // Global function call
        if (!call.receiver) {
            const fn = funcMap.get(call.method);
            if (fn) return { className: null, thisClass: null, method: fn };
            return null;
        }

        let targetClass = null;
        let thisClass = null;
        if (call.receiver === 'this') {
            targetClass = currentClass;
            thisClass = currentClass;
        } else if (call.receiver === 'super') {
            const cur = classMap.get(currentClass);
            targetClass = cur ? cur.superClass : null;
            thisClass = currentClass;
        } else if (call.receiver === 'this.page' && pageContextClass) {
            targetClass = pageContextClass;
            thisClass = pageContextClass;
        } else if (classMap.has(call.receiver)) {
            targetClass = call.receiver;
            thisClass = call.receiver;
        } else if (localBindings && localBindings[call.receiver]) {
            targetClass = localBindings[call.receiver];
            thisClass = targetClass;
        } else if (globalInstances[call.receiver]) {
            targetClass = globalInstances[call.receiver];
            thisClass = targetClass;
        }

        if (targetClass) {
            const found = findMethodInHierarchy(targetClass, call.method);
            if (found) {
                return { className: found.className, thisClass: thisClass || found.className, method: found.method };
            }
        }
        return null;
    }

    function renderFlowchartForIr(title, rootClass, rootMethodName, rootParams, irList, initialBindings, pageContextClass) {
        let idCounter = 0;
        const nextId = (prefix = 'N') => `${prefix}_${++idCounter}`;
        const lines = [];

        function emitIrSequence(ir, currentClass, bindings, depth, callStack, entryNodeId) {
            let prevId = entryNodeId;
            let hasExplicitTerminal = false;

            for (const node of ir) {
                if (node.kind === 'call' || node.kind === 'new' || node.kind === 'leaf') {
                    const resolved = resolveCallTarget(node, currentClass, bindings, pageContextClass);
                    const prefixAwait = node.isAwait ? 'await ' : '';

                    if (resolved && depth < maxDepth) {
                        const effectiveClass = resolved.thisClass || resolved.className;
                        const targetKey = `${resolved.className || 'global'}.${resolved.method.kind === 'constructor' ? 'constructor' : resolved.method.name}`;
                        const displayKey = `${effectiveClass || 'global'}.${resolved.method.kind === 'constructor' ? 'constructor' : resolved.method.name}`;
                        if (!callStack.has(targetKey)) {
                            const sgId = nextId('SG');
                            const subEnter = nextId('ENT');
                            const subExit = nextId('RET');
                            const labelSig = sanitizeMermaidLabel(`${displayKey}(${(resolved.method.params || []).join(', ')})`, 65);

                            lines.push(`    subgraph ${sgId}["${labelSig}"]`);
                            lines.push(`        ${subEnter}(["Entrée ${sanitizeMermaidLabel(displayKey, 50)}"])`);

                            const nextStack = new Set(callStack);
                            nextStack.add(targetKey);
                            const mergedBindings = { ...(resolved.method.localBindings || {}) };
                            const bodyExit = emitIrSequence(
                                resolved.method.ir || [],
                                effectiveClass,
                                mergedBindings,
                                depth + 1,
                                nextStack,
                                subEnter
                            );

                            lines.push(`        ${subExit}(["Sortie ${sanitizeMermaidLabel(displayKey, 50)}"])`);
                            if (bodyExit) {
                                lines.push(`        ${bodyExit} --> ${subExit}`);
                            }
                            lines.push('    end');

                            if (prevId) {
                                const edgeLabel = node.isAwait ? 'await' : '';
                                lines.push(edgeLabel ? `    ${prevId} -->|${edgeLabel}| ${subEnter}` : `    ${prevId} --> ${subEnter}`);
                            }
                            prevId = subExit;
                            continue;
                        }
                    }

                    // Leaf call (external, unresolved receiver, cycle, or MAX_DEPTH reached)
                    const callId = nextId('C');
                    const note = resolved && depth >= maxDepth ? ' [profondeur max]' : '';
                    const lbl = sanitizeMermaidLabel(`${prefixAwait}${node.raw}${note}`);
                    lines.push(`    ${callId}["${lbl}"]`);
                    if (prevId) lines.push(`    ${prevId} --> ${callId}`);
                    prevId = callId;
                } else if (node.kind === 'subgraph') {
                    const sgId = nextId('SG');
                    const subEnter = nextId('ENT');
                    const subExit = nextId('RET');
                    lines.push(`    subgraph ${sgId}["${sanitizeMermaidLabel(node.label, 65)}"]`);
                    lines.push(`        ${subEnter}(["Entrée ${sanitizeMermaidLabel(node.shortLabel || node.label, 45)}"])`);
                    const bodyExit = emitIrSequence(node.body || [], currentClass, bindings, depth, callStack, subEnter);
                    lines.push(`        ${subExit}(["Sortie ${sanitizeMermaidLabel(node.shortLabel || node.label, 45)}"])`);
                    if (bodyExit) {
                        lines.push(`        ${bodyExit} --> ${subExit}`);
                    }
                    lines.push('    end');
                    if (prevId) {
                        lines.push(`    ${prevId} -->|await| ${subEnter}`);
                    }
                    prevId = subExit;
                } else if (node.kind === 'if') {
                    for (const tc of (node.testCalls || [])) {
                        const tcId = nextId('C');
                        lines.push(`    ${tcId}["${sanitizeMermaidLabel(tc.raw)}"]`);
                        if (prevId) lines.push(`    ${prevId} --> ${tcId}`);
                        prevId = tcId;
                    }
                    const condId = nextId('IF');
                    lines.push(`    ${condId}{"${sanitizeMermaidLabel('if (' + node.test + ')', 60)}"}`);
                    if (prevId) lines.push(`    ${prevId} --> ${condId}`);

                    const joinId = nextId('JOIN');
                    lines.push(`    ${joinId}(( ))`);

                    if (node.then && node.then.length > 0) {
                        const thenEntry = nextId('THEN');
                        lines.push(`    ${thenEntry}["branche oui"]`);
                        lines.push(`    ${condId} -->|oui| ${thenEntry}`);
                        const thenEnd = emitIrSequence(node.then, currentClass, bindings, depth, callStack, thenEntry);
                        if (thenEnd) lines.push(`    ${thenEnd} --> ${joinId}`);
                    } else {
                        lines.push(`    ${condId} -->|oui| ${joinId}`);
                    }

                    if (node.else && node.else.length > 0) {
                        const elseEntry = nextId('ELSE');
                        lines.push(`    ${elseEntry}["branche non"]`);
                        lines.push(`    ${condId} -->|non| ${elseEntry}`);
                        const elseEnd = emitIrSequence(node.else, currentClass, bindings, depth, callStack, elseEntry);
                        if (elseEnd) lines.push(`    ${elseEnd} --> ${joinId}`);
                    } else {
                        lines.push(`    ${condId} -->|non| ${joinId}`);
                    }

                    prevId = joinId;
                } else if (node.kind === 'switch') {
                    const swId = nextId('SW');
                    lines.push(`    ${swId}{"${sanitizeMermaidLabel('switch (' + node.discriminant + ')', 55)}"}`);
                    if (prevId) lines.push(`    ${prevId} --> ${swId}`);
                    const joinId = nextId('SWJOIN');
                    lines.push(`    ${joinId}(( ))`);
                    for (const cs of (node.cases || []).slice(0, 6)) {
                        if (cs.body && cs.body.length > 0) {
                            const cEntry = nextId('CASE');
                            lines.push(`    ${cEntry}["${sanitizeMermaidLabel('case ' + cs.label, 35)}"]`);
                            lines.push(`    ${swId} -->|${sanitizeMermaidLabel(cs.label, 20)}| ${cEntry}`);
                            const cEnd = emitIrSequence(cs.body, currentClass, bindings, depth, callStack, cEntry);
                            if (cEnd) lines.push(`    ${cEnd} --> ${joinId}`);
                        }
                    }
                    prevId = joinId;
                } else if (node.kind === 'loop') {
                    const lpId = nextId('LOOP');
                    lines.push(`    ${lpId}[/"${sanitizeMermaidLabel(node.header, 55)}"/]`);
                    if (prevId) lines.push(`    ${prevId} --> ${lpId}`);
                    if (node.body && node.body.length > 0) {
                        const bodyEnd = emitIrSequence(node.body, currentClass, bindings, depth, callStack, lpId);
                        if (bodyEnd && bodyEnd !== lpId) {
                            lines.push(`    ${bodyEnd} -.->|itération suivante| ${lpId}`);
                        }
                    }
                    prevId = lpId;
                } else if (node.kind === 'try') {
                    const tryId = nextId('TRY');
                    lines.push(`    ${tryId}["try"]`);
                    if (prevId) lines.push(`    ${prevId} --> ${tryId}`);
                    const tryEnd = emitIrSequence(node.tryBlock || [], currentClass, bindings, depth, callStack, tryId);
                    const joinId = nextId('TRYJOIN');
                    lines.push(`    ${joinId}(( ))`);
                    if (tryEnd) lines.push(`    ${tryEnd} --> ${joinId}`);
                    if (node.catchBlock && node.catchBlock.length > 0) {
                        const catchId = nextId('CATCH');
                        lines.push(`    ${catchId}["catch (erreur)"]`);
                        lines.push(`    ${tryId} -.->|erreur| ${catchId}`);
                        const catchEnd = emitIrSequence(node.catchBlock, currentClass, bindings, depth, callStack, catchId);
                        if (catchEnd) lines.push(`    ${catchEnd} --> ${joinId}`);
                    }
                    if (node.finallyBlock && node.finallyBlock.length > 0) {
                        prevId = emitIrSequence(node.finallyBlock, currentClass, bindings, depth, callStack, joinId);
                    } else {
                        prevId = joinId;
                    }
                } else if (node.kind === 'return') {
                    for (const rc of (node.calls || [])) {
                        const rcId = nextId('C');
                        lines.push(`    ${rcId}["${sanitizeMermaidLabel((rc.isAwait ? 'await ' : '') + rc.raw)}"]`);
                        if (prevId) lines.push(`    ${prevId} --> ${rcId}`);
                        prevId = rcId;
                    }
                    const retId = nextId('OUT');
                    lines.push(`    ${retId}(["return ${sanitizeMermaidLabel(node.value, 45)}"])`);
                    if (prevId) lines.push(`    ${prevId} --> ${retId}`);
                    prevId = retId;
                    hasExplicitTerminal = true;
                } else if (node.kind === 'throw') {
                    const thId = nextId('ERR');
                    lines.push(`    ${thId}(["throw ${sanitizeMermaidLabel(node.value, 45)}"])`);
                    if (prevId) lines.push(`    ${prevId} -.-> ${thId}`);
                    prevId = thId;
                    hasExplicitTerminal = true;
                }
            }
            return prevId;
        }

        const startId = nextId('START');
        const endId = nextId('END');
        const rootSg = nextId('ROOTSG');
        const fullSig = rootClass ? `${rootClass}.${rootMethodName}(${(rootParams || []).join(', ')})` : `${rootMethodName}(${(rootParams || []).join(', ')})`;

        const bodyLines = [];
        const prevPush = lines.push.bind(lines);
        lines.push = (...args) => bodyLines.push(...args);

        lines.push(`    subgraph ${rootSg}["${sanitizeMermaidLabel(fullSig, 70)}"]`);
        lines.push(`        ${startId}(["Entrée : ${sanitizeMermaidLabel(title, 55)}"])`);

        const stack = new Set([rootClass ? `${rootClass}.${rootMethodName}` : rootMethodName]);
        const exitFromBody = emitIrSequence(irList || [], rootClass, { ...(initialBindings || {}) }, 1, stack, startId);

        lines.push(`        ${endId}(["Fin : ${sanitizeMermaidLabel(rootMethodName, 50)}"])`);
        if (exitFromBody) {
            lines.push(`        ${exitFromBody} --> ${endId}`);
        }
        lines.push('    end');
        lines.push = prevPush;

        const outCounts = new Map();
        let nodeCount = 0;
        for (const l of bodyLines) {
            if (/^\s*[A-Z]+_\d+(?:\[|\(|\{)/.test(l)) nodeCount++;
            const edgeMatch = l.match(/^\s*([A-Za-z0-9_]+)\s*(?:-->|-\.->)/);
            if (edgeMatch) {
                const src = edgeMatch[1];
                outCounts.set(src, (outCounts.get(src) || 0) + 1);
            }
        }
        let maxFanOut = 0;
        for (const cnt of outCounts.values()) {
            if (cnt > maxFanOut) maxFanOut = cnt;
        }
        const flowDir = (maxFanOut >= 4 && nodeCount <= 35) ? 'LR' : 'TD';

        lines.push('```mermaid');
        lines.push(`flowchart ${flowDir}`);
        lines.push(...bodyLines);
        lines.push('```');
        return lines.join('\n');
    }

    // 1. Chargement global (main.js)
    const flowPages = [];
    const mainFile = parsedFilesRef.find(f => f.file === 'js/main.js');
    if (mainFile && mainFile.mainEntryIr) {
        const md = [
            '# Flux de chargement global (`js/main.js`)',
            '',
            `> Profondeur maximale d'expansion des appels : \`MAX_DEPTH = ${maxDepth}\`.`,
            '',
            'Ce diagramme décrit le tronc commun exécuté à chaque chargement de page Fourmizzz avant le routage polymorphe vers `new Page()`.',
            '',
            renderFlowchartForIr('Chargement global (main.js)', null, 'main', [], mainFile.mainEntryIr, mainFile.globalInstances, null),
            ''
        ].join('\n');
        flowPages.push({ relPath: 'diagrammes/flux/chargement-global.md', title: 'Chargement global', content: md });
    }

    // 1b. Flux générique ActionSecurisee.traiter()
    const actionSecCls = classMap.get('ActionSecurisee');
    if (actionSecCls) {
        const traiterMethod = actionSecCls.methods.find(m => m.name === 'traiter');
        if (traiterMethod) {
            const md = [
                '# Flux générique — `ActionSecurisee.traiter()`',
                '',
                `> Profondeur maximale d'expansion des appels : \`MAX_DEPTH = ${maxDepth}\`.`,
                '',
                'Ce diagramme détaille la sécurisation commune appliquée à tous les clics enregistrés via `$j(...).onActionSecurisee(...)` : prise d\'empreinte, vérification des droits/versions, rafraîchissement et exécution dans une `Transaction`.',
                '',
                renderFlowchartForIr('ActionSecurisee.traiter()', 'ActionSecurisee', 'traiter', traiterMethod.params, traiterMethod.ir, traiterMethod.localBindings, null),
                ''
            ].join('\n');
            flowPages.push({ relPath: 'diagrammes/flux/action-securisee.md', title: 'ActionSecurisee (onActionSecurisee)', content: md });
        }
    }

    // 2. One flowchart per Page subclass (disambiguated FONCTIONNALITES)
    const pageClasses = allClasses.filter(c => c.category === 'page');
    for (const pCls of pageClasses) {
        const lines = [
            `# Flux de chargement — Page \`${pCls.name}\``,
            '',
            `**Critère d'activation (\`URIs\`) :** \`${mdEscapeCell((pCls.staticProperties.find(p => p.name === 'URIs') || {}).value || '—')}\`  `,
            `**Profondeur maximale :** \`MAX_DEPTH = ${maxDepth}\``,
            ''
        ];

        const syntheticIr = [];
        if (pCls.relations.fonctionnalites) {
            for (const item of pCls.relations.fonctionnalites) {
                if (item.kind === 'class') {
                    syntheticIr.push({
                        kind: 'new',
                        className: item.name,
                        raw: `new ${item.name}(this)`,
                        isAwait: false
                    });
                    syntheticIr.push({
                        kind: 'call',
                        raw: `${item.name}.init()`,
                        receiver: item.name,
                        method: 'init',
                        isAwait: true
                    });
                } else if (item.kind === 'localMethod') {
                    syntheticIr.push({
                        kind: 'call',
                        raw: `this.${item.name}()`,
                        receiver: 'this',
                        method: item.name,
                        isAwait: true
                    });
                }
            }
        }

        lines.push(renderFlowchartForIr(`Page ${pCls.name}.init()`, pCls.name, 'init', [], syntheticIr, {}, pCls.name));
        lines.push('');
        flowPages.push({
            relPath: `diagrammes/flux/pages/${pCls.name}.md`,
            title: pCls.name,
            content: lines.join('\n')
        });
    }

    // 3. UI Interactions utilisateur (onActionSecurisee, .on(...), raccourcis jQuery, addEventListener) grouped by class / file
    const listenersByGroup = new Map();
    for (const f of parsedFilesRef) {
        if (!f.listeners || f.listeners.length === 0) continue;
        const groupName = (f.classes && f.classes[0]) ? f.classes[0].name : path.basename(f.file, '.js');
        if (!listenersByGroup.has(groupName)) {
            listenersByGroup.set(groupName, { file: f.file, listeners: [] });
        }
        listenersByGroup.get(groupName).listeners.push(...f.listeners);
    }

    for (const [groupName, info] of listenersByGroup.entries()) {
        const lines = [
            `# Flux d'interactions — \`${groupName}\``,
            '',
            `**Source :** \`${info.file}\`  `,
            `**Profondeur maximale :** \`MAX_DEPTH = ${maxDepth}\``,
            ''
        ];

        info.listeners.forEach((lst, idx) => {
            lines.push(`## ${idx + 1}. ${lst.label} (ligne ${lst.line})`);
            lines.push('');
            lines.push(`- **Événement :** \`${lst.eventType}\` sur \`${lst.selector}\``);
            lines.push(`- **Sécurisé (\`onActionSecurisee\`) :** ${lst.isSecured ? 'Oui (transaction + empreinte)' : 'Non'}`);
            if (lst.enclosingMethod) {
                lines.push(`- **Enregistré dans :** \`${lst.enclosingClass ? lst.enclosingClass + '.' : ''}${lst.enclosingMethod}()\``);
            }
            lines.push('');

            let irToRender = lst.ir || [];
            if (lst.boundMethod) {
                const mParts = lst.boundMethod.split('.');
                const receiver = mParts.length > 1 ? mParts.slice(0, -1).join('.') : null;
                const method = mParts[mParts.length - 1];
                irToRender = [{ kind: 'call', raw: `${lst.boundMethod}(e)`, receiver, method, isAwait: true }];
            }

            if (lst.isSecured) {
                // Keep ActionSecurisee verification concise and expand the transaction callback at full depth
                const wrappedIr = [
                    { kind: 'leaf', raw: 'ActionSecurisee.traiter() [empreinte + droits]', isAwait: true },
                    {
                        kind: 'subgraph',
                        label: `${lst.enclosingClass ? lst.enclosingClass + '.' : ''}executerTransaction(callback)`,
                        shortLabel: 'executerTransaction',
                        body: irToRender
                    }
                ];
                lines.push(renderFlowchartForIr(lst.label, lst.enclosingClass, `onActionSecurisee_${idx + 1}`, ['e'], wrappedIr, lst.localBindings, null));
            } else {
                lines.push(renderFlowchartForIr(lst.label, lst.enclosingClass, `handler_${idx + 1}`, ['e'], irToRender, lst.localBindings, null));
            }
            lines.push('');
        });

        // Le chemin du diagramme reflète la structure des dossiers du fichier source
        const relPath = info.file ? classInteractionRelPath(info.file, groupName) : `diagrammes/flux/interactions/${groupName}.md`;
        flowPages.push({
            relPath,
            title: groupName,
            content: lines.join('\n')
        });
    }

    return flowPages;
}

// Keep reference accessible inside buildFlowchartGenerator
/**
 * Références des fichiers analysés (remplie par `loadSourceFiles`).
 *
 * @type {Array<Object>}
 */
let parsedFilesRef = [];

// ---------------------------------------------------------------------------
// MkDocs YAML & Index Generation
// ---------------------------------------------------------------------------
/**
 * Insère dans `lines` une arborescence YAML MkDocs à partir d'une liste d'entrées
 * `{ title, relPath }`, en créant les sous-dossiers imbriqués relativement à `basePrefix`.
 *
 * @param {Array<string>} lines - Lignes YAML accumulées.
 * @param {Array<Object>} items - Entrées `{ title, relPath }`.
 * @param {string} basePrefix - Préfixe de chemin à retirer (terminé par `/`).
 * @param {string} baseIndent - Indentation YAML initiale.
 * @param {Object|null} [topLabels=null] - Libellés d'affichage optionnels pour le premier niveau de dossier.
 * @param {Array<string>|null} [topOrder=null] - Ordre prioritaire optionnel pour le premier niveau de dossier.
 * @returns {void}
 */
function appendNavTreeLines(lines, items, basePrefix, baseIndent, topLabels = null, topOrder = null) {
    const createNode = () => ({ folders: new Map(), leaves: [] });
    const root = createNode();

    for (const it of items) {
        const rel = it.relPath.startsWith(basePrefix) ? it.relPath.slice(basePrefix.length) : it.relPath;
        const parts = rel.split('/').filter(Boolean);
        if (parts.length <= 1) {
            root.leaves.push(it);
            continue;
        }
        let cursor = root;
        for (let i = 0; i < parts.length - 1; i++) {
            const seg = parts[i];
            if (!cursor.folders.has(seg)) {
                cursor.folders.set(seg, createNode());
            }
            cursor = cursor.folders.get(seg);
        }
        cursor.leaves.push(it);
    }

    function renderNode(node, indent, depth) {
        const folderKeys = Array.from(node.folders.keys()).sort((a, b) => {
            if (depth === 0 && topOrder) {
                const ia = topOrder.indexOf(a);
                const ib = topOrder.indexOf(b);
                if (ia !== -1 && ib !== -1) return ia - ib;
                if (ia !== -1) return -1;
                if (ib !== -1) return 1;
            }
            return a.localeCompare(b);
        });
        for (const key of folderKeys) {
            const label = (depth === 0 && topLabels && topLabels[key]) ? topLabels[key] : key;
            lines.push(`${indent}- "${label.replace(/"/g, '\\"')}":`);
            renderNode(node.folders.get(key), indent + '    ', depth + 1);
        }
        const sortedLeaves = node.leaves.slice().sort((a, b) => a.title.localeCompare(b.title));
        for (const leaf of sortedLeaves) {
            lines.push(`${indent}- "${leaf.title.replace(/"/g, '\\"')}": ${leaf.relPath}`);
        }
    }

    renderNode(root, baseIndent, 0);
}

/**
 * Génère le fichier mkdocs.yml (navigation API, guides, diagrammes).
 *
 * @param {Object} navData - Données de navigation (api, classDiagrams, flowDiagrams).
 * @param {Array<Object>} guides - Guides manuels ({title, relPath}).
 * @returns {string} Contenu YAML du mkdocs.yml.
 */
function buildMkdocsConfig(navData, guides) {
    const lines = [
        'site_name: Outiiil — Documentation',
        'site_description: Documentation utilisateur, architecture et référence technique auto-générée pour Outiiil.',
        'docs_dir: src',
        'site_dir: site',
        'use_directory_urls: true',
        'theme:',
        '  name: material',
        '  language: fr',
        '  features:',
        '    - navigation.sections',
        '    - navigation.indexes',
        '    - navigation.top',
        '    - search.suggest',
        '    - search.highlight',
        '    - content.code.copy',
        '  palette:',
        '    - scheme: default',
        '      primary: brown',
        '      accent: amber',
        '      toggle:',
        '        icon: material/brightness-7',
        '        name: Passer en mode sombre',
        '    - scheme: slate',
        '      primary: brown',
        '      accent: amber',
        '      toggle:',
        '        icon: material/brightness-4',
        '        name: Passer en mode clair',
        'markdown_extensions:',
        '  - admonition',
        '  - tables',
        '  - attr_list',
        '  - toc:',
        '      permalink: true',
        '  - pymdownx.highlight:',
        '      anchor_linenums: true',
        '  - pymdownx.superfences:',
        '      custom_fences:',
        '        - name: mermaid',
        '          class: mermaid',
        '          format: !!python/name:pymdownx.superfences.fence_code_format',
        'extra_css:',
        '  - assets/mermaid-style.css',
        'extra_javascript:',
        '  - https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js',
        '  - https://cdn.jsdelivr.net/npm/svg-pan-zoom@3.6.2/dist/svg-pan-zoom.min.js',
        '  - assets/mermaid-init.js',
        'nav:',
        '  - Accueil: index.md',
        '  - Guides:'
    ];

    for (const g of guides) {
        lines.push(`      - "${g.title.replace(/"/g, '\\"')}": ${g.relPath}`);
    }

    lines.push('  - Référence API:');
    const catLabels = {
        framework: 'Framework',
        page: 'Pages',
        fonctionnalite: 'Fonctionnalités Alliance',
        objet: 'Objets Forum',
        parametre: 'Paramètres',
        attribut: 'Attributs',
        boite: 'Boîtes UI',
        autre: 'Classes métier',
        globales: 'Scripts globaux & Socle'
    };
    for (const catKey of ['framework', 'page', 'fonctionnalite', 'objet', 'parametre', 'attribut', 'boite', 'autre', 'globales']) {
        const items = navData.api[catKey] || [];
        if (items.length === 0) continue;
        lines.push(`      - "${catLabels[catKey]}":`);
        appendNavTreeLines(lines, items, `api/${catKey}/`, '          ');
    }

    lines.push('  - Diagrammes de classes:');
    for (const d of navData.classDiagrams) {
        if (d.relPath.startsWith('diagrammes/classes/objets/') || d.relPath.startsWith('diagrammes/classes/pages/')) continue;
        lines.push(`      - "${d.title.replace(/"/g, '\\"')}": ${d.relPath}`);
    }
    const pageClassDiagrams = navData.classDiagrams.filter(d => d.relPath.startsWith('diagrammes/classes/pages/'));
    if (pageClassDiagrams.length > 0) {
        lines.push('      - "Pages":');
        for (const d of pageClassDiagrams) {
            lines.push(`          - "${d.title.replace(/"/g, '\\"')}": ${d.relPath}`);
        }
    }
    const objDiagrams = navData.classDiagrams.filter(d => d.relPath.startsWith('diagrammes/classes/objets/'));
    if (objDiagrams.length > 0) {
        lines.push('      - "Objets Forum":');
        for (const d of objDiagrams) {
            lines.push(`          - "${d.title.replace(/"/g, '\\"')}": ${d.relPath}`);
        }
    }

    lines.push('  - Diagrammes de flux (Dynamique):');
    const globalFlux = navData.flowDiagrams.filter(d =>
        d.relPath === 'diagrammes/flux/chargement-global.md' ||
        d.relPath === 'diagrammes/flux/action-securisee.md'
    );
    for (const d of globalFlux) {
        lines.push(`      - "${d.title.replace(/"/g, '\\"')}": ${d.relPath}`);
    }
    const pageFlux = navData.flowDiagrams.filter(d => d.relPath.startsWith('diagrammes/flux/pages/'));
    if (pageFlux.length > 0) {
        lines.push('      - "Chargements de pages":');
        for (const d of pageFlux) {
            lines.push(`          - "${d.title.replace(/"/g, '\\"')}": ${d.relPath}`);
        }
    }
    const interFlux = navData.flowDiagrams.filter(d => d.relPath.startsWith('diagrammes/flux/interactions/'));
    if (interFlux.length > 0) {
        lines.push('      - "Interactions utilisateur":');
        appendNavTreeLines(
            lines,
            interFlux,
            'diagrammes/flux/interactions/',
            '          ',
            catLabels,
            ['framework', 'page', 'fonctionnalite', 'objet', 'parametre', 'attribut', 'boite', 'autre']
        );
    }

    return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
/**
 * Point d'entrée de l'extracteur : charge les sources, analyse, génère les pages et écrit les fichiers.
 *
 * @returns {void}
 */
function main() {
    const t0 = Date.now();
    const opts = parseArgs(process.argv);

    const { parsedFiles, docGuides, stats } = loadSourceFiles(opts);
    parsedFilesRef = parsedFiles;

    const allClasses = [];
    const allFunctions = [];
    const globalInstances = {
        Utils: 'Utils',
        ActionSecurisee: 'ActionSecurisee',
        Page: 'Page'
    };

    for (const f of parsedFiles) {
        for (const c of f.classes) allClasses.push(c);
        for (const fn of f.functions) allFunctions.push(fn);
        Object.assign(globalInstances, f.globalInstances || {});
    }

    const classRegistry = new Map();
    const subClassesMap = new Map();
    for (const c of allClasses) {
        classRegistry.set(c.name, c);
    }
    // Ne conserver que les superclasses réelles (clause extends AST) ou documentées ;
    // supprime les classes fantômes issues d'un simple @extends JSDoc (ex. Rapport pour Chasse/Combat).
    for (const c of allClasses) {
        if (c.superClass && !c.superClassFromAst && !classRegistry.has(c.superClass)) {
            c.superClass = null;
        }
    }
    for (const c of allClasses) {
        if (c.superClass) {
            if (!subClassesMap.has(c.superClass)) subClassesMap.set(c.superClass, []);
            subClassesMap.get(c.superClass).push(c.name);
        }
    }

    const expectedRelPaths = new Set();
    let writtenCount = 0;

    function emit(relPath, content) {
        const posixRel = toPosix(relPath);
        expectedRelPaths.add(posixRel);
        if (writeIfChanged(path.join(SRC_DIR, posixRel), content)) {
            writtenCount++;
        }
    }

    // 1. Copy mermaid assets
    const mermaidInitSrc = path.join(__dirname, 'assets', 'mermaid-init.js');
    emit('assets/mermaid-init.js', fs.readFileSync(mermaidInitSrc, 'utf8'));
    const mermaidCssSrc = path.join(__dirname, 'assets', 'mermaid-style.css');
    emit('assets/mermaid-style.css', fs.readFileSync(mermaidCssSrc, 'utf8'));

    // Index des pages API par chemin source pour relier les guides aux fiches API MkDocs
    const classDocByFile = new Map();
    for (const f of parsedFiles) {
        if (f.classes && f.classes.length === 1) {
            const cls = f.classes[0];
            classDocByFile.set(toPosix(f.file), classApiRelPath(f.file, cls.name));
        }
    }

    // 2. Copy manual guides from documentation/
    const docBaseUrl = process.env.OUTIIIL_DOC_BASE_URL || 'https://arpegorpsgh.github.io/Outiiil/doc/';
    const guidesNav = [];
    for (const relGuide of docGuides) {
        const abs = path.join(BASE_DIR, relGuide);
        if (!fs.existsSync(abs)) continue;
        let content = fs.readFileSync(abs, 'utf8');
        content = content.replace(/__DOC_BASE_URL__/g, docBaseUrl);
        content = rewriteGuideLinksForMkdocs(content, classDocByFile);
        const h1 = content.match(/^#\s+(.+)$/m);
        const title = h1 ? h1[1].trim() : path.basename(relGuide, '.md');
        const destRel = `guides/${path.basename(relGuide)}`;
        emit(destRel, content);
        guidesNav.push({ title, relPath: destRel });
    }

    // 3. Index page
    let version = 'dev';
    try {
        version = JSON.parse(fs.readFileSync(path.join(BASE_DIR, 'manifest.json'), 'utf8')).version || 'dev';
    } catch (e) { /* ignore */ }

    const indexMd = [
        '# Documentation Outiiil',
        '',
        `Version courante du manifeste : **\`${version}\`**`,
        '',
        'Ce portail regroupe :',
        '',
        '- **Guides** : documentation manuelle issue de `documentation/` (installation, utilisation, fonctionnement interne, développement).',
        `- **Référence API** : ${allClasses.length} classes et ${allFunctions.length} fonctions globales extraites des sources via JSDoc.`,
        '- **Diagrammes de classes** : héritage et relations déclaratives (`FONCTIONNALITES`, `PARAMETRES_OBJET`, `ATTRIBUTS_OBJET`, `classeObjetsForumContenus`).',
        `- **Diagrammes de flux dynamiques** : graphes d'appels (\`flowchart TD\`, \`MAX_DEPTH = ${opts.maxDepth}\`) par chargement de page et par interaction utilisateur.`,
        '',
        '## Accès rapides',
        '',
        guidesNav.map(g => `- [${g.title}](${g.relPath})`).join('\n'),
        '- [Diagramme du Framework](diagrammes/classes/framework.md)',
        '- [Flux de chargement global (`js/main.js`)](diagrammes/flux/chargement-global.md)',
        ''
    ].join('\n');
    emit('index.md', indexMd);

    // 4. API pages (classes + globals)
    const apiNav = {
        framework: [], page: [], fonctionnalite: [], objet: [],
        parametre: [], attribut: [], boite: [], autre: [], globales: []
    };

    const sortedClasses = allClasses.slice().sort((a, b) => a.name.localeCompare(b.name));
    for (const cls of sortedClasses) {
        const relOut = classApiRelPath(cls.file, cls.name);
        emit(relOut, renderClassPage(cls, classRegistry, subClassesMap));
        (apiNav[cls.category] || apiNav.autre).push({ title: cls.name, relPath: relOut });
    }

    const globalFiles = parsedFiles.filter(f => f.category === 'globales');
    for (const gf of globalFiles) {
        const baseName = path.basename(gf.file, '.js');
        const relOut = `api/globales/${baseName}.md`;
        emit(relOut, renderGlobalFilePage(gf));
        apiNav.globales.push({ title: `${baseName}.js`, relPath: relOut });
    }

    // 5. Class Diagrams
    const classDiagrams = generateClassDiagrams(sortedClasses, classRegistry);
    for (const d of classDiagrams) {
        emit(d.relPath, d.content);
    }

    // 6. Dynamic Flowcharts
    const flowGen = buildFlowchartGenerator(sortedClasses, allFunctions, globalInstances, opts.maxDepth);
    for (const d of flowGen) {
        emit(d.relPath, d.content);
    }

    // 7. Prune stale markdown files & write mkdocs.yml
    const removedCount = removeStaleFiles(SRC_DIR, expectedRelPaths);
    const mkdocsYml = buildMkdocsConfig({
        api: apiNav,
        classDiagrams,
        flowDiagrams: flowGen
    }, guidesNav);
    writeIfChanged(path.join(BUILD_DIR, 'mkdocs.yml'), mkdocsYml);

    const elapsedMs = Date.now() - t0;
    console.log(
        `[Outiiil Doc Extractor] ${stats.totalJs} fichiers JS (${stats.reParsedCount} analysés, ${stats.cachedCount} en cache) | ` +
        `${expectedRelPaths.size} pages/assets (${writtenCount} mis à jour, ${removedCount} supprimés) | ` +
        `MAX_DEPTH=${opts.maxDepth} | ${elapsedMs} ms`
    );
}

main();
