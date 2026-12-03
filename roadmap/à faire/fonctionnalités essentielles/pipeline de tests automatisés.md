# Pipeline de tests automatisés

## Objectifs
Mettre en place une pipeline de tests automatisés pour valider les nouvelles fonctionnalités, éviter les régressions sur l'existant et détecter les problèmes en amont du déploiement (`release.py`), tout en tenant compte de l'absence d'accès au code serveur de Fourmizzz.

## Fonctionnement Détaillé
La pipeline repose sur une séparation entre tests rapides réguliers et tests E2E complets avant release :

1. **Tests unitaires (en local, rapide)** :
   - Tester unitairement toutes les fonctions pures non exposées directement à Fourmizzz ni aux APIs du navigateur (calculs, formatage, `ObjetForum`, etc.).

2. **Tests d'analyse et d'intégration DOM (en local, rapide)** :
   - Tester les fonctions de parsing et d'intégration au DOM à partir des réponses HTML/JSON capturées lors de la dernière exécution E2E (dossier local gitignoré, ex: `tests/.live-cache/`), garantissant des données à jour sans maintenir de fixtures manuelles.

3. **Tests E2E sur le site réel et navigateurs réels** :
   - Exécuter la suite E2E sur **tous les navigateurs officiellement supportés dans la documentation** (Chrome, Firefox, Edge, Brave, etc.), **y compris sur smartphone**.
   - Tester en conditions réelles tout ce qui est lié au navigateur : chargement du socle, `userScripts`, `browserAPI`, `chrome.storage`, bridge RPC (`postMessage` ↔ `background.js`), gestion du cache.
   - Utiliser un compte de test dédié avec session persistée (`storageState` gitignoré).
   - Couvrir chaque page, boîte du dock, boîte C+ et boîte radar : navigation, clics sur les liens, soumission de formulaires, et interactions complètes avec Fourmizzz.
   - Pour les actions de mutation sensibles ou non réversibles, intercepter la requête sortante via `page.route()` pour valider son payload avant blocage ou simulation.
   - Enregistrer automatiquement les réponses reçues dans `tests/.live-cache/` pour alimenter les tests d'analyse/DOM.

4. **Validation statique & Build** :
   - Vérification syntaxique Python (`py_compile`), validation JSON (`manifest.json`, `bundle_sources.json`), linting JS (ESLint) et génération du bundle (`build_bundle.py`).

5. **Flux d'exécution selon le contexte** :
   - **Vérification immédiate post-implémentation (mode dev)** : Exécuter immédiatement les tests de vérification régulière créés ou modifiés suite à une implémentation.
   - **Vérification régulière (mode dev)** : Exécutée généralement avant un commit. Validation statique + Build dev (`build_bundle.py`) → Tests unitaires (fonctions pures) → Tests d'analyse et d'intégration DOM sur le dernier `tests/.live-cache/` capturé. Rapide, exécutable fréquemment en local.
   - **Test avant release (mode prod)** : Validation statique + Build prod / pré-déploiement (`test_prod.py` / socle prod) → Tests unitaires → Suite E2E complète sur Fourmizzz sur l'ensemble des navigateurs supportés (desktop et smartphone), mettant à jour `tests/.live-cache/` → Tests d'analyse/DOM sur le cache fraîchement capturé → Si tout passe, lancement de `scripts/release.py`.

## Plan d'Implémentation
- Initialiser `package.json` (devDependencies uniquement : Vitest, jsdom, Playwright, ESLint) et ajouter `tests/.live-cache/` et `storageState.json` au `.gitignore`.
- Configurer le niveau statique (ESLint + scripts de validation Python/JSON/build).
- Écrire les tests unitaires des classes et fonctions pures.
- Mettre en place la suite E2E Playwright (chargement de l'extension, `userScripts`, bridge RPC, scénarios d'interaction sur Fourmizzz et sauvegarde des réponses dans `.live-cache/`).
- Brancher les tests d'analyse/DOM sur `.live-cache/`.
- Conditionner le workflow de release (`scripts/release.py` / `scripts/test_prod.py`) à la réussite de la pipeline.
- Mettre à jour la documentation.

## Tests à effectuer
- Vérifier que les tests unitaires s'exécutent rapidement en local sans connexion réseau.
- Vérifier que la suite E2E charge correctement l'extension sur tous les navigateurs supportés (desktop et smartphone), valide `browserAPI`/`chrome.storage`/`userScripts`, interagit avec les pages/boîtes (dock, C+, radar) et met à jour `.live-cache/`.
- Vérifier que les tests d'analyse/DOM exploitent correctement les données capturées dans `.live-cache/`.
- Vérifier que les fichiers sensibles (`storageState.json`, `.live-cache/`) restent bien ignorés par Git.

## Avancement
