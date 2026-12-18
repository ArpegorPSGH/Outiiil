#!/usr/bin/env python3
"""
Script de packaging pour l'architecture de mise à jour dynamique d'Outiiil.
Lit manifest.json, concatène le CSS et le JS listés dans bundle_sources.json
(préfixé par browserAPI.js et runtime_init.js), copie les images vers dist/images/,
et génère un dossier de distribution `dist/` prêt pour GitHub Pages :
  - dist/runtime.js       (bundle JS + browserAPI)
  - dist/runtime.css      (bundle CSS)
  - dist/version.json     (version, sha256, runtime, css, images)
  - dist/images/          (dynamic images)
"""

import json
import os
import re
import shutil
import subprocess
import sys
import hashlib

# Ensure scripts/lib/ is in sys.path so we can import release_common.py (same dir)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import release_common as rc

# Ensure UTF-8 output for Windows compatibility
try:
    sys.stdout.reconfigure(encoding='utf-8')
except (AttributeError, OSError):
    pass

# __file__ est scripts/lib/build_bundle.py → remonter 3 niveaux pour atteindre la racine du projet
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIST_DIR = os.path.join(BASE_DIR, "dist")
MANIFEST_PATH = os.path.join(BASE_DIR, "manifest.json")
IMAGES_SRC_DIR = os.path.join(BASE_DIR, "images")
IMAGES_DIST_DIR = os.path.join(DIST_DIR, "images")
BACKGROUND_PATH = os.path.join(BASE_DIR, "js", "background.js")
BRIDGE_PATH = os.path.join(BASE_DIR, "js", "bridge.js")
DEFAULT_UPDATE_URL = "https://arpegorpsgh.github.io/Outiiil/dist/"
DEFAULT_DOC_URL = "https://arpegorpsgh.github.io/Outiiil/doc/"

def normalize_js(code):
    """Normalise le code JavaScript en supprimant les commentaires, les espaces
    superflus et les points-virgules.

    Cette normalisation garantit que les changements cosmétiques (formatage,
    commentaires, points-virgules) n'entraînent pas de fausses correspondances
    de hash socle. Les limites des tokens sont préservées en collapsant les
    séquences d'espaces en un seul espace (sans les supprimer entièrement,
    car par exemple 'return true' doit rester deux tokens).
    """
    # --- Remove multi-line comments /* ... */ ---
    code = re.sub(r'/\*.*?\*/', ' ', code, flags=re.DOTALL)

    # --- Remove single-line comments // ... (preserving strings) ---
    result = []
    i = 0
    in_string = False
    string_char = None
    while i < len(code):
        c = code[i]
        if in_string:
            if c == '\\' and i + 1 < len(code):
                result.append(code[i:i + 2])
                i += 2
                continue
            if c == string_char:
                in_string = False
            result.append(c)
            i += 1
            continue
        # Not in string
        if c in ('"', "'", '`'):
            in_string = True
            string_char = c
            result.append(c)
            i += 1
            continue
        if c == '/' and i + 1 < len(code):
            if code[i + 1] == '/':
                while i < len(code) and code[i] != '\n':
                    i += 1
                continue
            elif code[i + 1] == '*':
                i += 2
                while i + 1 < len(code) and not (code[i] == '*' and code[i + 1] == '/'):
                    i += 1
                i += 2
                result.append(' ')
                continue
        result.append(c)
        i += 1
    code = ''.join(result)

    # --- Normalize whitespace: all whitespace sequences → single space ---
    code = re.sub(r'\s+', ' ', code)
    # --- Remove semicolons ---
    code = code.replace(';', '')
    return code.strip()


def compute_socle_hash(version):
    """
    Calcule le SHA-256 du socle (manifest.json + js/background.js + js/bridge.js),
    en excluant les icônes et en normalisant :
      - version du manifest → "0.0.0"
      - chemins d'icônes normalisés (tout préfixe/icons/X → icons/X)
      - background.js : DEV_MODE → false, SOCLE_HASH → '', toutes les URL de serveur → '' (normalisées)
      - bridge.js : tel quel
      - tout le code JS passe par normalize_js() pour supprimer commentaires,
        espaces et points-virgules, afin que seul le contenu sémantique affecte le hash.

    Les constantes spécifiques au serveur (BASE_UPDATE_URL, GITHUB_OWNER, GITHUB_REPO,
    GITHUB_ZIP_PREFIX, GITHUB_RELEASES_URL) sont
    normalisées en chaînes vides, de sorte que seul le changement d'adresse du
    serveur ne doit pas déclencher de fausses détections de changement de socle.
    Cette même archive zip peut être patchée avec des URLs différentes pour
    test/prod sans changer le hash du socle.
    """
    hasher = hashlib.sha256()

    # --- manifest.json : version → "0.0.0", icons normalized, deterministic JSON ---
    with open(MANIFEST_PATH, "rb") as f:
        manifest_bytes = rc.normalize_manifest(f.read())

    # --- background.js : DEV_MODE → false, SOCLE_HASH → '', server URLs → '' (normalized) ---
    with open(BACKGROUND_PATH, "r", encoding="utf-8") as f:
        bg_code = f.read()
    bg_code = bg_code.replace("const DEV_MODE = true;", "const DEV_MODE = false;")
    bg_code = re.sub(r"const SOCLE_HASH\s*=\s*[^;]+;", "const SOCLE_HASH = '';", bg_code)

    # Normalize all server-specific constants to empty strings so that
    # BASE_UPDATE_URL / GitHub repo changes do not trigger false socle-change
    # detections. The server address must be allowed to differ between test
    # and prod (and across renames) without invalidating the socle hash.
    bg_code = re.sub(r"const BASE_UPDATE_URL\s*=\s*['\"][^'\"]*['\"];",
                     "const BASE_UPDATE_URL = '';", bg_code)
    bg_code = re.sub(r"const GITHUB_OWNER\s*=\s*['\"][^'\"]*['\"];",
                     "const GITHUB_OWNER = '';", bg_code)
    bg_code = re.sub(r"const GITHUB_REPO\s*=\s*['\"][^'\"]*['\"];",
                     "const GITHUB_REPO = '';", bg_code)
    bg_code = re.sub(r"const GITHUB_ZIP_PREFIX\s*=\s*['\"][^'\"]*['\"];",
                     "const GITHUB_ZIP_PREFIX = '';", bg_code)
    bg_code = re.sub(r"const GITHUB_RELEASES_URL\s*=\s*[^;]+;",
                     "const GITHUB_RELEASES_URL = '';", bg_code)

    bg_code = normalize_js(bg_code)
    bg_bytes = bg_code.encode("utf-8")

    # --- bridge.js : as-is (but normalized) ---
    with open(BRIDGE_PATH, "r", encoding="utf-8") as f:
        bridge_code = f.read()
    bridge_code = normalize_js(bridge_code)
    bridge_bytes = bridge_code.encode("utf-8")

    # --- Combined hash ---
    hasher.update(b"manifest.json\n")
    hasher.update(manifest_bytes)
    hasher.update(b"\njs/background.js\n")
    hasher.update(bg_bytes)
    hasher.update(b"\njs/bridge.js\n")
    hasher.update(bridge_bytes)
    return hasher.hexdigest()


def build_dist(override_version=None, override_update_url=None, override_doc_url=None):
    """
    Build du runtime dans dist/.

    Args:
        override_version      : si fourni, utilise cette version au lieu de manifest.json.
        override_update_url   : DEPRECATED — no longer used. The socle hash is now
                                URL-agnostic (server constants are normalized to ''),
                                so test/prod builds produce identical hashes.
        override_doc_url      : si fourni, URL de base de la doc en ligne substituée
                                au placeholder __DOC_BASE_URL__ dans les guides embarqués.
    """
    print(f"[Outiiil Builder] Répertoire racine : {BASE_DIR}")
    if not os.path.exists(MANIFEST_PATH):
        print(f"Erreur : {MANIFEST_PATH} introuvable.", file=sys.stderr)
        sys.exit(1)

    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    version = override_version or manifest.get("version", "1.0.0")
    print(f"[Outiiil Builder] Version détectée : {version}" +
          (f" (override)" if override_version else ""))

    sources_config = os.path.join(BASE_DIR, "bundle_sources.json")
    if not os.path.exists(sources_config):
        print(f"Erreur : {sources_config} introuvable.", file=sys.stderr)
        sys.exit(1)

    with open(sources_config, "r", encoding="utf-8") as f:
        cfg = json.load(f)
        css_files = cfg.get("css", [])
        js_files = cfg.get("js", [])

    os.makedirs(DIST_DIR, exist_ok=True)

    # --- Concaténation JS → runtime.js ---
    js_runtime_path = os.path.join(DIST_DIR, "runtime.js")
    print(f"[Outiiil Builder] Concaténation de {len(js_files)} fichiers JS → runtime.js...")

    # Lecture des fichiers sources (les manquants sont sautés avec avertissement)
    js_fichiers_present = []
    for rel_path in js_files:
        abs_path = os.path.join(BASE_DIR, rel_path)
        if os.path.exists(abs_path):
            with open(abs_path, "r", encoding="utf-8", errors="replace") as f_in:
                js_fichiers_present.append((rel_path, f_in.read()))
        else:
            print(f"Avertissement : Fichier JS manquant : {rel_path}", file=sys.stderr)

# Table des positions des fichiers sources dans le bundle : pour chaque fichier,
# la ligne (1-indexée) où débute son contenu. Émise dans le bundle sous
# window.__OUTIIIL_SOURCES, elle permet au Logger de traduire les frames de stack
# de production (UUID:N, le code étant injecté par chrome.userScripts sous forme
# de chaîne et les frames nommées par un UUID généré par V8) en fichier source :
# ligne source.
    #
    # Disposition du bundle :
    #   ligne 1 : // Outiiil built runtime version: X
    #   ligne 2 : window.__OUTIIIL_RUNTIME_VERSION = "X";
    #   ligne 3 : window.__OUTIIIL_SOURCES = [...];
    #   ligne 4 : (ligne vide)
    #   ligne 5 : // Source: <premier fichier>  -> contenu du fichier à la ligne 6
    nb_lignes_ecrites = 4
    table_sources = []
    for rel_path, contenu in js_fichiers_present:
        entree = {"f": rel_path, "s": nb_lignes_ecrites + 2}
        if rel_path.startswith("js/lib/"):
            entree["lib"] = 1
        table_sources.append(entree)
        nb_lignes_ecrites += 1 + contenu.count("\n") + 2  # marqueur + contenu + séparateur "\n;\n"

    table_compacte = json.dumps(table_sources, separators=(",", ":"))

    # --- Documentation (build) : lire les .md et extraire le titre depuis le
    # premier titre de niveau 1 (H1) de chaque fichier. Le H1 est la source unique
    # de vérité du titre (plus de index.json). La doc est inlinée comme globales
    # miroir de version.json "docs" ; versionnée et hashée avec le runtime
    # (sha256 global de dist/ inclut runtime.js), ce qui déclenche une MAJ du
    # runtime à chaque changement de doc, SANS toucher au socle
    # (manifest.json + background.js + bridge.js). Le runtime lit la doc directement
    # depuis ces globales → aucun appel réseau/CSP n'est nécessaire.
    docs_list = []
    docs_texts = {}
    doc_files_to_build = cfg.get("docs", [])
    doc_base_url = override_doc_url or DEFAULT_DOC_URL

    for rel in doc_files_to_build:
        src_md = os.path.join(BASE_DIR, rel)
        fname = os.path.basename(rel)
        if os.path.exists(src_md):
            try:
                with open(src_md, "r", encoding="utf-8", errors="replace") as f_md:
                    md_text = f_md.read()
            except Exception as e:
                print(f"Avertissement : Lecture du markdown impossible ({rel}) : {e}", file=sys.stderr)
                continue
            md_text = md_text.replace("__DOC_BASE_URL__", doc_base_url)
            docs_texts[rel] = md_text
            # Titre = premier H1 markdown (source unique de vérité du titre).
            h1 = re.search(r'(?m)^#{1}\s+(.+?)(?:\s+#+)?\s*$', md_text)
            title = h1.group(1).strip() if h1 else fname
            docs_list.append({"file": rel, "title": title})
    print(f"[Outiiil Builder] Documentation lue : {len(docs_list)} fichier(s) (titres extraits du H1)")

    with open(js_runtime_path, "w", encoding="utf-8", newline="\n") as out_js:
        # Bake the runtime version into the bundle so the running page can tell
        # which version of ITSELF is executing. This is used by runtime_init.js to
        # detect that a newer/other runtime was cached by the background and reload
        # the page. (Compared against the *available* version, never the manifest
        # version, to avoid an infinite reload loop.)
        out_js.write(f"// Outiiil built runtime version: {version}\n")
        out_js.write(f"window.__OUTIIIL_RUNTIME_VERSION = {json.dumps(version)};\n")
        out_js.write(f"window.__OUTIIIL_SOURCES = {table_compacte};\n")
        out_js.write("\n")
        for rel_path, contenu in js_fichiers_present:
            out_js.write(f"// Source: {rel_path}\n")
            out_js.write(contenu)
            out_js.write("\n;\n")
        # Injecte la documentation comme globales miroir de version.json "docs".
        out_js.write("// --- Documentation bundle (built from documentation/*.md) ---\n")
        out_js.write("window.OUTIIIL_DOC_MANIFEST = " + json.dumps(docs_list, ensure_ascii=False) + ";\n")
        out_js.write("window.OUTIIIL_DOC_TEXTS = " + json.dumps(docs_texts, ensure_ascii=False) + ";\n")
        # URL de base de la doc technique auto-générée (GitHub Pages), utilisée par
        # BoiteDocumentation pour ouvrir dans un nouvel onglet les liens hors bundle.
        # Correcte en pré-déploiement (repo de test) comme en production.
        out_js.write("window.OUTIIIL_DOC_BASE_URL = " + json.dumps(doc_base_url, ensure_ascii=False) + ";\n")

    # Calcul du SHA-256 du runtime.js
    with open(js_runtime_path, "rb") as f:
        sha256_hash = hashlib.sha256(f.read()).hexdigest()
    print(f"[Outiiil Builder] SHA-256 du runtime.js : {sha256_hash}")

    # --- Concaténation CSS → runtime.css ---
    css_runtime_path = os.path.join(DIST_DIR, "runtime.css")
    print(f"[Outiiil Builder] Concaténation de {len(css_files)} fichiers CSS → runtime.css...")
    with open(css_runtime_path, "w", encoding="utf-8", newline="\n") as out_css:
        for rel_path in css_files:
            abs_path = os.path.join(BASE_DIR, rel_path)
            if os.path.exists(abs_path):
                out_css.write(f"/* Source: {rel_path} */\n")
                with open(abs_path, "r", encoding="utf-8", errors="replace") as f_in:
                    out_css.write(f_in.read())
                out_css.write("\n\n")
            else:
                print(f"Avertissement : Fichier CSS manquant : {rel_path}", file=sys.stderr)

    # --- Copie des images vers dist/images ---
    if os.path.exists(IMAGES_SRC_DIR):
        print("[Outiiil Builder] Synchronisation des images vers dist/images/...")
        if os.path.exists(IMAGES_DIST_DIR):
            shutil.rmtree(IMAGES_DIST_DIR)
        shutil.copytree(IMAGES_SRC_DIR, IMAGES_DIST_DIR)

    # --- Liste des images servies dynamiquement ---
    liste_images = []
    if os.path.exists(IMAGES_DIST_DIR):
        for racine, _, fichiers in os.walk(IMAGES_DIST_DIR):
            for fichier in fichiers:
                chemin_complet = os.path.join(racine, fichier)
                liste_images.append(os.path.relpath(chemin_complet, DIST_DIR).replace(os.sep, "/"))

    # --- Calcul du SHA-256 global de dist/ (sans version.json) ---
    dist_entries = []
    for racine, _, fichiers in os.walk(DIST_DIR):
        for fichier in fichiers:
            chemin_complet = os.path.join(racine, fichier)
            rel_path = os.path.relpath(chemin_complet, DIST_DIR).replace(os.sep, "/")
            if rel_path == "version.json":
                continue
            dist_entries.append(rel_path)
    dist_entries.sort()

    print(f"[Outiiil Builder] Fichiers inclus dans le hash global ({len(dist_entries)}):")
    for rel_path in dist_entries:
        print(f"  - {rel_path}")

    sha256_hash = hashlib.sha256()
    for rel_path in dist_entries:
        abs_path = os.path.join(DIST_DIR, rel_path)
        with open(abs_path, "rb") as f:
            sha256_hash.update(f"dist/{rel_path}\n".encode("utf-8"))
            sha256_hash.update(f.read())
    sha256_hash = sha256_hash.hexdigest()
    print(f"[Outiiil Builder] SHA-256 global de dist/ : {sha256_hash}")

    # --- version.json avec sha256 + socle_hash ---
    version_json_path = os.path.join(DIST_DIR, "version.json")

    # Compute the socle hash (manifest + background + bridge, excluding icons/version/server URLs)
    socle_hash = compute_socle_hash(version)
    print(f"[Outiiil Builder] SHA-256 du socle : {socle_hash}")

    # Identifiant du commit Git source (branche dev) depuis lequel le runtime a
    # été construit. Le socle (background.js) utilise ce SHA pour ouvrir la doc
    # publiée dans LA release correspondante (blob/<source_commit>/documentation/...),
    # et non celle éventuellement installée en local ou la branche dev courante.
    # La doc .md étant versionnée sur dev, ce SHA pointe toujours vers une doc valide.
    try:
        source_commit = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=BASE_DIR, text=True,
            stderr=subprocess.DEVNULL
        ).strip() or None
    except Exception:
        source_commit = None
    print(f"[Outiiil Builder] Commit source : {source_commit}")

    version_data = {
        "version": version,
        "sha256": sha256_hash,
        "socle_hash": socle_hash,
        "source_commit": source_commit,
        "runtime": "runtime.js",
        "css": "runtime.css",
        "images": liste_images,
        "docs": docs_list,
        "timestamp": os.path.getmtime(js_runtime_path)
    }
    with open(version_json_path, "w", encoding="utf-8") as f_ver:
        json.dump(version_data, f_ver, indent=2)

    print(f"[Outiiil Builder] Succès ! Distribution générée dans {DIST_DIR} :")
    print(f" - runtime.js ({os.path.getsize(js_runtime_path) // 1024} Ko)")
    print(f" - runtime.css ({os.path.getsize(css_runtime_path) // 1024} Ko)")
    print(f" - images/ ({len(liste_images)} fichiers)")
    print(f" - version.json (Version: {version}, sha256: {sha256_hash[:16]}..., "
          f"socle_hash: {socle_hash[:16]}..., {len(liste_images)} images)")

    return version

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Build le runtime Outiiil dans dist/")
    parser.add_argument("--version", default=None,
                        help="Override la version (ex: pour les tests)")
    parser.add_argument("--update-url", default=None,
                        help="Override BASE_UPDATE_URL for socle hash computation "
                             "(default: production URL, used for test builds)")
    parser.add_argument("--doc-url", default=None,
                        help="Override l'URL de base de la doc en ligne "
                             "(substituée au placeholder __DOC_BASE_URL__ dans les guides)")
    args = parser.parse_args()
    build_dist(override_version=args.version, override_update_url=args.update_url,
               override_doc_url=args.doc_url)
