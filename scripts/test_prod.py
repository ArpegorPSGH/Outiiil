#!/usr/bin/env python3
"""
scripts/test_prod.py
Test pré-déploiement : simule le workflow complet de release mais sur un repo/branche de test,
SANS pousser de code source sur la branche `release` d'Outiiil (pas de déploiement Outiiil).

Le script reproduit au plus près `scripts/release.py` en conditions réelles :
  - Évaluation des conditions par rapport à la dernière release GitHub et au dernier
    push sur la branche `release` du repo principal (Outiiil) ; en l'absence de release
    ou de push existant sur Outiiil, la release et le push sont effectués sur le repo de test
  - Build du runtime (version suffixée)
  - Génération complète de la documentation (MkDocs + diagrammes AST)
  - Génération systématique d'un zip socle local (DEV_MODE=false) pointant vers le repo de test
  - Déploiement (push) de dist/ et doc/ (+ .nojekyll) sur le repo secondaire (GitHub Pages)
  - Création du tag Git et publication de la Release GitHub sur le repo secondaire (avec le zip)
    lorsque le socle a changé ou qu'aucune release n'existe encore sur Outiiil

Workflow :
  1. Vérifie que le répertoire Git est propre.
  2. Calcule une version de test (Chrome-valide, basée sur le SHA du commit).
  3. Évalue les conditions de release par rapport au repo principal Outiiil
     (dernière release GitHub + dernier push sur `release`).
  4. Compile le runtime via build_bundle.py (--version <test_version>).
  5. Vérifie localement la cohérence sha256 de dist/.
  6. Génère la documentation complète via build_docs.py --full.
  7. Génère l'archive zip socle locale avec DEV_MODE=false et BASE_UPDATE_URL=test.
  8. Déploie dist/ et doc/ (+ .nojekyll) sur la branche test du repo secondaire (GitHub Pages).
  9. (Optionnel) Vérifie la cohérence sha256 du déploiement distant et la disponibilité de la doc.
 10. Crée le tag Git et publie la Release GitHub sur le repo secondaire si le socle a changé
     (ou en l'absence de release sur Outiiil).
 11. Nettoie dist/ localement (conserve le zip local pour installation manuelle).

Prérequis :
  - Un repo secondaire GitHub sur votre compte (ex: Outiiil-test) avec GitHub Pages
    activé sur sa branche test. Créez-le une fois via l'interface GitHub.
  - Le remote 'origin' peut pointer directement vers le repo principal (Outiiil)
    ou vers un fork.
  - GitHub CLI (`gh`) authentifié pour détecter automatiquement votre compte GitHub
    (sinon précisez `--test-owner`) et publier automatiquement la release de test.

Usage :
  python scripts/test_prod.py [options]

Options:
  --test-owner COMPTE     Propriétaire GitHub du repo de test (default: compte gh, sinon origin)
  --test-repo NOM         Nom du repo secondaire pour le serving (default: Outiiil-test)
  --test-branch BRANCHE   Branche du repo secondaire pour dist/ (default: test)
  --test-version VERSION  Version de test manuelle (sinon, calculée depuis le SHA)
  --verify                Vérifie la cohérence sha256 du déploiement (lent, ~60s)
  --no-commit-check       Désactive la vérification Git propre
  --keep-dist             Ne pas nettoyer dist/ après le test
"""

import argparse
import os
import sys

# --- Imports partagés ---

# Ajouter scripts/lib au PYTHONPATH pour importer les helpers communs de release
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
import release_common as rc

# Importer la logique partagée d'évaluation des conditions de release depuis release.py
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from release import BRANCH_RELEASE, evaluer_conditions_release


# --- Évaluation des conditions et génération de version ---

def _report_release_conditions(prod_version, remote_url=None):
    """Évalue et affiche (sans bloquer) les conditions de release en prenant
    comme référence la dernière release et le dernier push sur la branche
    `release` du dépôt principal Outiiil (ou de `remote_url` si précisé).
    """
    ref_remote = remote_url or rc.UPSTREAM_REMOTE_URL
    ref_owner, ref_repo = rc.get_repo_owner_repo(ref_remote)
    ref_label = f"{ref_owner}/{ref_repo}" if ref_owner and ref_repo else ref_remote
    print("\n" + "-" * 55)
    print(f"  Vérification des conditions de release (référence : {ref_label})")
    print("-" * 55)

    try:
        cond = evaluer_conditions_release(
            prod_version, remote_url=ref_remote, branch_release=BRANCH_RELEASE
        )
    except Exception as e:
        # En pré-déploiement, une erreur réseau/API ne doit pas bloquer le test : on simule une release complète
        cond = {
            "socle_a_changer": True,
            "raison_socle": f"erreur lors de la vérification : {e}",
            "latest_version": None,
            "push_info": {"has_push": False},
            "issues": [f"VÉRIFICATION : erreur lors de l'évaluation : {e}"],
        }

    if not cond["push_info"].get("has_push"):
        print(f"  [*] Aucun push existant sur '{BRANCH_RELEASE}' de {ref_label} : le push sera effectué.")

    issues = cond["issues"]
    if issues:
        print("\n  ⚠️  CONDITIONS SPÉCIALES DÉTECTÉES (informationnel) :")
        for i, issue in enumerate(issues, 1):
            print(f"    {i}. {issue}")
    else:
        print("  ✅ Aucune condition spéciale détectée.")
    print("-" * 55)
    return cond


def make_test_version(prod_version):
    """
    Génère une version de test Chrome-valide (4 parties séparées par des points).

    Utilise un hash court du commit pour garantir l'unicité et
    l'ordre de comparaison (version de test > version prod).

    Exemple : 3.22.27 → 3.22.27.47813
    """
    short_sha = rc.get_current_head()
    # Chrome exige 4 composantes entières <= 65535 dans manifest.json
    sha_int = int(short_sha[:4], 16) % 65536
    return f"{prod_version}.{sha_int}"


# --- Point d'entrée CLI ---

def main():
    """Orchestre le build, la génération documentaire et le déploiement sur le dépôt de test."""
    parser = argparse.ArgumentParser(
        description="Test pré-déploiement : build + déploiement dist/ et doc/ + zip socle + release sur un repo de test.",
    )
    parser.add_argument("--test-owner", default=None,
                        help="Propriétaire GitHub du repo de test (default: compte gh authentifié, sinon origin)")
    parser.add_argument("--test-repo", default="Outiiil-test",
                        help="Nom du repo secondaire pour GitHub Pages (default: Outiiil-test)")
    parser.add_argument("--test-branch", default="test",
                        help="Branche du repo secondaire pour dist/ (default: test)")
    parser.add_argument("--test-version", default=None,
                        help="Version de test manuelle (sinon, calculée depuis le SHA)")
    parser.add_argument("--verify", action="store_true",
                        help="Vérifie la cohérence sha256 du déploiement (lent)")
    parser.add_argument("--no-commit-check", action="store_true",
                        help="Désactive la vérification Git propre")
    parser.add_argument("--keep-dist", action="store_true",
                        help="Ne pas nettoyer dist/ après le test")
    args = parser.parse_args()

    print("=" * 55)
    print("  OUTIIIL - Test pré-déploiement (prod simulé)")
    print("=" * 55)

    ctx = rc.ReleaseContext()

    # 1. Vérifier que le dépôt local est propre avant d'embarquer le commit dans version.json
    if not args.no_commit_check:
        rc.verifier_git_propre(ctx)
    branche_origine = rc.get_current_branch()
    print(f"[*] Branche courante  : {branche_origine}")
    print(f"[*] Commit courant   : {rc.get_current_head()}")

    # 2. Déterminer la version de test à partir de manifest.json (sauf override CLI)
    manifest = rc.read_manifest(ctx)
    prod_version = manifest.get("version")
    if not prod_version:
        print("Erreur : Impossible de lire la version dans manifest.json", file=sys.stderr)
        sys.exit(1)

    if args.test_version:
        test_version = args.test_version
    else:
        test_version = make_test_version(prod_version)

    print(f"[*] Version prod     : {prod_version}")
    print(f"[*] Version test     : {test_version}")

    # 3. Déterminer le propriétaire du dépôt de test :
    #    --test-owner > compte authentifié via gh > propriétaire de origin.
    #    Permet aux contributeurs de garder origin sur ArpegorPSGH/Outiiil.
    remote_url = rc.get_remote_url()
    origin_owner, origin_repo = rc.get_repo_owner_repo(remote_url)
    if args.test_owner:
        owner = args.test_owner
        owner_source = "--test-owner"
    else:
        gh_user = rc.get_gh_authenticated_user()
        if gh_user:
            owner = gh_user
            owner_source = "gh CLI"
        elif origin_owner:
            owner = origin_owner
            owner_source = "origin"
        else:
            print(f"Erreur : Impossible de déterminer le propriétaire GitHub du repo de test "
                  f"(origin={remote_url}).", file=sys.stderr)
            print("Authentifiez-vous avec 'gh auth login' ou précisez '--test-owner <compte>'.",
                  file=sys.stderr)
            sys.exit(1)

    pages_owner = owner.lower()
    test_repo_name = args.test_repo
    test_remote_url = f"https://github.com/{owner}/{test_repo_name}.git"
    test_github_pages_url = f"https://{pages_owner}.github.io/{test_repo_name}/dist/"
    test_doc_url = f"https://{pages_owner}.github.io/{test_repo_name}/doc/"

    if origin_owner and origin_repo:
        print(f"[*] Remote origin   : {origin_owner}/{origin_repo}")
    print(f"[*] Repo test       : {owner}/{test_repo_name} (propriétaire via {owner_source})")
    print(f"[*] URL GitHub Pages: {test_github_pages_url}")
    print(f"[*] URL Doc test    : {test_doc_url}")
    print(f"[*] Branche dist    : {args.test_branch} (repo {test_repo_name})")

    # 4. Évaluer les conditions de release par rapport au dépôt principal Outiiil (informatif)
    cond = _report_release_conditions(prod_version, remote_url=rc.UPSTREAM_REMOTE_URL)
    socle_a_changer = cond["socle_a_changer"]
    raison_socle = cond["raison_socle"]

    zip_filename = None
    zip_dest_path = None
    release_test_url = None

    try:
        # 5. Compiler le runtime en pointant vers les URLs de test pour calculer le bon socle_hash
        print(f"\n[*] Compilation du runtime (version {test_version})...")
        rc.build_runtime(ctx, version=test_version, update_url=test_github_pages_url,
                         doc_url=test_doc_url)

        # 6. Calculer l'empreinte SHA-256 locale puis générer la documentation complète
        computed_hash = rc.compute_dist_sha256(ctx)
        rc.build_documentation(ctx, full=True, doc_url=test_doc_url)

        # 7. Générer systématiquement le zip socle local (conservé pour installation manuelle,
        #    et joint à la release GitHub de test uniquement si le socle a changé)
        print("\n[*] Génération du zip socle local (DEV_MODE=false, URL test)...")
        zip_filename = f"Outiiil-test-{test_version}.zip"
        zip_dest_path = os.path.join(ctx.base_dir, zip_filename)
        rc.generate_zip_socle(
            ctx, test_version,
            dev_mode=False,
            update_url=test_github_pages_url,
            zip_path=zip_dest_path,
            github_owner=owner,
            github_repo=test_repo_name,
            zip_prefix="Outiiil-test-",
            branch=args.test_branch,
        )
        print(f"  -> Zip socle test : {zip_dest_path}")

        # 8. Déployer dist/ et doc/ (+ .nojekyll) sur la branche cible du dépôt secondaire
        print(f"\n[*] Déploiement de dist/ et doc/ sur {args.test_branch} ({test_repo_name})...")
        try:
            commit_hash = rc.deploy_dist_to_branch(
                ctx, args.test_branch, test_remote_url,
                commit_message=f"Test deploy {test_version}",
                include_doc=True,
            )
        except SystemExit:
            print(f"[!] Erreur : Le clone du repo '{test_repo_name}' a échoué.", file=sys.stderr)
            print(f"   Créez le repo GitHub '{owner}/{test_repo_name}' et activez GitHub Pages"
                  f" sur sa branche '{args.test_branch}' avant de relancer.", file=sys.stderr)
            sys.exit(1)

        print(f"  -> dist/ et doc/ déployés sur {test_remote_url} ({args.test_branch}).")
        if commit_hash:
            print(f"  -> Commit distant : {commit_hash}")

        # 9. Vérifier la disponibilité et la cohérence SHA-256 à distance si --verify est demandé
        if args.verify:
            print(f"\n[*] Vérification de cohérence sha256 sur {test_github_pages_url}...")
            print(f"    (version={test_version}, sha256={computed_hash[:16]}...)")
            ok = rc.verify_deployment(ctx, test_github_pages_url, test_version, computed_hash)
            if not ok:
                print("[!] Incohérence détectée sur dist/ — le CDN peut ne pas avoir propagé.", file=sys.stderr)
            print(f"\n[*] Vérification de la documentation déployée sur {test_doc_url}...")
            ok_doc = rc.verify_doc_deployment(ctx, test_doc_url)
            if not ok_doc:
                print("[!] Documentation distante non vérifiée — GitHub Pages peut encore être en cours de déploiement.", file=sys.stderr)

        # 10. Créer le tag Git et publier la release GitHub sur le dépôt de test si le socle a changé
        release_test_url = None
        if socle_a_changer:
            print(f"\n[*] Release de test déclenchée ({raison_socle})...")
            rc.create_git_tag(
                test_remote_url, args.test_branch, test_version,
                commit_message=f"Test release {test_version}",
            )
            created, _ = rc.publish_github_release(
                owner, test_repo_name, test_version, zip_dest_path,
                title=f"Outiiil-test {test_version}",
                target_branch=args.test_branch,
                notes=f"Pré-déploiement Outiiil v{test_version} (référence prod {prod_version})",
                replace_existing=True,
            )
            if created:
                release_test_url = f"https://github.com/{owner}/{test_repo_name}/releases/tag/{test_version}"
        else:
            print(f"\n[*] Le socle n'a pas changé par rapport à Outiiil ({raison_socle}) : "
                  f"tag Git et release GitHub sautés sur {owner}/{test_repo_name} "
                  f"(le zip local {zip_filename} reste disponible).")
    finally:
        # 11. Nettoyer dist/ localement sauf si --keep-dist est activé
        if not args.keep_dist:
            rc.cleanup_dist(ctx)

    print("\n" + "=" * 55)
    print("  Test pré-déploiement terminé !")
    print("=" * 55)
    print(f"  - version test : {test_version}")
    print(f"  - zip socle    : {zip_filename}")
    print(f"  - URL runtime  : {test_github_pages_url}")
    print(f"  - doc en ligne : {test_doc_url}")
    print(f"  - release test : {release_test_url or '(aucune - socle inchangé par rapport à Outiiil)'}")
    print("  -> Installez le zip socle dans Chrome (mode développeur) pour tester.")
    print("  -> Vérifiez également le rendu de la doc en ligne ci-dessus.")
    print("=" * 55)


if __name__ == "__main__":
    main()
