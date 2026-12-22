#!/usr/bin/env python3
"""
scripts/lib/release_common.py
Fonctions communes entre release.py (prod) et test_prod.py (test pré-déploiement).

Ces fonctions factorisent l'essentiel du workflow de release :
  - exécution de commandes git
  - vérification du répertoire Git propre
  - build du runtime (build_bundle.py)
  - vérification locale de cohérence sha256
  - génération de l'archive zip du socle (manifest + background + bridge + icons)
  - déploiement de dist/ sur une branche Git distante
  - vérification de cohérence sha256 à distance (optionnelle)
  - nettoyage du dossier dist/ local
"""

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile

# __file__ est scripts/lib/release_common.py → remonter 3 niveaux pour atteindre la racine du projet
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# URL de base de la documentation en ligne (prod par défaut, test pour test_prod.py)
DEFAULT_DOC_URL = "https://arpegorpsgh.github.io/Outiiil/doc/"

# Dépôt principal (source de référence pour la comparaison de pré-déploiement)
UPSTREAM_OWNER = "ArpegorPSGH"
UPSTREAM_REPO = "Outiiil"
UPSTREAM_REMOTE_URL = f"https://github.com/{UPSTREAM_OWNER}/{UPSTREAM_REPO}.git"


class ReleaseContext:
    """Contexte partagé entre prod (release.py) et test (test_prod.py)."""

    def __init__(self, update_url=None, test_repo=None, doc_url=None):
        self.base_dir = BASE_DIR
        self.manifest_path = os.path.join(BASE_DIR, "manifest.json")
        self.background_path = os.path.join(BASE_DIR, "js", "background.js")
        self.bridge_path = os.path.join(BASE_DIR, "js", "bridge.js")
        self.dist_dir = os.path.join(BASE_DIR, "dist")
        self.images_dir = os.path.join(BASE_DIR, "images")
        self.build_script = os.path.join(BASE_DIR, "scripts", "lib", "build_bundle.py")
        self.doc_build_script = os.path.join(BASE_DIR, "scripts", "build_docs.py")
        self.doc_site_dir = os.path.join(BASE_DIR, ".doc_build", "site")

        # URL de mise à jour distante (prod par défaut, test pour test_prod.py)
        self.update_url = update_url or "https://arpegorpsgh.github.io/Outiiil/dist/"
        self.test_repo = test_repo or "Outiiil-test"
        # URL de base de la doc en ligne (prod par défaut, test pour test_prod.py)
        self.doc_url = doc_url or DEFAULT_DOC_URL


# --------------------------------------------------------------------------- #
#  Command execution
# --------------------------------------------------------------------------- #

def run_cmd(cmd, cwd=None, check=True):
    """Exécute une commande système et retourne sa sortie textuelle."""
    cwd = cwd or BASE_DIR
    if cmd.strip().startswith("git "):
        full_cmd = f"git -c safe.directory=* {cmd[4:]}"
    else:
        full_cmd = cmd
    res = subprocess.run(
        full_cmd, cwd=cwd, shell=True,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        text=True, encoding="utf-8", errors="replace",
    )
    if check and res.returncode != 0:
        print(f"Erreur lors de l'exécution : {cmd}", file=sys.stderr)
        print(res.stderr, file=sys.stderr)
        sys.exit(res.returncode)
    return res.stdout.strip()


def compare_versions(v1, v2):
    """Compare deux chaînes de version. Retourne 1 si v1 > v2, 0 si égal, -1 si v1 < v2."""
    if not v1 or not v2:
        return 0
    parts1 = [int(x) for x in str(v1).split('.')]
    parts2 = [int(x) for x in str(v2).split('.')]
    max_len = max(len(parts1), len(parts2))
    parts1 += [0] * (max_len - len(parts1))
    parts2 += [0] * (max_len - len(parts2))
    for p1, p2 in zip(parts1, parts2):
        if p1 > p2:
            return 1
        if p1 < p2:
            return -1
    return 0


def normalize_js(code):
    """Normalise le code JavaScript en supprimant les commentaires, les espaces
    superflus et les points-virgules.

    C'est la même normalisation que celle de compute_socle_hash de
    build_bundle.py, garantissant que les changements cosmétiques ne
    déclenchent pas de fausses correspondances de hash socle.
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

    # --- Normalize whitespace: all whitespace sequences -> single space ---
    code = re.sub(r'\s+', ' ', code)
    # --- Remove semicolons ---
    code = code.replace(';', '')
    return code.strip()


def normalize_manifest(data):
    """Normalise les octets de manifest.json pour la comparaison/hachage.

    Applique : version → "0.0.0", normalisation des chemins d'icônes
    (tout préfixe/icons/X → icons/X), sérialisation JSON déterministe
    (clés triées, ASCII désactivé). Garantit que les changements de version,
    de format et les différences de chemins d'icônes n'affectent pas le
    hash du socle ni ne déclenchent de faux positifs dans verifier_socle_a_changer.
    """
    manifest_obj = json.loads(data.decode("utf-8"))
    manifest_obj["version"] = "0.0.0"

    def _normalize_icons(obj):
        if isinstance(obj, dict):
            for key, value in list(obj.items()):
                if isinstance(value, str):
                    normalized = _normalize_icon_path(value)
                    if normalized is not None:
                        obj[key] = normalized
                elif isinstance(value, dict):
                    _normalize_icons(value)

    _normalize_icons(manifest_obj)
    return json.dumps(manifest_obj, sort_keys=True, ensure_ascii=False).encode("utf-8")


def _normalize_icon_path(value):
    """Normalise un chemin d'icône à la forme canonique, quel que soit le préfixe de répertoire.

    Gère tout chemin se terminant par /icons/<fichier> → icons/<fichier>, ou
    /images/<fichier> → <fichier>. Retourne None si la valeur n'est pas un chemin d'icône.
    Ne normalise que les chemins se terminant par une extension d'image reconnue
    pour éviter de corrompre les motifs glob (ex. "images/*") ou les URL.
    """
    if not isinstance(value, str):
        return None
    # Skip globs, URLs, and paths without recognized image extensions
    if '*' in value or value.startswith(('http://', 'https://')):
        return None
    if not value.endswith(('.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.bmp')):
        return None
    # Normalize path separators
    normalized = value.replace("\\", "/")
    # Any path containing icons/ → icons/<basename>
    if "icons/" in normalized:
        basename = os.path.basename(normalized)
        return "icons/" + basename
    # Any path containing images/ (but not icons/) → <basename>
    if "images/" in normalized:
        basename = os.path.basename(normalized)
        return basename
    return None


def get_latest_github_release_version(owner, repo):
    """Récupère la dernière version de release depuis l'API GitHub.
    Retourne (version, error). version est None en cas d'échec."""
    api_url = f'https://api.github.com/repos/{owner}/{repo}/releases/latest'
    try:
        req = urllib.request.Request(api_url, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'release_common.py'})
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        version = data.get('tag_name') or data.get('name')
        return version, None
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None, "aucune release existante sur GitHub"
        return None, str(e)
    except Exception as e:
        return None, str(e)


def get_gh_authenticated_user():
    """Retourne le login GitHub du compte authentifié via `gh` CLI, ou None."""
    if shutil.which("gh") is None:
        return None
    try:
        res = subprocess.run(
            ["gh", "api", "user", "--jq", ".login"],
            cwd=BASE_DIR,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        if res.returncode == 0:
            login = res.stdout.strip()
            return login or None
    except Exception:
        pass
    return None


def get_repo_owner_repo(remote_url):
    """Extrait (owner, repo) depuis une URL Git de remote.
    Gère https://github.com/owner/repo.git et git@github.com:owner/repo.git."""
    m = re.match(r'https://github\.com/([^/]+)/([^/]+?)(?:\.git)?(?:/.*)?$', remote_url)
    if m:
        return m.group(1), m.group(2)
    m = re.match(r'git@github\.com:([^/]+)/(.+?)(?:\.git)?$', remote_url)
    if m:
        return m.group(1), m.group(2).replace('.git', '')
    return None, None


def get_changed_files_since_tag(tag=None):
    """Retourne la liste des fichiers modifiés depuis le tag Git donné.
    Si tag est None, utilise le dernier tag local (git describe --tags --abbrev=0).
    Retourne (tag, changed_files_list) ou (None, []) si aucun tag trouvé."""
    if tag is None:
        tag = run_cmd("git describe --tags --abbrev=0", check=False)
    if not tag:
        return None, []
    changed = run_cmd(f"git diff --name-only {tag}..HEAD", check=False)
    return tag, [f.strip() for f in changed.splitlines() if f.strip()]


def get_release_branch_push_info(remote_url=None, branch="release"):
    """Inspecte le dernier push sur la branche de release du dépôt principal.

    Vérifie l'existence de la branche distante via `git ls-remote`, la récupère
    via `git fetch` (sans modifier les branches locales), puis lit `dist/version.json`
    afin de déterminer s'il existe déjà un push de distribution et quel commit
    source (`source_commit`) a servi à le construire.

    Returns:
        dict: Informations sur le dernier push (`branch_exists`, `has_push`,
              `head_sha`, `version`, `sha256`, `socle_hash`, `source_commit`,
              `changed_files`, `diff_ok`).
    """
    info = {
        "branch_exists": False,
        "has_push": False,
        "head_sha": None,
        "version": None,
        "sha256": None,
        "socle_hash": None,
        "source_commit": None,
        "changed_files": [],
        "diff_ok": False,
    }

    remote = remote_url or "origin"
    ls_out = run_cmd(f'git ls-remote --heads "{remote}" {branch}', check=False)
    if not ls_out:
        return info

    head_sha = ls_out.splitlines()[0].split()[0]
    info["branch_exists"] = True
    info["head_sha"] = head_sha

    # Récupérer l'état distant sans toucher à la copie de travail locale
    run_cmd(f'git fetch "{remote}" refs/heads/{branch}', check=False)
    version_json_str = get_file_from_commit(head_sha, "dist/version.json")
    if not version_json_str:
        return info

    try:
        version_data = json.loads(version_json_str)
    except Exception:
        return info

    info["has_push"] = True
    info["version"] = version_data.get("version")
    info["sha256"] = version_data.get("sha256")
    info["socle_hash"] = version_data.get("socle_hash")
    source_commit = version_data.get("source_commit")
    info["source_commit"] = source_commit

    if source_commit and re.fullmatch(r"[0-9a-fA-F]{7,40}", source_commit):
        obj_type = run_cmd(f"git cat-file -t {source_commit}", check=False)
        if obj_type != "commit":
            # Si le commit source est absent localement, tenter de le récupérer depuis le dépôt de référence
            run_cmd(f'git fetch --no-tags "{remote}" {source_commit}', check=False)
            obj_type = run_cmd(f"git cat-file -t {source_commit}", check=False)
        if obj_type == "commit":
            diff_out = run_cmd(f"git diff --name-only {source_commit}..HEAD", check=False)
            info["changed_files"] = [f.strip() for f in diff_out.splitlines() if f.strip()]
            info["diff_ok"] = True

    return info


# --------------------------------------------------------------------------- #
#  Git helpers
# --------------------------------------------------------------------------- #

def has_working_tree_changes(ignore_dist=True, extra_ignores=None):
    """Retourne True s'il existe des modifications non commitées dans le répertoire de travail."""
    status = run_cmd("git status --porcelain")
    ignores = [" dist/", " .doc_cache/", " .doc_build/", " doc/"]
    if extra_ignores:
        ignores.extend(extra_ignores)
    lines = [
        line for line in status.splitlines()
        if not (ignore_dist and any(ign in line for ign in ignores))
    ]
    return bool(lines)


def verifier_git_propre(ctx, ignore_dist=True, extra_ignores=None):
    """
    Vérifie que le répertoire Git est propre.
    Par défaut, ignore les modifications du dossier dist/ et des dossiers de build/cache doc.
    """
    status = run_cmd("git status --porcelain")
    ignores = [" dist/", " .doc_cache/", " .doc_build/", " doc/"]
    if extra_ignores:
        ignores.extend(extra_ignores)
    lines = [
        line for line in status.splitlines()
        if not (ignore_dist and any(ign in line for ign in ignores))
    ]
    if lines:
        print("Erreur : Des modifications non commitées sont présentes :", file=sys.stderr)
        for l in lines:
            print("  " + l, file=sys.stderr)
        print("Veuillez commiter ou remiser vos modifications avant de continuer.", file=sys.stderr)
        sys.exit(1)


def get_current_branch(ctx=None):
    """Retourne le nom de la branche Git courante."""
    return run_cmd("git rev-parse --abbrev-ref HEAD")


def get_current_head(ctx=None):
    """Retourne le hash du commit courant (court)."""
    return run_cmd("git rev-parse --short HEAD")


def get_remote_url(ctx=None):
    """Retourne l'URL du remote origin."""
    return run_cmd("git remote get-url origin")


# --------------------------------------------------------------------------- #
#  Manifest
# --------------------------------------------------------------------------- #

def read_manifest(ctx):
    """Lit manifest.json et retourne le dict."""
    with open(ctx.manifest_path, "r", encoding="utf-8") as f:
        return json.load(f)


# --------------------------------------------------------------------------- #
#  Build
# --------------------------------------------------------------------------- #

def build_runtime(ctx, version=None, update_url=None, doc_url=None):
    """
    Build du runtime via build_bundle.py.
    Si version est fournie, build_bundle.py l'utilise à la place du manifeste.
    Si update_url est fournie, build_bundle.py l'utilise pour le calcul du socle_hash.
    Si doc_url est fournie, build_bundle.py l'utilise pour l'URL de doc embarquée.
    """
    cmd = f'python "{ctx.build_script}"'
    if version:
        cmd += f' --version "{version}"'
    if update_url:
        cmd += f' --update-url "{update_url}"'
    if doc_url:
        cmd += f' --doc-url "{doc_url}"'
    print(f"[*] Compilation du runtime{' (' + version + ')' if version else ''}...")
    run_cmd(cmd)

    if not os.path.exists(ctx.dist_dir):
        print("Erreur : La compilation de dist/ a échoué (dossier absent).", file=sys.stderr)
        sys.exit(1)
    if not os.path.exists(os.path.join(ctx.dist_dir, "version.json")):
        print("Erreur : version.json absent après compilation.", file=sys.stderr)
        sys.exit(1)


def build_documentation(ctx, full=True, doc_url=None):
    """
    Génère la documentation statique et dynamique via scripts/build_docs.py
    dans .doc_build/site/.
    Si doc_url est fournie, elle est utilisée pour l'URL de doc en ligne
    (ex. URL du repo de test pour test_prod.py).
    """
    cmd = f'"{sys.executable}" "{ctx.doc_build_script}"'
    if full:
        cmd += " --full"
    if doc_url:
        cmd += f' --doc-url "{doc_url}"'
    print("[*] Génération de la documentation (MkDocs + diagrammes AST)...")
    run_cmd(cmd)

    if not os.path.exists(os.path.join(ctx.doc_site_dir, "index.html")):
        print("Erreur : La génération de la documentation a échoué (index.html absent).", file=sys.stderr)
        sys.exit(1)


# --------------------------------------------------------------------------- #
#  Local sha256 verification
# --------------------------------------------------------------------------- #

def compute_dist_sha256(ctx):
    """
    Vérifie localement que le sha256 de dist/ correspond à version.json.
    Parcourt tous les fichiers dist/ (sauf version.json) dans l'ordre trié,
    et calcule le hash de la même façon que build_bundle.py.

    Retourne le hash calculé.
    """
    dist_version_path = os.path.join(ctx.dist_dir, "version.json")
    with open(dist_version_path, "r", encoding="utf-8") as f:
        dist_version_data = json.load(f)

    dist_entries = []
    for racine, _, fichiers in os.walk(ctx.dist_dir):
        for fichier in fichiers:
            chemin_complet = os.path.join(racine, fichier)
            rel_path = os.path.relpath(chemin_complet, ctx.dist_dir).replace(os.sep, "/")
            if rel_path == "version.json":
                continue
            dist_entries.append(rel_path)
    dist_entries.sort()

    print(f"[*] Fichiers inclus dans le hash local ({len(dist_entries)}):")
    for rel_path in dist_entries:
        print(f"  - {rel_path}")

    sha = hashlib.sha256()
    for rel_path in dist_entries:
        abs_path = os.path.join(ctx.dist_dir, rel_path)
        with open(abs_path, "rb") as f:
            sha.update(f"dist/{rel_path}\n".encode("utf-8"))
            sha.update(f.read())
    computed = sha.hexdigest()

    expected = dist_version_data.get("sha256")
    if expected != computed:
        print(
            f"Erreur : Incohérence locale : version.json indique {expected}, "
            f"mais dist/ vaut {computed}.",
            file=sys.stderr,
        )
        sys.exit(1)

    print(f"[*] SHA-256 local vérifié : {computed}")
    return computed


# --------------------------------------------------------------------------- #
#  Zip socle generation
# --------------------------------------------------------------------------- #

def generate_zip_socle(ctx, version, dev_mode, update_url, zip_path, github_owner=None, github_repo=None, zip_prefix=None, branch=None):
    """
    Génère l'archive zip du socle minimale pour l'installation.

    Contenu du zip :
      - manifest.json  (chemins d'icônes normalisés : images/icons/X → icons/X)
      - js/background.js  (DEV_MODE + BASE_UPDATE_URL + SOCLE_HASH + DEPLOYED_BRANCH + GitHub constants patchés)
      - js/bridge.js
      - icons/  (icônes d'extension)

    Args:
        ctx          : ReleaseContext
        version      : str — version de l'extension (pour le manifest)
        dev_mode     : bool — DEV_MODE dans background.js
        update_url   : str — BASE_UPDATE_URL dans background.js
        zip_path     : str — chemin de destination du zip
        github_owner : str or None — propriétaire GitHub (default: None = keep source 'ArpegorPSGH')
        github_repo  : str or None — repo GitHub (default: None = keep source 'Outiiil')
        zip_prefix   : str or None — préfixe du nom de fichier zip (default: None = keep 'Outiiil-v')
        branch       : str or None — nom de la branche déployée (DEPLOYED_BRANCH dans background.js)
                       (default: None = keep source 'release'; 'test' pour le zip de test)
    """
    # --- manifest.json avec icônes normalisées et version patchée ---
    with open(ctx.manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    # Patcher la version (utile pour les zips de test où la version diffère du manifest source)
    manifest["version"] = version

    # Normaliser les chemins d'icônes de manière cohérente (utilise la même logique
    # que normalize_manifest, mais garde la version réelle dans le manifest du zip).
    if "icons" in manifest and isinstance(manifest["icons"], dict):
        for key, path in list(manifest["icons"].items()):
            normalized = _normalize_icon_path(path)
            if normalized is not None:
                manifest["icons"][key] = normalized
    if "action" in manifest and isinstance(manifest["action"], dict):
        if "default_icon" in manifest["action"]:
            normalized = _normalize_icon_path(manifest["action"]["default_icon"])
            if normalized is not None:
                manifest["action"]["default_icon"] = normalized

    # --- background.js avec DEV_MODE et BASE_UPDATE_URL patchés ---
    with open(ctx.background_path, "r", encoding="utf-8") as f:
        bg_code = f.read()

    bg_code = bg_code.replace(
        "const DEV_MODE = true;",
        f"const DEV_MODE = {'true' if dev_mode else 'false'};",
    )
    bg_code = bg_code.replace(
        "const BASE_UPDATE_URL = 'https://arpegorpsgh.github.io/Outiiil/dist/';",
        f"const BASE_UPDATE_URL = '{update_url}';",
    )

    # Patch SOCLE_HASH from version.json (generated by build_bundle.py).
    # This constant is the hash of the normalized socle files (manifest + bg + bridge),
    # and is compared at runtime against the remote socle_hash in version.json to
    # detect when the installed extension needs reinstallation.
    socle_hash = ""
    version_json_path = os.path.join(ctx.dist_dir, "version.json")
    if os.path.exists(version_json_path):
        with open(version_json_path, "r", encoding="utf-8") as f_ver:
            socle_hash = json.load(f_ver).get("socle_hash", "")
    bg_code = re.sub(
        r"const SOCLE_HASH\s*=\s*[^;]+;",
        f"const SOCLE_HASH = '{socle_hash}';",
        bg_code,
    )

    # Patch GitHub owner + repo + zip prefix so the "blocked" toast buttons point to
    # the correct releases/downloads for the target environment (test vs prod, fork vs upstream).
    if github_owner is not None:
        bg_code = re.sub(
            r"const GITHUB_OWNER\s*=\s*['\"][^'\"]*['\"];",
            f"const GITHUB_OWNER = '{github_owner}';",
            bg_code,
        )
    if github_repo is not None:
        bg_code = bg_code.replace(
            "const GITHUB_REPO = 'Outiiil';",
            f"const GITHUB_REPO = '{github_repo}';",
        )
    if zip_prefix is not None:
        bg_code = bg_code.replace(
            "const GITHUB_ZIP_PREFIX = 'Outiiil-v';",
            f"const GITHUB_ZIP_PREFIX = '{zip_prefix}';",
        )

    # Patch DEPLOYED_BRANCH so la fonction findCompatibleCommit de background.js
    # cherche les commits sur la bonne branche (release en prod, test en pré-déploiement).
    if branch is not None:
        bg_code = re.sub(
            r"const DEPLOYED_BRANCH\s*=\s*[^;]+;",
            f"const DEPLOYED_BRANCH = '{branch}';",
            bg_code,
        )

    # --- bridge.js ---
    with open(ctx.bridge_path, "r", encoding="utf-8") as f:
        bridge_code = f.read()

    with tempfile.TemporaryDirectory() as temp_dir:
        # manifest.json
        with open(os.path.join(temp_dir, "manifest.json"), "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2, ensure_ascii=False)

        # js/
        os.makedirs(os.path.join(temp_dir, "js"), exist_ok=True)
        with open(os.path.join(temp_dir, "js", "background.js"), "w", encoding="utf-8", newline="\n") as f:
            f.write(bg_code)
        with open(os.path.join(temp_dir, "js", "bridge.js"), "w", encoding="utf-8", newline="\n") as f:
            f.write(bridge_code)

        # icons/
        icons_src = os.path.join(ctx.images_dir, "icons")
        if os.path.isdir(icons_src):
            icons_dest = os.path.join(temp_dir, "icons")
            if os.path.exists(icons_dest):
                shutil.rmtree(icons_dest)
            shutil.copytree(icons_src, icons_dest)

        # Création du zip
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zipf:
            for root, _, files in os.walk(temp_dir):
                for file in files:
                    full_path = os.path.join(root, file)
                    rel_path = os.path.relpath(full_path, temp_dir)
                    zipf.write(full_path, rel_path)

    print(f"[*] Archive zip générée : {zip_path}")
    return zip_path


# --------------------------------------------------------------------------- #
#  Deployment to a Git branch
# --------------------------------------------------------------------------- #

def deploy_dist_to_branch(ctx, branch, remote_url, commit_message=None, include_doc=False):
    """
    Déploie le contenu de dist/ (et optionnellement doc/ + .nojekyll) sur une branche Git distante.

    Clone la branche distante (ou crée un orphan si inexistante), copie dist/
    (et doc/ si include_doc=True) dedans, commit et push.

    Args:
        ctx           : ReleaseContext
        branch        : str — nom de la branche cible (ex: 'release' ou 'test')
        remote_url    : str — URL du remote Git
        commit_message: str — message de commit (optionnel)
        include_doc   : bool — si True, déploie aussi doc/ (depuis .doc_build/site) et .nojekyll

    Returns:
        str — hash du commit (ou de l'ancien commit si aucun changement)
    """
    commit_message = commit_message or f"Deploy dist to {branch}"

    with tempfile.TemporaryDirectory() as temp_gh_dir:
        # Clone de la branche (ou création orpheline si la branche n'existe pas)
        run_cmd(
            f'git clone --single-branch --branch {branch} "{remote_url}" "{temp_gh_dir}"',
            check=False,
        )
        if not os.path.exists(os.path.join(temp_gh_dir, ".git")):
            run_cmd(f'git clone "{remote_url}" "{temp_gh_dir}"')
            run_cmd(f"git checkout --orphan {branch}", cwd=temp_gh_dir)
            run_cmd("git rm -rf .", cwd=temp_gh_dir, check=False)

        # Copier dist/ → temp_gh_dir/dist/
        dest_dist = os.path.join(temp_gh_dir, "dist")
        if os.path.exists(dest_dist):
            shutil.rmtree(dest_dist)
        shutil.copytree(ctx.dist_dir, dest_dist)

        # Copier doc/ → temp_gh_dir/doc/ (+ .nojekyll à la racine pour GitHub Pages)
        if include_doc and os.path.isdir(ctx.doc_site_dir):
            dest_doc = os.path.join(temp_gh_dir, "doc")
            if os.path.exists(dest_doc):
                shutil.rmtree(dest_doc)
            shutil.copytree(ctx.doc_site_dir, dest_doc)

            nojekyll_path = os.path.join(temp_gh_dir, ".nojekyll")
            if not os.path.exists(nojekyll_path):
                with open(nojekyll_path, "w", encoding="utf-8") as f:
                    f.write("")

        # Commit & push
        run_cmd("git add -A", cwd=temp_gh_dir)
        status_gh = run_cmd("git status --porcelain", cwd=temp_gh_dir)

        if status_gh:
            run_cmd(f'git commit -m "{commit_message}"', cwd=temp_gh_dir)
            run_cmd(f"git push origin {branch}", cwd=temp_gh_dir)
            print(f"  -> Branche {branch} mise à jour et poussée.")
            return run_cmd("git rev-parse HEAD", cwd=temp_gh_dir)
        else:
            print(f"  -> Aucun changement détecté pour {branch}.")
            return run_cmd("git rev-parse HEAD", cwd=temp_gh_dir)


def create_git_tag(remote_url, branch, tag_name, commit_message=None):
    """Crée (ou met à jour en force) un tag Git sur `branch` du dépôt `remote_url` et le pousse."""
    print(f"[*] Création du tag Git {tag_name} sur '{branch}'...")
    msg = commit_message or f"Release {tag_name}"
    with tempfile.TemporaryDirectory() as temp_tag_dir:
        run_cmd(f'git clone --single-branch --branch {branch} "{remote_url}" "{temp_tag_dir}"')
        run_cmd(f'git tag -fa {tag_name} -m "{msg}"', cwd=temp_tag_dir)
        run_cmd(f"git push -f origin {tag_name}", cwd=temp_tag_dir)
        print(f"  -> Tag Git {tag_name} créé et poussé.")


def publish_github_release(owner, repo, tag_name, zip_path, title, target_branch,
                           notes, replace_existing=False):
    """Publie une release GitHub via `gh` CLI en y joignant l'archive zip du socle.

    Args:
        owner            : str — propriétaire GitHub du dépôt cible.
        repo             : str — nom du dépôt GitHub cible (ex. 'Outiiil' ou 'Outiiil-test').
        tag_name         : str — nom du tag Git associé.
        zip_path         : str — chemin de l'archive zip à joindre en asset.
        title            : str — titre de la release GitHub.
        target_branch    : str — branche cible (ex. 'release' ou 'test').
        notes            : str — notes de release.
        replace_existing : bool — si True, supprime une éventuelle release existante
                           portant le même tag avant de la recréer (idempotence en test).

    Returns:
        tuple[bool, str | None] — (created_via_gh, url_or_output).
    """
    print(f"[*] Publication de la release GitHub sur {owner}/{repo} pour le tag {tag_name}...")
    gh_available = shutil.which("gh") is not None
    if gh_available:
        if replace_existing:
            run_cmd(f'gh release delete {tag_name} --repo {owner}/{repo} --yes', check=False)
        cmd_gh = (
            f'gh release create {tag_name} "{zip_path}" '
            f'--repo {owner}/{repo} '
            f'--title "{title}" '
            f'--target {target_branch} '
            f'--notes "{notes}"'
        )
        res_gh = run_cmd(cmd_gh)
        print(f"  -> Release GitHub créée avec succès via gh CLI : {res_gh}")
        return True, res_gh
    else:
        print(
            f"  -> GitHub CLI (gh) non détecté. Vous pouvez créer la release manuellement "
            f"sur https://github.com/{owner}/{repo}/releases en y joignant {os.path.basename(zip_path)}."
        )
        return False, None


# --------------------------------------------------------------------------- #
#  Remote verification
# --------------------------------------------------------------------------- #

def verify_deployment(ctx, base_url, version, expected_sha256,
                      max_wait_seconds=60, retry_interval_seconds=15):
    """
    Vérifie la cohérence sha256 du déploiement distant.

    Interroge version.json + chaque fichier listé, recalcule le hash global,
    et compare avec expected_sha256. Attend que le CDN se propage si nécessaire.

    Args:
        ctx              : ReleaseContext
        base_url         : str — URL de base (ex: https://arpegorpsgh.github.io/Outiiil/dist/)
        version          : str — version attendue dans version.json
        expected_sha256  : str — hash attendu
        max_wait_seconds : int — durée max d'attente
        retry_interval_seconds : int — intervalle entre tentatives

    Returns:
        bool — True si cohérent, False sinon (ou si timeout)
    """
    version_url = base_url + "version.json"
    start = time.time()

    while True:
        problems = []

        # Cache-busting pour forcer le CDN
        cache_buster = str(int(time.time() * 1000))

        try:
            req = urllib.request.Request(
                version_url + "?_t=" + cache_buster,
                headers={"Cache-Control": "no-cache", "Pragma": "no-cache"},
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            problems.append(f"impossible de lire version.json distant: {e}")
            data = None

        if data:
            remote_version = data.get("version")
            remote_sha = data.get("sha256")

            if remote_version != version:
                problems.append(f"version distante={remote_version}, attendue={version}")
            elif remote_sha != expected_sha256:
                problems.append(f"sha256 version.json distant={remote_sha}, attendu={expected_sha256}")

            # Vérifier chaque fichier individuellement
            remote_entries = []
            if data.get("runtime"):
                remote_entries.append(data["runtime"])
            if data.get("css"):
                remote_entries.append(data["css"])
            remote_entries.extend(data.get("images", []) or [])
            remote_entries.sort()

            try:
                remote_blobs = {}
                for rel_path in remote_entries:
                    diag_url = base_url + rel_path + "?_t=" + cache_buster
                    req = urllib.request.Request(
                        diag_url,
                        headers={"Cache-Control": "no-cache", "Pragma": "no-cache"},
                    )
                    with urllib.request.urlopen(req, timeout=30) as resp:
                        remote_blobs[rel_path] = resp.read()

                # Recalculer le hash global à partir des blobs distants
                combined_length = 0
                for rel_path in remote_entries:
                    combined_length += len(f"dist/{rel_path}\n".encode("utf-8")) + len(remote_blobs[rel_path])
                combined = bytearray(combined_length)
                offset = 0
                for rel_path in remote_entries:
                    prefix = f"dist/{rel_path}\n".encode("utf-8")
                    combined[offset:offset + len(prefix)] = prefix
                    offset += len(prefix)
                    blob = remote_blobs[rel_path]
                    combined[offset:offset + len(blob)] = blob
                    offset += len(blob)

                remote_computed_sha = hashlib.sha256(bytes(combined)).hexdigest()
                if remote_computed_sha != expected_sha256:
                    problems.append(f"sha256 global distant={remote_computed_sha}, attendu={expected_sha256}")
            except Exception as e:
                problems.append(f"impossible de vérifier les fichiers distants: {e}")

        if not problems:
            print(f"[*] Déploiement cohérent pour v{version} (version.json et dist/ vérifiés).")
            return True

        elapsed = time.time() - start
        if elapsed >= max_wait_seconds:
            print(f"[!] Déploiement incohérent : {'; '.join(problems)}.", file=sys.stderr)
            return False

        print(f"[*] Vérification différée de {retry_interval_seconds}s pour laisser le CDN se propager...")
        time.sleep(retry_interval_seconds)


def verify_doc_deployment(ctx, doc_url, max_wait_seconds=60, retry_interval_seconds=15):
    """
    Vérifie la disponibilité et l'intégrité minimale de la documentation déployée
    sur GitHub Pages (index.html, index de recherche JSON et script Mermaid).

    Args:
        ctx                    : ReleaseContext
        doc_url                : str — URL racine de la doc (ex: https://.../doc/)
        max_wait_seconds       : int — durée max d'attente pour la propagation CDN
        retry_interval_seconds : int — intervalle entre tentatives

    Returns:
        bool — True si la documentation répond correctement, False sinon.
    """
    if not doc_url.endswith("/"):
        doc_url += "/"

    start = time.time()
    while True:
        problems = []
        cache_buster = str(int(time.time() * 1000))

        # 1. Vérifier index.html
        try:
            req = urllib.request.Request(
                doc_url + "index.html?_t=" + cache_buster,
                headers={"Cache-Control": "no-cache", "Pragma": "no-cache"},
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                html = resp.read().decode("utf-8", errors="replace")
            if resp.status != 200 or "Outiiil" not in html:
                problems.append("index.html invalide ou incomplet")
        except Exception as e:
            problems.append(f"impossible de lire {doc_url}index.html: {e}")

        # 2. Vérifier search/search_index.json (généré par MkDocs Material)
        if not problems:
            try:
                req = urllib.request.Request(
                    doc_url + "search/search_index.json?_t=" + cache_buster,
                    headers={"Cache-Control": "no-cache", "Pragma": "no-cache"},
                )
                with urllib.request.urlopen(req, timeout=30) as resp:
                    search_data = json.loads(resp.read().decode("utf-8"))
                if not isinstance(search_data, dict) or "docs" not in search_data:
                    problems.append("search_index.json invalide")
            except Exception as e:
                problems.append(f"impossible de lire search/search_index.json: {e}")

        # 3. Vérifier assets/mermaid-init.js
        if not problems:
            try:
                req = urllib.request.Request(
                    doc_url + "assets/mermaid-init.js?_t=" + cache_buster,
                    headers={"Cache-Control": "no-cache", "Pragma": "no-cache"},
                )
                with urllib.request.urlopen(req, timeout=30) as resp:
                    js_txt = resp.read().decode("utf-8", errors="replace")
                if "mermaid" not in js_txt:
                    problems.append("assets/mermaid-init.js invalide")
            except Exception as e:
                problems.append(f"impossible de lire assets/mermaid-init.js: {e}")

        if not problems:
            print(f"[*] Documentation distante vérifiée avec succès : {doc_url}")
            return True

        elapsed = time.time() - start
        if elapsed >= max_wait_seconds:
            print(f"[!] Documentation distante indisponible ou incohérente : {'; '.join(problems)}.", file=sys.stderr)
            return False

        print(f"[*] Vérification doc différée de {retry_interval_seconds}s pour laisser GitHub Pages se propager...")
        time.sleep(retry_interval_seconds)


# --------------------------------------------------------------------------- #
#  Cleanup
# --------------------------------------------------------------------------- #

def cleanup_dist(ctx):
    """Supprime le dossier dist/ local."""
    if os.path.exists(ctx.dist_dir):
        shutil.rmtree(ctx.dist_dir)
        print("[*] Nettoyage local du dossier dist/ effectué.")


def cleanup_zip(zip_path):
    """Supprime l'archive zip socle générée localement après qu'elle a été
    dépensée (uploadée sur une release GitHub ou utilisée pour un test).

    Args:
        zip_path : str or None — chemin absolu du zip à supprimer. Si None ou
                   si le fichier n'existe pas, ne fait rien.
    """
    if zip_path and os.path.exists(zip_path):
        try:
            os.remove(zip_path)
            print(f"[*] Archive zip socle supprimée : {os.path.basename(zip_path)}")
        except OSError as e:
            print(f"[!] Impossible de supprimer {zip_path}: {e}", file=sys.stderr)


def cleanup_test(base_dir):
    """Supprime les archives zip et dossiers de test (`Outiiil-test-*.zip` et
    `Outiiil-test-*` dossiers) éventuellement laissés dans le répertoire racine après
    l'exécution de `test_prod.py`.

    Appelée par `release.py` au moment du nettoyage final, car on suppose que
    les tests pré-déploiement sont terminés à ce stade.

    Args:
        base_dir : str — répertoire racine du projet.
    """
    try:
        for name in os.listdir(base_dir):
            full_path = os.path.join(base_dir, name)
            if name.startswith("Outiiil-test-"):
                if name.endswith(".zip"):
                    try:
                        os.remove(full_path)
                        print(f"[*] Archive zip de test supprimée : {name}")
                    except OSError as e:
                        print(f"[!] Impossible de supprimer {full_path}: {e}", file=sys.stderr)
                elif os.path.isdir(full_path):
                    try:
                        shutil.rmtree(full_path)
                        print(f"[*] Dossier de test supprimé : {name}")
                    except OSError as e:
                        print(f"[!] Impossible de supprimer {full_path}: {e}", file=sys.stderr)
    except OSError as e:
        print(f"[!] Erreur lors du nettoyage des artefacts de test: {e}", file=sys.stderr)


# --------------------------------------------------------------------------- #
#  Rollback helpers
# --------------------------------------------------------------------------- #

def get_file_from_commit(commit_sha, file_path):
    """Lit le contenu d'un fichier depuis un commit Git spécifique (ou tree-ish).

    Args:
        commit_sha : str — commit SHA ou tree-ish (ex. 'origin/release')
        file_path  : str — chemin relatif dans le dépôt (ex. 'dist/version.json')

    Returns:
        Contenu du fichier en chaîne, ou None si le fichier n'existe pas à ce commit.
    """
    result = run_cmd(f'git show {commit_sha}:{file_path}', check=False)
    if not result:
        return None
    return result


def delete_github_release(owner, repo, version):
    """Supprime une release GitHub et son tag Git par nom de version.

    Essaye d'abord la CLI `gh` (qui gère l'authentification automatiquement),
    puis revient à l'API REST GitHub avec la variable d'environnement GITHUB_TOKEN.
    Retourne (deleted_release, deleted_tag) booléens.
    """
    deleted_release = False
    deleted_tag = False

    gh_available = shutil.which("gh") is not None
    token = os.environ.get('GITHUB_TOKEN') or os.environ.get('GH_TOKEN')

    if gh_available:
        # --- Delete release via gh CLI ---
        rc_gh = run_cmd(f'gh release delete {version} --repo {owner}/{repo} --yes', check=False)
        deleted_release = True

        # --- Delete tag via gh CLI ---
        rc_tag = run_cmd(f'git push origin --delete {version}', check=False)
        if rc_tag:
            deleted_tag = True
        else:
            rc_tag = run_cmd(f'gh api repos/{owner}/{repo}/git/refs/tags/{version} -X DELETE', check=False)
            if rc_tag:
                deleted_tag = True
    else:
        # --- Fall back to GitHub REST API ---
        headers = {'Accept': 'application/vnd.github+json', 'User-Agent': 'release_common.py'}
        if token:
            headers['Authorization'] = f'token {token}'
        else:
            print(f"  [!] Aucun token GitHub trouvé (GITHUB_TOKEN/GH_TOKEN). "
                  f"Les appels API DELETE sans auth échoueront (limite 60 req/h, pas de DELETE).",
                  file=sys.stderr)

        # 1. Find and delete the GitHub release by tag name
        release_url = f'https://api.github.com/repos/{owner}/{repo}/releases/tags/{version}'
        try:
            req = urllib.request.Request(release_url, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as resp:
                release_data = json.loads(resp.read().decode('utf-8'))
                release_id = release_data.get('id')
                if release_id:
                    del_req = urllib.request.Request(
                        f'https://api.github.com/repos/{owner}/{repo}/releases/{release_id}',
                        method='DELETE', headers=headers
                    )
                    urllib.request.urlopen(del_req, timeout=30)
                    deleted_release = True
                    print(f"  -> Release GitHub v{version} supprimée (id={release_id}).")
        except urllib.error.HTTPError as e:
            if e.code == 401:
                print(f"  -> [!] API GitHub 401 Unauthorized (release). "
                      f"Configurez GITHUB_TOKEN ou le gh CLI.", file=sys.stderr)
            elif e.code != 404:
                print(f"  -> [!] Erreur API GitHub (release) : {e.code} {e.reason}", file=sys.stderr)
        except Exception as e:
            print(f"  -> [!] Erreur lors de la suppression de la release : {e}", file=sys.stderr)

        # 2. Delete the git tag via GitHub API
        ref_url = f'https://api.github.com/repos/{owner}/{repo}/git/refs/tags/{version}'
        try:
            del_req = urllib.request.Request(ref_url, method='DELETE', headers=headers)
            urllib.request.urlopen(del_req, timeout=30)
            deleted_tag = True
            print(f"  -> Tag Git v{version} supprimé.")
        except urllib.error.HTTPError as e:
            if e.code == 401:
                print(f"  -> [!] API GitHub 401 Unauthorized (tag). "
                      f"Configurez GITHUB_TOKEN ou le gh CLI.", file=sys.stderr)
            elif e.code != 404:
                print(f"  -> [!] Erreur API GitHub (tag) : {e.code} {e.reason}", file=sys.stderr)
        except Exception as e:
            print(f"  -> [!] Erreur lors de la suppression du tag : {e}", file=sys.stderr)

    if not deleted_release:
        print(f"  -> [!] Aucune release GitHub trouvée ou supprimée pour v{version}.")
    if not deleted_tag:
        print(f"  -> [!] Aucun tag Git supprimé pour v{version}.")

    return deleted_release, deleted_tag
