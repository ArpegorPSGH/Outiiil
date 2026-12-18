# AGENTS.md

Point d'entrée obligatoire pour toute assistance par IA sur ce dépôt.

## 1. Documentation et instructions (lecture et application obligatoires)

Avant d'analyser, planifier ou modifier le projet, vous **DEVEZ** consulter la documentation concernée ci-dessous, en appliquer **strictement** les règles et conventions, et la maintenir à jour lors de chaque évolution.

### Dossier [`documentation/`](documentation/)
- **[`documentation/developpement.md`](documentation/developpement.md)** *(obligatoire pour toute modification)* : conventions (JSDoc, commentaires, visibilité, nommage), procédures d'extension, robustesse, tests, build, pré-déploiement et release.
- **[`documentation/fonctionnement.md`](documentation/fonctionnement.md)** : architecture globale, initialisation, persistance forum, versions/droits/sections et transactions.
- **[`documentation/installation.md`](documentation/installation.md)** : compatibilité navigateurs, installation et mise à jour du socle.
- **[`documentation/utilisation.md`](documentation/utilisation.md)** : fonctionnalités visibles côté utilisateur.

### Documentation technique auto-générée (API et diagrammes)
- **Locale (`.doc_build/src/`)** : `index.md`, `api/` (classes et globales), `diagrammes/classes/` et `diagrammes/flux/` (chargements de pages et interactions). Si absente ou périmée, exécutez `python scripts/build_docs.py` ([`scripts/build_docs.py`](scripts/build_docs.py)) avant consultation.
- **En ligne (dernière release)** : [https://arpegorpsgh.github.io/Outiiil/doc/](https://arpegorpsgh.github.io/Outiiil/doc/) *(reflète `release`, pas l'état local de `dev`)*.

## 2. Restrictions critiques

- **Aucune release sans autorisation expresse :** Sauf demande ou autorisation **expresse et explicite** de l'utilisateur, vous **NE DEVEZ PAS** lancer de release (`python scripts/release.py` via [`scripts/release.py`](scripts/release.py)), ni exécuter de rollback (`python scripts/rollback.py` via [`scripts/rollback.py`](scripts/rollback.py)), ni pousser vers la branche `release` ou publier une release GitHub.
- **Aucun commit ni push sur `dev` sans autorisation expresse :** Sauf demande ou autorisation **expresse et explicite** de l'utilisateur, vous **NE DEVEZ PAS** effectuer de commit ni de push sur la branche `dev`.
