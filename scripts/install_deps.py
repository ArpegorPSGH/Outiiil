#!/usr/bin/env python3
"""
scripts/install_deps.py
Script d'installation et de vérification des dépendances du projet Outiiil.

Fonctionnalités :
  1. Vérifie la version de Python (>= 3.8) et initialise `pip` si nécessaire.
  2. Installe (ou vérifie avec `--check`) les dépendances Python listées dans
     `requirements-doc.txt` (`mkdocs`, `mkdocs-material`).
  3. Vérifie la présence de `node`, `git` et `gh` dans le PATH, et tente
     automatiquement leur installation via le gestionnaire de paquets du système
     (`winget` / `choco` / `scoop` sur Windows, `brew` sur macOS,
     `apt-get` / `dnf` / `yum` / `pacman` / `zypper` / `apk` sur Linux)
     lorsqu'ils sont absents (sauf avec `--check`).

Usage :
  python scripts/install_deps.py [--check] [--upgrade] [--no-gh]
"""

import argparse
import os
import platform
import shutil
import subprocess
import sys

# --- Configuration ---

# Forcer l'encodage UTF-8 sur stdout pour afficher correctement les accents sous Windows
try:
    sys.stdout.reconfigure(encoding="utf-8")
except (AttributeError, OSError):
    pass

# Chemin racine du dépôt (parent de scripts/)
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Fichier listant les dépendances Python requises pour générer la documentation
REQUIREMENTS_DOC = os.path.join(BASE_DIR, "requirements-doc.txt")
# Version minimale de Python supportée par les scripts du projet
MIN_PYTHON = (3, 8)


# --- Utilitaires système et PATH ---

def _run_version_cmd(cmd):
    """Exécute une commande de version et retourne la première ligne de sortie ou None."""
    try:
        res = subprocess.run(
            cmd,
            cwd=BASE_DIR,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if res.returncode == 0:
            # Certains outils (ex. anciennes versions ou wrappers) écrivent leur version sur stderr
            out = (res.stdout or res.stderr or "").strip()
            return out.splitlines()[0] if out else "disponible"
    except OSError:
        # L'exécutable est absent ou inaccessible depuis le PATH courant
        pass
    return None


def _refresh_windows_path():
    """Actualise os.environ['PATH'] depuis le Registre Windows et les dossiers standards."""
    if os.name != "nt":
        return

    extra_dirs = []
    # Relire le PATH système et utilisateur depuis le Registre car un installeur (winget/choco)
    # ne met pas à jour les variables d'environnement du processus Python déjà lancé
    try:
        import winreg

        for root, subkey in (
            (winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
            (winreg.HKEY_CURRENT_USER, r"Environment"),
        ):
            try:
                with winreg.OpenKey(root, subkey) as key:
                    val, _ = winreg.QueryValueEx(key, "Path")
                    if val:
                        extra_dirs.extend(os.path.expandvars(p) for p in val.split(";") if p.strip())
            except OSError:
                pass
    except ImportError:
        pass

    # Ajouter les emplacements d'installation standards en secours si le Registre ne les expose pas encore
    program_files = os.environ.get("ProgramFiles", r"C:\Program Files")
    program_files_x86 = os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")
    local_app_data = os.environ.get("LOCALAPPDATA", "")
    user_profile = os.environ.get("USERPROFILE", "")
    extra_dirs.extend([
        os.path.join(program_files, "nodejs"),
        os.path.join(program_files_x86, "nodejs"),
        os.path.join(program_files, "Git", "cmd"),
        os.path.join(program_files, "Git", "bin"),
        os.path.join(program_files, "GitHub CLI"),
        os.path.join(local_app_data, "Programs", "Git", "cmd") if local_app_data else "",
        os.path.join(local_app_data, "Microsoft", "WinGet", "Links") if local_app_data else "",
        os.path.join(user_profile, "scoop", "shims") if user_profile else "",
    ])

    # Dédupliquer les dossiers de façon insensible à la casse sous Windows avant de réécrire PATH
    current_parts = [p for p in os.environ.get("PATH", "").split(os.pathsep) if p]
    seen = {os.path.normcase(os.path.normpath(p)) for p in current_parts}
    for d in extra_dirs:
        if not d or not os.path.isdir(d):
            continue
        norm = os.path.normcase(os.path.normpath(d))
        if norm not in seen:
            current_parts.append(d)
            seen.add(norm)
    os.environ["PATH"] = os.pathsep.join(current_parts)


# --- Vérification Python et dépendances pip ---

def check_python():
    """Vérifie que l'interpréteur Python respecte la version minimale."""
    ver = sys.version_info[:3]
    ver_str = f"{ver[0]}.{ver[1]}.{ver[2]}"
    if ver[:2] < MIN_PYTHON:
        print(
            f"[ERREUR] Python {MIN_PYTHON[0]}.{MIN_PYTHON[1]}+ requis "
            f"(détecté : {ver_str} — {sys.executable}).",
            file=sys.stderr,
        )
        return False
    print(f"[OK] Python {ver_str} ({sys.executable})")
    return True


def install_python_requirements(check_only=False, upgrade=False):
    """Installe ou vérifie les dépendances Python de requirements-doc.txt."""
    if not os.path.exists(REQUIREMENTS_DOC):
        print(f"[ERREUR] Fichier introuvable : {REQUIREMENTS_DOC}", file=sys.stderr)
        return False

    if not check_only:
        # Vérifier la présence de pip et tenter de l'initialiser via ensurepip si absent
        pip_ver = _run_version_cmd([sys.executable, "-m", "pip", "--version"])
        if not pip_ver:
            print("[*] pip absent — tentative d'initialisation via ensurepip...")
            subprocess.run([sys.executable, "-m", "ensurepip", "--upgrade"], cwd=BASE_DIR)
            pip_ver = _run_version_cmd([sys.executable, "-m", "pip", "--version"])

        if not pip_ver:
            print(
                "[ERREUR] pip est introuvable pour cet interpréteur Python.\n"
                "  Installez pip puis relancez ce script.",
                file=sys.stderr,
            )
            return False

        # Construire et exécuter l'installation pip depuis requirements-doc.txt
        cmd = [sys.executable, "-m", "pip", "install"]
        if upgrade:
            cmd.append("--upgrade")
        cmd.extend(["-r", REQUIREMENTS_DOC])

        print(f"[*] Installation des dépendances Python depuis {os.path.basename(REQUIREMENTS_DOC)}...")
        res = subprocess.run(cmd, cwd=BASE_DIR)
        if res.returncode != 0:
            print("[ERREUR] Échec de l'installation via pip.", file=sys.stderr)
            return False

    # Vérifier la disponibilité effective des paquets mkdocs et mkdocs-material
    mkdocs_ver = _run_version_cmd([sys.executable, "-m", "mkdocs", "--version"])
    mat_ok = _run_version_cmd(
        [sys.executable, "-c", "import material; print(getattr(material, '__file__', 'ok'))"]
    )

    ok = True
    if mkdocs_ver:
        print(f"[OK] {mkdocs_ver}", flush=True)
    else:
        # Vider stdout avant d'écrire sur stderr afin d'éviter l'entrelacement des lignes dans le terminal
        sys.stdout.flush()
        print("[MANQUANT] mkdocs (exécutez : python scripts/install_deps.py)", file=sys.stderr)
        ok = False

    if mat_ok:
        print("[OK] mkdocs-material", flush=True)
    else:
        sys.stdout.flush()
        print("[MANQUANT] mkdocs-material (exécutez : python scripts/install_deps.py)", file=sys.stderr)
        ok = False

    return ok


# --- Installation et vérification des outils système ---

def _print_install_hint(tool):
    """Affiche une indication d'installation manuelle adaptée au système d'exploitation."""
    system = platform.system().lower()
    hints = {
        "node": {
            "windows": "winget install OpenJS.NodeJS.LTS  (ou https://nodejs.org/)",
            "darwin": "brew install node  (ou https://nodejs.org/)",
            "linux": "sudo apt-get install -y nodejs  (ou nvm / https://nodejs.org/)",
        },
        "git": {
            "windows": "winget install Git.Git  (ou https://git-scm.com/)",
            "darwin": "xcode-select --install  (ou brew install git)",
            "linux": "sudo apt-get install -y git  (ou gestionnaire de paquets de votre distribution)",
        },
        "gh": {
            "windows": "winget install GitHub.cli  (ou https://cli.github.com/)",
            "darwin": "brew install gh",
            "linux": "https://cli.github.com/ (paquet gh)",
        },
    }
    os_key = "windows" if "windows" in system else ("darwin" if "darwin" in system else "linux")
    hint = hints.get(tool, {}).get(os_key)
    if hint:
        print(f"    -> Installation manuelle suggérée : {hint}")


def _sudo_prefix():
    """Retourne ['sudo'] sur POSIX si l'utilisateur n'est pas root et que sudo existe."""
    if os.name == "nt":
        return []
    # Éviter sudo inutile si le script tourne déjà en root (ex. conteneur Docker)
    if hasattr(os, "geteuid") and os.geteuid() == 0:
        return []
    return ["sudo"] if shutil.which("sudo") else []


class _SystemInstaller:
    """Encapsule la détection du gestionnaire de paquets système et l'installation des outils."""

    def __init__(self):
        """Initialise le détecteur de plateforme et l'état de mise à jour apt."""
        self.system = platform.system().lower()
        # Mémorise si `apt-get update` a déjà été exécuté durant cette session pour éviter les répétitions
        self._apt_updated = False

    def install(self, tool):
        """Tente d'installer `tool` ('node', 'git' ou 'gh'). Retourne True si disponible après coup."""
        if "windows" in self.system:
            ok = self._install_windows(tool)
            # Recharger le PATH Windows pour rendre immédiatement visible l'outil fraîchement installé
            _refresh_windows_path()
            return ok or (shutil.which(tool) is not None)
        if "darwin" in self.system:
            ok = self._install_macos(tool)
            return ok or (shutil.which(tool) is not None)
        ok = self._install_linux(tool)
        return ok or (shutil.which(tool) is not None)

    def _run(self, cmd):
        """Exécute une commande d'installation système et retourne True si le code de sortie est nul."""
        print(f"    Exécution : {' '.join(cmd)}")
        res = subprocess.run(cmd, cwd=BASE_DIR)
        return res.returncode == 0

    def _install_windows(self, tool):
        """Tente l'installation d'un outil sous Windows via winget, choco puis scoop."""
        if shutil.which("winget"):
            ids = {
                "node": "OpenJS.NodeJS.LTS",
                "git": "Git.Git",
                "gh": "GitHub.cli",
            }
            pkg_id = ids.get(tool)
            if pkg_id:
                if self._run([
                    "winget", "install", "--id", pkg_id, "--exact",
                    "--accept-source-agreements", "--accept-package-agreements",
                ]):
                    return True
        if shutil.which("choco"):
            pkgs = {"node": "nodejs-lts", "git": "git", "gh": "gh"}
            if self._run(["choco", "install", pkgs[tool], "-y"]):
                return True
        if shutil.which("scoop"):
            pkgs = {"node": "nodejs-lts", "git": "git", "gh": "gh"}
            if self._run(["scoop", "install", pkgs[tool]]):
                return True
        return False

    def _install_macos(self, tool):
        """Tente l'installation d'un outil sous macOS via Homebrew ou xcode-select pour Git."""
        if shutil.which("brew"):
            pkgs = {"node": "node", "git": "git", "gh": "gh"}
            return self._run(["brew", "install", pkgs[tool]])
        if tool == "git" and shutil.which("xcode-select"):
            return self._run(["xcode-select", "--install"])
        return False

    def _install_linux(self, tool):
        """Tente l'installation d'un outil sous Linux selon le gestionnaire de paquets disponible."""
        sudo = _sudo_prefix()
        if shutil.which("apt-get"):
            pkgs = {"node": "nodejs", "git": "git", "gh": "gh"}
            if not self._apt_updated:
                self._run(sudo + ["apt-get", "update"])
                self._apt_updated = True
            return self._run(sudo + ["apt-get", "install", "-y", pkgs[tool]])
        if shutil.which("dnf"):
            pkgs = {"node": "nodejs", "git": "git", "gh": "gh"}
            return self._run(sudo + ["dnf", "install", "-y", pkgs[tool]])
        if shutil.which("yum"):
            pkgs = {"node": "nodejs", "git": "git", "gh": "gh"}
            return self._run(sudo + ["yum", "install", "-y", pkgs[tool]])
        if shutil.which("pacman"):
            pkgs = {"node": "nodejs", "git": "git", "gh": "github-cli"}
            return self._run(sudo + ["pacman", "-S", "--noconfirm", pkgs[tool]])
        if shutil.which("zypper"):
            pkgs = {"node": "nodejs", "git": "git", "gh": "gh"}
            return self._run(sudo + ["zypper", "install", "-y", pkgs[tool]])
        if shutil.which("apk"):
            pkgs = {"node": "nodejs", "git": "git", "gh": "github-cli"}
            return self._run(sudo + ["apk", "add", pkgs[tool]])
        return False


def check_and_install_external_tools(check_only=False, skip_gh=False):
    """Vérifie et installe automatiquement si nécessaire les outils système (node, git, gh)."""
    # Définition des outils : (binaire, nom affiché, commande de version, obligatoire, rôle)
    tools = [
        ("node", "Node.js", ["node", "--version"], True, "requis pour la documentation AST"),
        ("git", "Git", ["git", "--version"], True, "requis pour release/test_prod/rollback"),
        ("gh", "GitHub CLI", ["gh", "--version"], False, "optionnel, utilisé par release.py, test_prod.py et rollback.py"),
    ]

    installer = _SystemInstaller()
    required_ok = True
    installed_any = False

    for bin_name, display_name, ver_cmd, required, role_desc in tools:
        if bin_name == "gh" and skip_gh:
            print(f"[IGNORÉ] {display_name} ('{bin_name}') ignoré (--no-gh).")
            continue

        # Outil déjà présent dans le PATH : afficher sa version et passer au suivant
        if shutil.which(bin_name):
            ver = _run_version_cmd(ver_cmd) or "disponible"
            print(f"[OK] {display_name} : {ver}")
            continue

        # En mode --check, signaler l'absence sans modifier le système
        if check_only:
            tag = "[MANQUANT]" if required else "[OPTIONNEL]"
            if required:
                sys.stdout.flush()
                print(f"{tag} {display_name} ('{bin_name}') introuvable dans le PATH ({role_desc}).", file=sys.stderr)
                _print_install_hint(bin_name)
                required_ok = False
            else:
                print(f"{tag} {display_name} ('{bin_name}') introuvable dans le PATH ({role_desc}).")
                _print_install_hint(bin_name)
            continue

        # Tentative d'installation automatique lorsque l'outil est absent
        print(f"[*] {display_name} ('{bin_name}') absent — tentative d'installation automatique...")
        installed = installer.install(bin_name)
        if installed and shutil.which(bin_name):
            ver = _run_version_cmd(ver_cmd) or "installé"
            print(f"[OK] {display_name} installé : {ver}")
            installed_any = True
        elif installed:
            # Sous Windows notamment, certains installeurs modifient le PATH système sans visibilité immédiate
            print(
                f"[AVERTISSEMENT] {display_name} a été installé mais '{bin_name}' n'est pas encore visible "
                f"dans le PATH de ce terminal. Redémarrez le terminal après la fin du script."
            )
            installed_any = True
        else:
            if required:
                print(
                    f"[MANQUANT] Impossible d'installer automatiquement {display_name} ({role_desc}).",
                    file=sys.stderr,
                )
                _print_install_hint(bin_name)
                required_ok = False
            else:
                print(
                    f"[AVERTISSEMENT] Installation automatique de {display_name} impossible ({role_desc})."
                )
                _print_install_hint(bin_name)

    if installed_any and os.name == "nt":
        print("[*] Note Windows : si une commande reste introuvable ensuite, rouvrez votre terminal pour recharger le PATH.")

    return required_ok


# --- Point d'entrée CLI ---

def main():
    """Analyse les arguments CLI et orchestre la vérification/installation des dépendances."""
    parser = argparse.ArgumentParser(
        description="Installe et vérifie les dépendances du projet Outiiil."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Vérifie uniquement la présence des dépendances sans rien installer.",
    )
    parser.add_argument(
        "--upgrade",
        action="store_true",
        help="Met à jour les dépendances Python vers les dernières versions compatibles.",
    )
    parser.add_argument(
        "--no-gh",
        action="store_true",
        help="Ne tente pas d'installer GitHub CLI ('gh', outil optionnel).",
    )
    args = parser.parse_args()

    print("========================================")
    print("  OUTIIIL - Dépendances du projet")
    print("========================================")

    ok_python = check_python()
    ok_pip = install_python_requirements(check_only=args.check, upgrade=args.upgrade)
    ok_tools = check_and_install_external_tools(check_only=args.check, skip_gh=args.no_gh)

    print("----------------------------------------", flush=True)
    if ok_python and ok_pip and ok_tools:
        print("Toutes les dépendances requises sont prêtes.")
        print("Commandes utiles :")
        print("  - Générer le bundle runtime : python scripts/lib/build_bundle.py")
        print("  - Générer la documentation  : python scripts/build_docs.py")
        print("  - Ouvrir la doc locale      : python scripts/serve_doc.py (ou ouvrir_doc.bat)")
        sys.exit(0)
    else:
        print("Certaines dépendances requises sont manquantes. Corrigez les erreurs ci-dessus.", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
