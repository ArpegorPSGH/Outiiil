#!/usr/bin/env python3
"""
scripts/build_docs.py
Génère la documentation HTML statique + dynamique d'Outiiil.

Étapes :
  1. Exécute `node scripts/doc/extract_docs.js` (analyse AST incrémentale + cache `.doc_cache/`
     + écriture conditionnelle dans `.doc_build/src/` et `.doc_build/mkdocs.yml`).
  2. Exécute `python -m mkdocs build` pour générer le site HTML dans `.doc_build/site/`
     (ou vers `--output`). Utilise `--dirty` par défaut lorsque le site existe déjà
     pour des builds locaux quasi instantanés.

Usage :
  python scripts/build_docs.py [--full] [--max-depth 3] [--output DIR] [--clean]
                               [--strict] [--verbose] [--doc-url URL]
"""

import argparse
import hashlib
import os
import shutil
import subprocess
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTRACT_SCRIPT = os.path.join(BASE_DIR, "scripts", "doc", "extract_docs.js")
DOC_CACHE_DIR = os.path.join(BASE_DIR, ".doc_cache")
DOC_BUILD_DIR = os.path.join(BASE_DIR, ".doc_build")
MKDOCS_YML = os.path.join(DOC_BUILD_DIR, "mkdocs.yml")
DEFAULT_SITE_DIR = os.path.join(DOC_BUILD_DIR, "site")
DEFAULT_DOC_URL = "https://arpegorpsgh.github.io/Outiiil/doc/"


def check_dependencies():
    """Vérifie la présence de Node.js et de mkdocs + mkdocs-material."""
    if shutil.which("node") is None:
        print("Erreur : Node.js ('node') est introuvable dans le PATH.", file=sys.stderr)
        sys.exit(1)

    res = subprocess.run(
        [sys.executable, "-m", "mkdocs", "--version"],
        cwd=BASE_DIR,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if res.returncode != 0:
        print(
            "Erreur : MkDocs est introuvable pour cet interpréteur Python.\n"
            "Installez les dépendances avec :\n"
            "  python scripts/install_deps.py",
            file=sys.stderr,
        )
        sys.exit(1)

    res_mat = subprocess.run(
        [sys.executable, "-c", "import material"],
        cwd=BASE_DIR,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    if res_mat.returncode != 0:
        print(
            "Erreur : Le thème 'mkdocs-material' est introuvable.\n"
            "Installez les dépendances avec :\n"
            "  python scripts/install_deps.py",
            file=sys.stderr,
        )
        sys.exit(1)


def _file_sha256(path):
    """Retourne l'empreinte SHA-256 du fichier, ou None s'il n'existe pas."""
    if not os.path.exists(path):
        return None
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def build_docs(full=False, max_depth=3, output_dir=None, clean=False, strict=False, verbose=False, doc_url=None):
    """Exécute l'extraction AST puis la génération du site MkDocs.

    Args:
        full (bool): Force une ré-analyse AST et un build MkDocs sans --dirty.
        max_depth (int): Profondeur maximale d'expansion des diagrammes de flux.
        output_dir (str | None): Dossier de sortie HTML (None = .doc_build/site).
        clean (bool): Supprime .doc_cache/ et .doc_build/ avant de reconstruire.
        strict (bool): Active le mode strict de MkDocs.
        verbose (bool): Affiche davantage de détails lors de l'extraction.
        doc_url (str | None): URL de base de la doc en ligne (None = URL par défaut).

    Returns:
        str: Chemin absolu du site généré.
    """
    check_dependencies()

    if clean:
        for d in (DOC_CACHE_DIR, DOC_BUILD_DIR):
            if os.path.exists(d):
                shutil.rmtree(d)
                print(f"[*] Nettoyage effectué : {os.path.relpath(d, BASE_DIR)}")

    site_dir = os.path.abspath(output_dir) if output_dir else DEFAULT_SITE_DIR
    mkdocs_hash_before = _file_sha256(MKDOCS_YML)

    # 1. Extraction AST + génération Markdown/Mermaid
    node_cmd = ["node", EXTRACT_SCRIPT, "--max-depth", str(max_depth)]
    if full or clean:
        node_cmd.append("--force")
    if verbose:
        node_cmd.append("--verbose")

    env = os.environ.copy()
    env.setdefault("NO_MKDOCS_2_WARNING", "1")
    env["OUTIIIL_DOC_BASE_URL"] = doc_url or DEFAULT_DOC_URL

    res_node = subprocess.run(node_cmd, cwd=BASE_DIR, env=env)
    if res_node.returncode != 0:
        print("Erreur lors de l'extraction de la documentation (extract_docs.js).", file=sys.stderr)
        sys.exit(res_node.returncode)

    if not os.path.exists(MKDOCS_YML):
        print(f"Erreur : {MKDOCS_YML} introuvable après extraction.", file=sys.stderr)
        sys.exit(1)

    mkdocs_hash_after = _file_sha256(MKDOCS_YML)
    nav_changed = (mkdocs_hash_before is None) or (mkdocs_hash_before != mkdocs_hash_after)

    # 2. Build MkDocs (--dirty uniquement si build incrémental, nav inchangée et site déjà existant)
    can_dirty = (
        not full
        and not clean
        and not nav_changed
        and output_dir is None
        and os.path.exists(os.path.join(site_dir, "index.html"))
    )

    mkdocs_cmd = [
        sys.executable, "-m", "mkdocs", "build",
        "-f", MKDOCS_YML,
        "-d", site_dir,
    ]
    if can_dirty:
        mkdocs_cmd.append("--dirty")
    if strict:
        mkdocs_cmd.append("--strict")

    mode_label = "incrémental (--dirty)" if can_dirty else "complet"
    print(f"[*] Génération du site MkDocs ({mode_label}) -> {os.path.relpath(site_dir, BASE_DIR)}...")
    res_mk = subprocess.run(mkdocs_cmd, cwd=BASE_DIR, env=env)
    if res_mk.returncode != 0:
        print("Erreur lors de la génération MkDocs.", file=sys.stderr)
        sys.exit(res_mk.returncode)

    print(f"[*] Documentation générée avec succès : {site_dir}")
    return site_dir


def main():
    """Point d'entrée CLI : analyse les arguments et lance la génération du site."""
    parser = argparse.ArgumentParser(
        description="Génère la documentation statique et dynamique d'Outiiil (MkDocs Material + Mermaid)."
    )
    parser.add_argument("--full", "--force", action="store_true",
                        help="Force la ré-analyse AST complète et un build MkDocs complet (sans --dirty).")
    parser.add_argument("--max-depth", type=int, default=3,
                        help="Profondeur maximale d'expansion des diagrammes de flux (défaut: 3).")
    parser.add_argument("--output", "-o", default=None,
                        help="Dossier de sortie HTML (défaut: .doc_build/site).")
    parser.add_argument("--clean", action="store_true",
                        help="Supprime .doc_cache/ et .doc_build/ avant de reconstruire.")
    parser.add_argument("--strict", action="store_true",
                        help="Active le mode strict de MkDocs.")
    parser.add_argument("--verbose", "-v", action="store_true",
                        help="Affiche davantage de détails lors de l'extraction.")
    parser.add_argument("--doc-url", default=None,
                        help="URL de base de la doc en ligne (défaut: "
                             + DEFAULT_DOC_URL + ").")
    args = parser.parse_args()

    build_docs(
        full=args.full,
        max_depth=args.max_depth,
        output_dir=args.output,
        clean=args.clean,
        strict=args.strict,
        verbose=args.verbose,
        doc_url=args.doc_url,
    )


if __name__ == "__main__":
    main()
