# Outiiil - Extension pour Fourmizzz

## Outiiil ##

Outiiil est un projet destiné à ameliorer la qualité du jeu [Fourmizzz](http://fourmizzz.fr). Fourmizzz
est un jeu par navigateur dont le but est de developper sa fourmilière. Dans la lignée des jeux par navigateur 
comme Ogame, Fourmizzz s'est aproprié un monde à part et perdure depuis plusieurs années.

Le projet est né d'une volonté de proposer une solution **libre** et de proposer des outils directement sur le jeu.
De plus Outiiil a l'ambition d'être complétement **transparent** : tout les joueurs qui utilisent cette extension peuvent
lire le code et savent exactement ce que fait l'extension !

Le projet attache également une grande importance quant à l'utilisation de vos données lié au jeu. 
Outiiil fonctionne localement, il récupére des données de fàçon securisée seulement pour l'historique des joueurs et 
pour gérer un eventuel utilitaire. **Aucunes** Données personnelles n'est stockées ailleurs que chez vous !

## Documentation et instructions ##

### Documentation en ligne (dernière release) ###

La documentation complète publiée pour la dernière version stable (guides, référence API, diagrammes de classes et diagrammes de flux) est accessible sur GitHub Pages :
- **[Portail de documentation (release)](https://arpegorpsgh.github.io/Outiiil/doc/)** :
  - [Installation et mise à jour du socle](https://arpegorpsgh.github.io/Outiiil/doc/guides/installation/) *(archives du socle sur [GitHub Releases](https://github.com/ArpegorPSGH/Outiiil/releases))*
  - [Guide d'utilisation](https://arpegorpsgh.github.io/Outiiil/doc/guides/utilisation/)
  - [Fonctionnement global et architecture](https://arpegorpsgh.github.io/Outiiil/doc/guides/fonctionnement/)
  - [Développement et maintenance](https://arpegorpsgh.github.io/Outiiil/doc/guides/developpement/)

### Instructions et guides du dépôt ([`documentation/`](documentation/)) ###

Les sources à jour des guides (branche courante) sont disponibles directement dans le dépôt :
- [`documentation/installation.md`](documentation/installation.md) : compatibilité navigateurs, installation (PC, mobile, développeurs) et mise à jour du socle.
- [`documentation/utilisation.md`](documentation/utilisation.md) : présentation des outils du dock et des fonctionnalités par page.
- [`documentation/fonctionnement.md`](documentation/fonctionnement.md) : architecture socle/runtime, RPC, persistance forum, versions, droits et transactions.
- [`documentation/developpement.md`](documentation/developpement.md) : conventions de code (JSDoc, visibilité, nommage), procédures d'extension, génération locale de la doc (`python scripts/serve_doc.py` via [`scripts/serve_doc.py`](scripts/serve_doc.py) ou [`ouvrir_doc.bat`](ouvrir_doc.bat)), tests, pré-déploiement et release.

## Développement assisté par IA ##

- **[`AGENTS.md`](AGENTS.md)** est le **point d'entrée obligatoire** pour toute assistance par IA sur ce projet. Il référence le dossier [`documentation/`](documentation/), la documentation technique auto-générée (`.doc_build/src/` via [`scripts/build_docs.py`](scripts/build_docs.py)) ainsi que les règles et restrictions critiques à respecter.

## Contribuer ##

Si Outiiil est à présent sur Github c'est pour la communauté : beaucoup participe de prés et de loin à ce projet et je me devais 
de proposer une solution digne de ce nom pour faire evoluer ce projet, celui qui veut faire sa propre version parce qu'il voit les choses 
autrement ou celui qui veut vraiment participer peut desormais le faire plus facilement !

### Comment ? ###

- **Suggestions d'amélioration et signalements de bugs :** Pour proposer une amélioration ou signaler un dysfonctionnement, contribuez à une demande existante ou créez une nouvelle *issue* sur la [page des issues du projet](https://github.com/ArpegorPSGH/Outiiil/issues).
- **Contributions au code :** Le projet présente les sources en JavaScript pouvant être intégrées comme extension navigateur (WebExtension MV3 avec `userScripts`). Consultez le guide d'[installation développeur](documentation/installation.md#3-pour-les-développeurs--installation-depuis-les-sources) ainsi que les [instructions de développement](documentation/developpement.md) avant toute modification.

### Générer une release et déployer une mise à jour ###

Outiiil utilise une architecture de mise à jour dynamique (détails et vérifications préalables dans [`documentation/developpement.md`](documentation/developpement.md#54-effectuer-une-release-scriptsreleasepy)) :
1. Validez les tests en local puis en pré-déploiement (`python scripts/test_prod.py --verify` via [`scripts/test_prod.py`](scripts/test_prod.py)).
2. Incrémentez le numéro de version dans [`manifest.json`](manifest.json) si nécessaire et commitez vos modifications.
3. Exécutez `python scripts/release.py` ([`scripts/release.py`](scripts/release.py)).

Les utilisateurs recevront automatiquement la mise à jour du runtime en arrière-plan, sans aucune action requise de leur part (sauf évolution du socle).

