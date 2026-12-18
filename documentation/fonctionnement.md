# Fonctionnement global et spécificités

Ce document décrit l'architecture générale de l'extension, son cycle d'initialisation, son mécanisme de mise à jour, sa persistance sur le forum Fourmizzz ainsi que ses mécanismes de robustesse.

---

## 1. Architecture à deux niveaux (Bootstrapper / Runtime)

Outiiil repose sur une architecture en **deux niveaux** permettant de déployer des mises à jour de la logique applicative sans réinstallation manuelle de l'extension.

### 1.1 Le socle statique (bootstrapper)

Installé une seule fois via l'archive de release, il ne change que lors d'une release officielle :

| Fichier | Rôle |
|---|---|
| [`manifest.json`](../manifest.json) | Manifeste MV3. Déclare le point d'entrée unique [`js/bridge.js`](../js/bridge.js) et la version officielle du socle. |
| [`js/background.js`](../js/background.js) | Service worker (MV3). Contient la bascule `DEV_MODE`, le `SOCLE_HASH` (patché au build), le dispatcher RPC générique et le coordinateur de mise à jour. |
| [`js/bridge.js`](../js/bridge.js) | Content script (monde isolé). Relaie les appels RPC entre le monde `MAIN` et le background, et gère l'affichage des toasts de mise à jour. |
| [`images/`](../images/) | Icônes statiques de l'extension. |

Le **`SOCLE_HASH`** est calculé au build ([`scripts/lib/build_bundle.py`](../scripts/lib/build_bundle.py)) à partir de [`manifest.json`](../manifest.json), [`js/background.js`](../js/background.js) et [`js/bridge.js`](../js/bridge.js) (après normalisation des versions, URLs, commentaires et espaces). Il permet de détecter une incompatibilité entre le socle installé chez l'utilisateur et un runtime distant.

### 1.2 Le runtime dynamique

Généré par [`scripts/lib/build_bundle.py`](../scripts/lib/build_bundle.py) et déployé sur la branche `release` ([GitHub Pages](https://arpegorpsgh.github.io/Outiiil/dist/)) :

| Fichier | Rôle |
|---|---|
| `dist/runtime.js` | Bundle JS ([`js/browserAPI.js`](../js/browserAPI.js), [`js/runtime_init.js`](../js/runtime_init.js), bibliothèques tierces et classes du jeu listées dans [`bundle_sources.json`](../bundle_sources.json)). Expose `window.__OUTIIIL_RUNTIME_VERSION` et la table de mapping `window.__OUTIIIL_SOURCES` pour le [`Logger`](../js/class/framework/Logger.js). |
| `dist/runtime.css` | Feuilles de style concaténées (injectées via une balise `<style>`, `userScripts.register` ne supportant pas le CSS nativement). |
| `dist/version.json` | Métadonnées : `version`, `sha256`, `socle_hash`, `runtime`, `css`, `images`, `docs`, `timestamp`. |
| `dist/images/` | Images et icônes servies dynamiquement. |

Le runtime est injecté dans les pages Fourmizzz via `chrome.userScripts.register()` avec `world: "MAIN"` et `runAt: "document_start"`. Il partage donc le contexte JavaScript de la page hôte.

### 1.3 Communication inter-mondes (RPC)

Le runtime s'exécutant dans le monde `MAIN`, il n'a pas accès directement aux APIs `chrome.*` :

```text
Monde MAIN (runtime.js)        Monde Isolé (bridge.js)         Service Worker (background.js)
postMessage(OUTIIIL_RPC_REQUEST) → chrome.runtime.sendMessage() → dispatchChromeApiCall()
```

- [`js/browserAPI.js`](../js/browserAPI.js) expose un proxy générique qui transforme tout appel `chrome.*` en requête RPC via `window.postMessage` (y compris les écouteurs d'événements `*.on*` corrélés par `cbId`, avec filtrage de sécurité côté background).
- [`js/bridge.js`](../js/bridge.js) relaie ces requêtes vers [`js/background.js`](../js/background.js) et renvoie les réponses et événements au monde `MAIN`.

### 1.4 Modes de fonctionnement et mise à jour

- **Mode Développement (`DEV_MODE = true` dans [`js/background.js`](../js/background.js)) :**
  - [`js/background.js`](../js/background.js) lit [`bundle_sources.json`](../bundle_sources.json) et enregistre chaque fichier source individuellement via `chrome.userScripts.register()`, et se ré-enregistre à chaque navigation vers `fourmizzz.fr` (`tabs.onUpdated`).
  - Le CSS est concaténé à la volée depuis les fichiers locaux ([`css/`](../css/)).
  - Aucun cache réseau : un simple rechargement (F5) recharge les sources locales.

- **Mode Production (`DEV_MODE = false`) :**
  - Stratégie *Stale-While-Revalidate* : le runtime déjà en cache (`chrome.storage.local`) est enregistré immédiatement au démarrage sans attendre le réseau.
  - En tâche de fond (au démarrage, à l'installation et toutes les 60 secondes), [`js/background.js`](../js/background.js) exécute le flux suivant :
    1. **Récupération de `version.json`** (avec cache-busting `?_t=...`). En cas d'échec réseau, le runtime en cache est conservé.
    2. **Vérification préalable de compatibilité (`socle_hash`) :** Si `remoteInfo.socle_hash` diffère du `SOCLE_HASH` local, [`js/background.js`](../js/background.js) recherche d'abord le dernier commit compatible dans l'historique de la branche `release` (`findCompatibleCommit()`).
       - Si un commit compatible existe, la cible de téléchargement est basculée vers ce commit (`raw.githubusercontent.com/...`) et `socleOutdated` est activé.
       - Si aucun commit compatible n'est trouvé, le user script est désenregistré, les onglets reçoivent une notification `blocked` et **aucun téléchargement n'est effectué**.
    3. **Comparaison de version et SHA-256 :** Si la version et le `sha256` distants correspondent déjà au cache local, aucun téléchargement n'a lieu (si `socleOutdated` est vrai, un toast `blocked` invite toutefois à mettre à jour le socle).
    4. **Téléchargement et vérification d'intégrité :** Dans le cas contraire (mise à jour ou rollback serveur), `runtime.js`, `runtime.css` et les images sont téléchargés en parallèle, puis le hash **SHA-256** combiné est vérifié avant mise en cache dans `chrome.storage.local` et mise à jour du user script (`chrome.userScripts.update()`). En cas d'échec de vérification SHA-256, un fallback sur le runtime déjà en cache est tenté.
    5. **Rechargement sûr (`Transaction-safe reload`) :** [`js/runtime_init.js`](../js/runtime_init.js) surveille l'état des transactions ([`js/class/framework/Transaction.js`](../js/class/framework/Transaction.js), `window.__outiiilTransactionActive` / événement `outiiil:transaction:end`) et ne déclenche `location.reload()` via [`js/bridge.js`](../js/bridge.js) qu'une fois toutes les transactions terminées.

---

## 2. Initialisation, routage et modèle page

### 2.1 Démarrage ([`js/main.js`](../js/main.js))

Au chargement d'une page Fourmizzz, [`js/main.js`](../js/main.js) attend la disponibilité du DOM et du runtime, vérifie que le joueur est connecté, initialise le framework global (`registreClasses`, `sectionsRequises`, caches) ainsi que les gestionnaires ([`Logger`](../js/class/framework/Logger.js), [`GestionnaireSections`](../js/class/framework/GestionnaireSections.js), [`GestionnaireVersions`](../js/class/framework/GestionnaireVersions.js), [`GestionnaireDroits`](../js/class/framework/GestionnaireDroits.js)), charge le profil utilisateur et les données du joueur courant, affiche les outils globaux ([`Dock`](../js/class/framework/Dock.js), [`BoiteComptePlus`](../js/class/autre/ComptePlus.js), [`BoiteRadar`](../js/class/autre/Radar.js), traceurs), puis lance le routage vers la page active via `new Page()` et `await page.init()`.

### 2.2 Routage polymorphe et exécution des fonctionnalités ([`Page`](../js/class/framework/Page.js))

La classe [`Page`](../js/class/framework/Page.js) agit comme une **fabrique polymorphe** :
- Chaque sous-classe de [`Page`](../js/class/framework/Page.js) (dans [`js/class/page/`](../js/class/page/)) déclare ses critères d'URL dans `static URIs` (chaîne contenue dans `href`, objet `{ href, search }`, ou tableau de critères).
- L'appel à `new Page()` invoque `Page.detecterClassePage()`, qui parcourt `registreClasses.Page` et teste `Classe.estSurPage()` pour retourner directement une instance de la sous-classe correspondant à l'URL active.
- Chaque [`Page`](../js/class/framework/Page.js) déclare une liste unifiée `static FONCTIONNALITES = [...]` contenant, dans l'ordre d'exécution souhaité :
  - des références de méthodes locales (fonctionnalités ne persistant pas de données sur le forum) ;
  - des classes héritant de [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js) (fonctionnalités utilisant des données du forum).
- `page.init()` exécute séquentiellement chaque élément de `FONCTIONNALITES` (instanciation + `init()` pour les [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js), appel direct pour les méthodes locales).

---

## 3. Persistance sur le forum Fourmizzz

L'extension utilise le forum interne de l'alliance sur [Fourmizzz](https://www.fourmizzz.fr/) comme système de stockage partagé entre membres.

### 3.1 [`ObjetForum`](../js/class/framework/ObjetForum.js)

Un [`ObjetForum`](../js/class/framework/ObjetForum.js) (dans [`js/class/objet/`](../js/class/objet/)) représente une entité persistée sous forme de sujet ou de message sur le forum :
- `VERSION_LOGIQUE` : Version de la logique métier de l'objet.
- `LOCATION_HISTORY` : Historique des sections du forum et emplacements (`'titre'` ou `'message'`) où l'objet est stocké (le premier élément sert d'ancre unique).
- `PARAMETRES_OBJET` : Liste des jeux de classes [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js) par version (le premier set sert d'ancre unique).
- `ATTRIBUTS_OBJET` : Liste des classes d'[`AttributObjet`](../js/class/framework/AttributObjet.js) associées.
- `classeObjetsForumContenus` : Classe des sous-objets contenus, chargés paresseusement via `objetsForumContenus` uniquement lorsque nécessaire.
- `SEPARATEUR_PARAMETRES` : Chaîne séparant les paramètres lors de la sérialisation (`' '` par défaut).
- **Priorité des `donneesInitiales` :** Les valeurs de paramètres et d'attributs passées à la création de l'instance via `options.donneesInitiales` sont mémorisées par [`ObjetForum`](../js/class/framework/ObjetForum.js) et ne sont pas écrasées par les chargements automatiques (`chargerDepuisString()`, `rafraichir()`, `completerRafraichissement()`).

### 3.2 [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js) et [`AttributObjet`](../js/class/framework/AttributObjet.js)

- **[`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js) :** Donnée persistée sur le forum (`VERSION_LOGIQUE`, `FORMAT_HISTORY`, `STRING_RESTRICTION`, `FORMAT_AFFICHAGE`). Les lectures/écritures passent par [`ObjetForum`](../js/class/framework/ObjetForum.js)`.lire()` et `.ecrire()` qui assurent le verrouillage et la validation de type. Si la valeur est un tableau, [`ObjetForum`](../js/class/framework/ObjetForum.js)`.afficher()` génère automatiquement un affichage multi-colonnes (`colspan` + une `<td>` par élément).
- **[`AttributObjet`](../js/class/framework/AttributObjet.js) :** Donnée non persistée directement sur le forum (statique temporaire ou calculée via `calculerValeur(peutVoirDonneesRestreintes)`). Le framework intercepte les [`ErreurRestriction`](../js/class/framework/ErreurRestriction.js) (retourne `'Restreint'`) et les résultats invalides (`NaN`, `null`, `undefined` → `'<i>Incalculable</i>'`).

### 3.3 Récupération des données [`Joueur`](../js/class/objet/Joueur.js) (Exports publics vs Page)

- **Mode par défaut (`utiliserExport = true`) :** Pour les joueurs autres que le joueur courant, [`Joueur`](../js/class/objet/Joueur.js)`.chargerDonneesMembre()` interroge l'API des exports publics Fourmizzz (`/api/exports/players/`, en respectant le protocole HTTPS du serveur). L'export est mis en cache en mémoire pendant 1 heure (avec vérification de version via `/api/exports/` au-delà et déduplication des requêtes concurrentes).
- **Mode requête page (`utiliserExport = false`) :** Utilisé systématiquement pour le joueur courant, ainsi que lorsque `{ utiliserExport: false }` est passé à la création. Les données sont récupérées par scraping de la page du joueur cible.

---

## 4. Gestion des versions et rétro-compatibilité ([`GestionnaireVersions`](../js/class/framework/GestionnaireVersions.js))

Pour permettre à des membres d'alliance utilisant différentes versions de l'extension de coexister sans corrompre les données du forum, [`GestionnaireVersions`](../js/class/framework/GestionnaireVersions.js) maintient un registre centralisé dans la section cachée `"Versions Outiiil"` :

- Chaque [`ObjetForum`](../js/class/framework/ObjetForum.js) (`objet: <NomClasse>`) et chaque [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js) (`parametre: <NomClasse>`) y possède un sujet contenant sa `VERSION_LOGIQUE` et ses historiques (`PARAMETRES_OBJET` / `FORMAT_HISTORY`, `LOCATION_HISTORY`).
- L'identification entre le code local et le sujet forum se fait via une **ancre immuable** (`FORMAT_HISTORY[0]` pour un paramètre ; `LOCATION_HISTORY[0]` et `PARAMETRES_OBJET[0]` pour un objet).
- Lors de `verifierCompatibiliteObjetForum()` / `verifierCompatibiliteParametre()`, quatre scénarios sont gérés :
  1. **Nouvel objet/paramètre :** Le sujet de version est créé automatiquement sur le forum.
  2. **Concordance parfaite :** L'exécution continue normalement (pour `ObjetForumDroits`, l'historique des paramètres est reconstruit dynamiquement depuis les IDs du forum).
  3. **Forum obsolète (extension plus récente) :** Le sujet de version sur le forum est mis à jour avec les nouveaux schémas locaux.
  4. **Extension obsolète (forum plus récent) :** L'exécution est bloquée et un toast avertit l'utilisateur qu'une mise à jour (F5) est requise.

**Migration des données anciennes :** Lors du chargement d'anciens sujets/messages, `_migrerValeur(valeurChargee)` (sur [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js)) convertit les anciens formats de valeurs, et `completerChargementPourVersionsAnterieures()` (sur [`ObjetForum`](../js/class/framework/ObjetForum.js)) migre les données d'une version d'objet à la suivante via `determinerVersionChargee()` (voir [`documentation/developpement.md`](developpement.md#21-modification-dun-format-de-données)).

---

## 5. Gestion des droits et des sections

### 5.1 Droits Outiiil et permissions Fourmizzz ([`GestionnaireDroits`](../js/class/framework/GestionnaireDroits.js))

- Les permissions Fourmizzz du joueur courant sont extraites dans l'attribut `Droits Fourmizzz` ([`js/class/attribut/joueur/DroitsFourmizzz.js`](../js/class/attribut/joueur/DroitsFourmizzz.js)) de [`Joueur`](../js/class/objet/Joueur.js) (8 clés standard, ex: `"Administrer l'alliance"`, `"Administrer le forum"`, `"Voir les forums cachés"`).
- Chaque [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js) déclare `ABREVIATIONS_HISTORY` (pour l'identifier de façon unique), `NIVEAU_DROIT_OUTIIIL_REQUIS` (ex: `'R'`) et `NIVEAU_DROIT_FOURMIZZZ_REQUIS`. `verifierDroits()` valide que l'utilisateur possède au moins l'un des deux.
- **Métaprogrammation :** Au démarrage, [`GestionnaireDroits`](../js/class/framework/GestionnaireDroits.js) parcourt `registreClasses.FonctionnaliteAlliance` et génère dynamiquement les classes `ParametreDroit_<Nom>` et `ObjetForumDroits` afin de gérer les droits de toutes les fonctionnalités sans configuration manuelle.

### 5.2 Synchronisation des IDs de section ([`GestionnaireSections`](../js/class/framework/GestionnaireSections.js))

Pour que tous les membres (même sans droits d'administration) connaissent les IDs des sections :
1. [`GestionnaireSections`](../js/class/framework/GestionnaireSections.js) collecte les sections depuis `window.sectionsRequises` (avec leur visibilité théorique : `'caché'`, `'restreint'`, `'visible'`).
2. Sur la page Forum, les IDs visibles dans le DOM sont extraits. Une section absente alors que le joueur possède les droits requis est marquée `'inexistant'`. Pour les administrateurs (`'Administrer le forum'`), la visibilité réelle sur Fourmizzz est vérifiée et corrigée si nécessaire.
3. `synchroniser()` confronte l'état local à un index JSON stocké dans la section `"Sections Outiiil"` : elle met à jour l'index si un ID local diffère, nettoie les sections `'inexistant'`, et distribue les IDs connus aux joueurs n'ayant pas accès à certaines sections.

---

## 6. Robustesse, concurrence et transactions

### 6.1 Verrous asynchrones

- **Verrous globaux de gestionnaires :** [`GestionnaireVersions`](../js/class/framework/GestionnaireVersions.js), [`GestionnaireSections`](../js/class/framework/GestionnaireSections.js) et [`Logger`](../js/class/framework/Logger.js) utilisent chacun un verrou asynchrone (`#acquireLock` / `#releaseLock`) sérialisant les opérations critiques sur leurs sections/sujets respectifs.
- **Verrous par [`ObjetForum`](../js/class/framework/ObjetForum.js) :** Chaque instance dispose d'un verrou lecture/écriture (`#acquireReadLock` / `#acquireWriteLock`) permettant les lectures parallèles tout en rendant les écritures exclusives et prioritaires (`#writerWaiting`) lors des opérations de chargement, rafraîchissement, enregistrement, transfert ou suppression.
- **Verrous par [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js) :** Gèrent la concurrence fine : lectures parallèles entre elles, chargements parallèles entre eux mais exclusifs face aux lectures/écritures, et écritures exclusives prioritaires dans la file d'attente pour éviter la famine (*starvation*).

### 6.2 Transactions globales, collisions et rollback ([`js/class/framework/Transaction.js`](../js/class/framework/Transaction.js))

[`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js)`.executerTransaction(callback)` exécute les écritures forum dans une transaction globale (`window.transaction`) :
- **Protection pendant l'exécution :** Incrémente `Transaction.#nbEnCours` (publiant `window.__outiiilTransactionActive = true` pour différer tout rechargement de mise à jour) et bloque les clics de navigation, soumissions de formulaires et fermetures/rechargements d'onglet (`beforeunload`).
- **Enregistrement des opérations :** Les [`ObjetForum`](../js/class/framework/ObjetForum.js) enregistrent leurs `creations`, `modifications` (avec `stringInitial`), `transferts` (avec `idSectionSource`) et `suppressions`.
- **Détection post-transaction des collisions (`verifierEtatForum()`) :**
  1. Si la transaction contient des créations, modifications ou transferts actifs, le framework attend `TRANSACTION_COLLISION_WAIT_MS` puis ré-interroge le forum pour chaque objet actif (hors objets supprimés ou dont le parent a été supprimé).
  2. Deux tests unitaires sont exécutés selon le type d'opération : **`valeur`** (la chaîne sérialisée sur le forum correspond-elle toujours à celle écrite ?) et **`section`** (le sujet est-il toujours dans `objet.idSection` ?).
  3. **Filtrage sélectif en cas d'échec unitaire :** Si un test `'valeur'` échoue, l'objet est retiré de `creations` et `modifications` ; si un test `'section'` échoue, il est retiré de `creations` et `transferts`. Ainsi, un rollback ultérieur ne risque jamais d'écraser une modification concurrente légitime effectuée par un autre joueur.
  4. **Résolution selon le bilan global :**
     - **`OK`** (100 % de réussite) : la transaction est validée.
     - **`COLLISION_TOTAL`** (0 % de réussite) : toutes les opérations ont déjà été altérées/supprimées par un tiers. Aucun rollback n'est exécuté ; un toast d'erreur s'affiche et la page recharge après 5 secondes (après envoi des logs).
     - **`COLLISION_INCOHERENT`** (réussite partielle) : l'état du forum est incohérent. `annuler()` est exécuté uniquement sur les opérations restantes non-collisionnées (recréation des suppressions en ordre inverse, annulation des transferts, restauration de `stringInitial` sur les modifications, suppression des créations en ordre inverse), suivi de `executerActionsApresAnnuler()` (ex. annulation en jeu des convois créés durant la transaction), puis rechargement après 5 secondes.
- **En cas d'exception durant `callback()` :** `annuler()` et `executerActionsApresAnnuler()` sont déclenchés immédiatement, suivis d'un toast d'erreur et d'un rechargement après 3 secondes.

### 6.3 Sécurisation des actions ([`$.fn.onActionSecurisee`](../js/class/framework/ActionSecurisee.js))

Pour les déclencheurs d'actions modifiant le forum, [`js/class/framework/ActionSecurisee.js`](../js/class/framework/ActionSecurisee.js) fournit le plugin `onActionSecurisee(evenement, fonctionnalite, callback)` :
1. Intercepte l'événement et identifie automatiquement les [`ObjetForum`](../js/class/framework/ObjetForum.js) utilisés par la fonctionnalité via une analyse AST (`acorn`) des appels à `chargerObjetsForum`.
2. Force le rafraîchissement des conditions initiales (`verifierConditionsInitiales(true)`).
3. Compare l'empreinte des objets en cache avec une version fraîchement rechargée depuis le forum.
4. En cas de divergence (données périmées, droits révoqués, version obsolète), annule l'action et recharge la page ; sinon, exécute le callback à l'intérieur d'une transaction.

---

## 7. Outils transverses : journalisation, traceurs et documentation

- **Journalisation ([`js/class/framework/Logger.js`](../js/class/framework/Logger.js)) :** Enregistre et publie les journaux d'exécution sur le forum en cas d'erreur ou de signalement de bug (avec sérialisation incrémentale par références et suivi des promesses). En production, utilise `window.__OUTIIIL_SOURCES` pour remapper les stack traces du bundle `runtime.js` vers les fichiers source d'origine.
- **Traceurs ([`js/class/autre/TraceurJoueur.js`](../js/class/autre/TraceurJoueur.js), [`js/class/autre/TraceurAlliance.js`](../js/class/autre/TraceurAlliance.js)) :** S'exécutent en tâche de fond selon les paramètres de [`ProfilUtilisateur`](../js/class/autre/ProfilUtilisateur.js) pour relever périodiquement l'évolution des joueurs et alliances.
- **Documentation dynamique ([`js/class/boite/Documentation.js`](../js/class/boite/Documentation.js)) :** Contourne les restrictions CSP/CORS du monde `MAIN` en s'appuyant sur l'attribut `data-outiiil-dev-mode` pour charger la documentation Markdown depuis `window.OUTIIIL_DOC_MANIFEST` / `window.OUTIIIL_DOC_TEXTS` (embarqués dans `runtime.js` en production) ou via RPC vers [`js/background.js`](../js/background.js) (`GET_DOC_LIST` / `GET_DOC` via `chrome.runtime.getURL()`) en développement. Les liens des guides sont réécrits : lien vers un autre guide du bundle → changement d'onglet dans la boîte ; page de la doc technique auto-générée (API reflétant la structure des dossiers du code, ex. `api/parametre/commande/DateApres.md`, ou `api/globales/<fichier>/`) → nouvel onglet (serveur local [`serve_doc.py`](../scripts/serve_doc.py) en mode dev, GitHub Pages en production) ; tout autre fichier/dossier → fichier correspondant sur la branche `dev` de GitHub. Toute ouverture d'onglet est précédée d'une **sonde générique de joignabilité** (`CHECK_URL` via le background : `fetch` HEAD `no-cors` avec timeout) afin de ne pas ouvrir un onglet si l'hôte ne répond pas (ex. serveur doc local arrêté).
