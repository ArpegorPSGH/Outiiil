# Développement et maintenance

Ce document fournit les instructions et bonnes pratiques pour étendre et maintenir l'extension (ajout de pages, fonctionnalités, objets, paramètres, attributs, boîtes, gestionnaires et sections, modification de formats, gestion des versions logiques, listes de paramètres, vérifications de robustesse et conventions techniques).

L'extension est destinée à être déployée et testée sur les plateformes suivantes : Windows, macOS, Linux, Android et iPhone.

Pour comprendre l'architecture interne, référez-vous à [`documentation/fonctionnement.md`](fonctionnement.md).

---

## 0. Règle impérative : maintien de la documentation

Toute évolution du code ou de l'adresse des fichiers doit s'accompagner du maintien à jour de **l'ensemble des fichiers du dossier [`documentation/`](../documentation/)**, de [`AGENTS.md`](../AGENTS.md), de [`README.md`](../README.md) ainsi que des **commentaires JSDoc dans les sources [`js/`](../js/)** :
- **[`documentation/developpement.md`](developpement.md)** : Mettre à jour dès qu'une API du framework, une convention, une procédure d'ajout, un script de build/release ou une bonne pratique évolue.
- **[`documentation/fonctionnement.md`](fonctionnement.md)** : Mettre à jour si l'architecture interne, les mécanismes de stockage/synchronisation ou les workflows techniques changent.
- **[`documentation/utilisation.md`](utilisation.md)** : Mettre à jour dès qu'une fonctionnalité visible par l'utilisateur est ajoutée, modifiée ou supprimée.
- **[`documentation/installation.md`](installation.md)** : Mettre à jour si la procédure d'installation/mise à jour, les permissions ou la compatibilité navigateur changent.
- **[`AGENTS.md`](../AGENTS.md)** : Mettre à jour si la structure ou le contenu de [`documentation/`](../documentation/), les points d'entrée de la documentation technique auto-générée ou les restrictions critiques pour l'IA évoluent (sans y dupliquer le contenu déjà détaillé dans [`documentation/`](../documentation/)).
- **[`README.md`](../README.md)** : Mettre à jour si la présentation générale du projet, les liens vers la documentation/les instructions/le point d'entrée IA, les modalités de contribution ou les informations d'accès public changent.
- **Liens cliquables d'accès direct :** Toutes les références dans [`documentation/`](../documentation/) (autres guides du dossier, sections internes, fichiers ou dossiers du dépôt, scripts, classes documentées, URLs) doivent être rédigées sous forme de **liens Markdown cliquables d'accès direct** :
  - guide frère : `[nom](fonctionnement.md)` ou `[nom](installation.md#ancre)` ;
  - section interne : `[section 4.3](#43-conventions-jsdoc-et-tags-pour-la-documentation-automatique)` ;
  - fichier ou dossier du dépôt : `[chemin/fichier](../chemin/fichier)` ou `[chemin/dossier/](../chemin/dossier/)` ;
  - ressource externe : URL explicite `[libellé](https://...)`.
- **Commentaires JSDoc des sources ([`js/`](../js/)) :** Créer et maintenir à jour la description et la signature JSDoc de **toutes** les classes, méthodes, fonctions (paramètres d'entrée inclus), propriétés (statiques et d'instance), ainsi que des variables et constantes globales ou de niveau module (voir [section 4.3](#43-conventions-jsdoc-et-tags-pour-la-documentation-automatique)). Le code doit par ailleurs être **extensivement commenté** (commentaires inline expliquant le *quoi* à haut niveau de chaque bloc et le *pourquoi* des logiques non triviales ; voir [section 4.4](#44-conventions-de-visibilité-de-nommage-et-de-commentaire)).

> **Rappel [`bundle_sources.json`](../bundle_sources.json) :** Les guides manuels de [`documentation/`](../documentation/) ci-dessus sont listés dans la clé `"docs"` de [`bundle_sources.json`](../bundle_sources.json). Tout ajout ou renommage de ceux-ci doit y être reporté pour qu'il soit intégré au bundle et visible dans [`BoiteDocumentation`](../js/class/boite/Documentation.js). La documentation technique auto-générée (référence API, diagrammes de classes et diagrammes de flux) n'est **pas** embarquée dans `dist/runtime.js` ni dans [`BoiteDocumentation`](../js/class/boite/Documentation.js).

### Documentation technique auto-générée (API et diagrammes)

- **Version en ligne (dernière release) :** [__DOC_BASE_URL__](__DOC_BASE_URL__)
  > **Attention (décalage de version) :** La documentation en ligne correspond à la dernière release publiée sur la branche `release`. Elle peut donc présenter un décalage par rapport à la branche `dev` ou si votre copie locale n'est pas à jour.
- **Consultation et build en local (`dev`) :**
  1. Installez et vérifiez les dépendances du projet une seule fois : `python scripts/install_deps.py` ([`scripts/install_deps.py`](../scripts/install_deps.py)) installe [`requirements-doc.txt`](../requirements-doc.txt) (`mkdocs`, `mkdocs-material`) et vérifie/installe automatiquement `node`, `git` et `gh` si absents (utilisez `--check` pour vérifier sans installer, `--upgrade` pour mettre à jour ou `--no-gh` pour ignorer `gh`).
  2. Double-cliquez sur [`ouvrir_doc.bat`](../ouvrir_doc.bat) à la racine du dépôt (ou exécutez `python scripts/serve_doc.py` via [`scripts/serve_doc.py`](../scripts/serve_doc.py)) pour générer la documentation de façon incrémentale puis l'ouvrir automatiquement dans votre navigateur.
  3. Pour générer uniquement le site sans serveur : `python scripts/build_docs.py` ([`scripts/build_docs.py`](../scripts/build_docs.py) — options : `--full` pour forcer un rebuild complet, `--max-depth N` pour ajuster la profondeur des diagrammes de flux, `--clean` pour purger le cache, `--output DIR` pour choisir le dossier cible).
- **Pré-déploiement ([`scripts/test_prod.py`](../scripts/test_prod.py)) :** `python scripts/test_prod.py [--verify]` compile également la documentation complète ([`scripts/build_docs.py`](../scripts/build_docs.py) `--full`) et la déploie dans `doc/` (avec `.nojekyll`) à côté de `dist/` sur le dépôt de test (ex. `https://<owner>.github.io/Outiiil-test/doc/`) — tout en créant au besoin le tag et la release GitHub sur ce dépôt de test — afin de valider le déploiement et la documentation en conditions réelles avant toute release (voir [section 5.3](#53-tests-de-pré-déploiement-simulation-production-dev_mode--false)).
- **Déploiement en release :** `python scripts/release.py` ([`scripts/release.py`](../scripts/release.py)) lance automatiquement un build complet ([`scripts/build_docs.py`](../scripts/build_docs.py) `--full`) et déploie le site généré dans `doc/` (avec `.nojekyll`) à côté de `dist/` sur la branche `release` (voir [section 5.4](#54-effectuer-une-release-scriptsreleasepy)). Aucun artefact généré (`.doc_cache/`, `.doc_build/`, `doc/`) n'est suivi dans Git sur `dev`.

---

## 1. Ajout de nouveaux éléments

> **Prérequis commun :** Tout nouveau fichier `.js` ou `.css` créé doit être ajouté à la liste correspondante (`"js"` ou `"css"`) dans [`bundle_sources.json`](../bundle_sources.json) (dans le bon ordre de chargement), sans quoi il ne sera ni chargé en mode dev ni inclus dans `dist/runtime.js` / `dist/runtime.css`.
>
> **Règle générale sur les propriétés statiques :** De manière générale, toute propriété statique dont la valeur par défaut dans la classe mère (ou une classe ascendante) est non `null` n'est pas obligatoire dans la classe fille ; ne la surchargez que si vous souhaitez en modifier le comportement.

### 1.1 Ajouter une page ([`Page`](../js/class/framework/Page.js))

1. Créez une classe dans [`js/class/page/`](../js/class/page/) héritant directement de [`Page`](../js/class/framework/Page.js).
2. Déclarez la propriété statique `URIs` (chaîne, objet `{ href, search }`, ou tableau de critères) pour identifier les URL Fourmizzz ciblées.
3. Déclarez la liste statique unifiée `static FONCTIONNALITES = [...]` contenant, dans l'ordre souhaité d'exécution :
   - les classes héritant de [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js) ;
   - les références aux méthodes de fonctionnalités locales de la page (`this.maMethodeLocale` ou `MaPage.prototype.maMethodeLocale`).
4. Enregistrez la classe dans l'objet global via `Utils.register(class MaPage extends Page { ... });` ([`Utils`](../js/class/framework/Utils.js)).
5. Ajoutez le fichier dans [`bundle_sources.json`](../bundle_sources.json).

### 1.2 Ajouter une fonctionnalité locale (sans données forum)

1. Implémentez la logique dans une méthode de la classe [`Page`](../js/class/framework/Page.js) concernée.
2. Ajoutez cette méthode à la liste statique `FONCTIONNALITES` de cette classe [`Page`](../js/class/framework/Page.js).

### 1.3 Ajouter une fonctionnalité d'alliance ([`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js))

1. Créez une classe dans [`js/class/fonctionnalite/`](../js/class/fonctionnalite/)`<nom_page>/` héritant directement de [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js).
2. Enregistrez-la avec [`Utils`](../js/class/framework/Utils.js)`.register(...)`.
3. Configurez les propriétés statiques :
   - `static ABREVIATIONS_HISTORY = ['...'];` *(obligatoire)* : historique des abréviations de la fonctionnalité (utilisé par [`GestionnaireDroits`](../js/class/framework/GestionnaireDroits.js)).
   - `static NIVEAU_DROIT_OUTIIIL_REQUIS = 'R';` *(optionnel)* : niveau de droit Outiiil requis (ex. `'R'`, `'A'`, etc.).
   - `static NIVEAU_DROIT_FOURMIZZZ_REQUIS = "Administrer l'alliance";` *(optionnel)* : clé de permission Fourmizzz requise (ex. `"Administrer l'alliance"`, `'Administrer le forum'`, `'Voir les forums cachés'`, etc.). `verifierDroits()` vérifie si l'utilisateur possède l'un ou l'autre de ces droits.
   - `static VERIFICATION_MEMBRE_REQUIS = true;` *(optionnel)* : impose la vérification d'appartenance à l'alliance.
4. Implémentez le point d'entrée de la fonctionnalité (le `run` ne doit contenir que les opérations séquentielles au chargement de la page ; le reste doit être lancé dans des fonctions `async` non `await`-ées).
5. Ajoutez la classe à la liste statique `FONCTIONNALITES` de la classe [`Page`](../js/class/framework/Page.js) correspondante.
6. Ajoutez le fichier dans [`bundle_sources.json`](../bundle_sources.json).

### 1.4 Ajouter un objet ([`ObjetForum`](../js/class/framework/ObjetForum.js))

1. Créez une classe dans [`js/class/objet/`](../js/class/objet/) héritant directement de [`ObjetForum`](../js/class/framework/ObjetForum.js), enregistrée via [`Utils`](../js/class/framework/Utils.js)`.register(...)`.
2. Définissez ses propriétés statiques :
   - `static VERSION_LOGIQUE = '1.0';` *(obligatoire)* : version de la logique métier de l'objet.
   - `static LOCATION_HISTORY = [{ section: '...', visibilite: 'restreint', lieu: 'titre' }];` *(obligatoire)* : historique des lieux de stockage (`visibilite` : `'caché'`, `'restreint'` ou `'visible'` ; `lieu` : `'titre'` ou `'message'`).
   - `static PARAMETRES_OBJET = [[Param1, Param2, ...]];` *(obligatoire)* : liste des listes de classes de paramètres par version de l'objet (voir [section 2.3](#23-liste-des-paramètres-parametres_objet-et-accès)).
   - `static ATTRIBUTS_OBJET = [Attr1, ...];` *(optionnel, défaut `[]`)* : liste des classes d'attributs utilisées par l'objet.
   - `static classeObjetsForumContenus = SousObjet;` *(si applicable)* : classe des sous-objets [`ObjetForum`](../js/class/framework/ObjetForum.js) contenus (stockés en messages dans son sujet).
   - `static COLONNES_DEFAUT = ['...'];` *(optionnel, par défaut toutes)* : colonnes affichées par défaut par `afficherEntete()` et `afficherCorps()`.
   - `static SEPARATEUR_PARAMETRES = '\n';` *(optionnel, défaut `' '`)* : séparateur purement cosmétique entre paramètres lors de la sérialisation.
3. **Auteur et date :** Chaque objet doit posséder des paramètres définissant son auteur et sa date, sauf s'ils sont déjà déductibles du contexte (ex. un recensement dont l'auteur est le joueur qui le contient).
4. Ajoutez le fichier dans [`bundle_sources.json`](../bundle_sources.json).

### 1.5 Ajouter un paramètre ([`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js))

1. Créez une classe dans [`js/class/parametre/`](../js/class/parametre/)`<nom_objet>/` héritant directement de [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js), enregistrée via [`Utils`](../js/class/framework/Utils.js)`.register(...)`.
2. Définissez ses propriétés statiques :
   - `static VERSION_LOGIQUE = '1.0';` *(obligatoire)* : version logique du paramètre.
   - `static FORMAT_HISTORY = [{ nom: 'NomDuParam', format: '(nom): (valeur) |' }];` *(obligatoire)* : historique des formats (chaque élément contient `nom` et `format`, qui est une chaîne contenant `(nom)` et `(valeur)`, le reste étant libre).
   - `static NOM_APPEL = ['...'];` *(optionnel, défaut `[]`, hérité de [`DonneeValidable`](../js/class/framework/DonneeValidable.js))* : historique d'alias pour `objet.lire('...')` / `objet.ecrire(...)`.
   - `static NOM_AFFICHAGE = ['...'];` *(optionnel, défaut `[]`, hérité de [`DonneeValidable`](../js/class/framework/DonneeValidable.js))* : historique des noms affichés en en-tête de tableau, le dernier étant l'actuel.
   - `static STRING_RESTRICTION = null;` *(optionnel, hérité de [`DonneeValidable`](../js/class/framework/DonneeValidable.js))* : chaîne affichée si l'accès est restreint (si `null`, aucune restriction).
   - `static FORMAT_AFFICHAGE = FORMAT_DATE_DEFAUT;` *(optionnel, hérité de [`DonneeValidable`](../js/class/framework/DonneeValidable.js))* : format d'affichage personnalisé pour les dates `moment` (par défaut `FORMAT_DATE_DEFAUT`, défini dans [`js/constants.js`](../js/constants.js)).
   - `static FORMAT_ENREGISTREMENT = null;` *(optionnel)* : format d'enregistrement personnalisé pour les `moment` (si `null`, `toISOString()` est utilisé).
   - **Propriétés d'affichage et de typage héritées de [`DonneeValidable`](../js/class/framework/DonneeValidable.js) (optionnelles) :**
     - `static VISIBLE_PAR_DEFAUT = true;` : indique si la colonne est visible par défaut dans les tableaux DataTables.
     - `static SORTABLE_PAR_DEFAUT = true;` : indique si la colonne est triable par défaut dans les tableaux.
     - `static TYPE_AFFICHAGE = null;` : type de donnée pour le tri et le rendu DataTables (ex. `'quantite-grade'`, `'time-unformat'`, `'moment-D MMM YYYY'`).
     - `static TYPE_LIEN = null;` : type de lien automatique appliqué lors de l'affichage (`'joueur'` ou `'alliance'`, sinon `null`).
     - `static ENUM = null;` : mapping (`Object` ou `Array`) utilisé par `formaterValeur()` pour traduire les valeurs ou indices en libellés lisibles.
3. **Valeur par défaut et types autorisés :**
   - Initialisez la valeur par défaut directement dans la déclaration de la classe fille (ex. `valeur = 0;`).
   - Un paramètre ne peut contenir que des listes, des dictionnaires ou des types primitifs (nombre, chaîne, booléen), quel que soit le niveau d'imbrication.
   - En cas d'utilisation d'une classe personnalisée comme valeur de paramètre, celle-ci doit obligatoirement implémenter la sérialisation.
4. Déclarez la classe de paramètre dans [`ObjetForum`](../js/class/framework/ObjetForum.js)`.PARAMETRES_OBJET` et ajoutez le fichier dans [`bundle_sources.json`](../bundle_sources.json).

### 1.6 Ajouter un attribut ([`AttributObjet`](../js/class/framework/AttributObjet.js))

1. Créez une classe dans [`js/class/attribut/`](../js/class/attribut/)`<nom_objet>/` héritant directement de [`AttributObjet`](../js/class/framework/AttributObjet.js), enregistrée via [`Utils`](../js/class/framework/Utils.js)`.register(...)`.
2. Définissez ses propriétés statiques :
   - `static NOM_AFFICHAGE = ['Nom affiché'];` *(hérité de [`DonneeValidable`](../js/class/framework/DonneeValidable.js))* : historique des noms d'en-tête (le dernier élément est le nom actuel).
   - `static NOM_APPEL = ['...'];` *(optionnel, défaut `[]`, hérité de [`DonneeValidable`](../js/class/framework/DonneeValidable.js))* : historique d'alias pour `objet.lire('...')` / `objet.ecrire(...)`.
   - `static STRING_RESTRICTION = 'Restreint';` *(optionnel, hérité de [`DonneeValidable`](../js/class/framework/DonneeValidable.js))* : chaîne affichée si l'accès est restreint.
   - `static EST_INCLUS_DANS_EMPREINTE = true;` *(optionnel)* : indique si l'attribut participe à la prise d'empreinte de [`onActionSecurisee`](../js/class/framework/ActionSecurisee.js).
   - `static FORMAT_AFFICHAGE = FORMAT_DATE_DEFAUT;`, `VISIBLE_PAR_DEFAUT`, `SORTABLE_PAR_DEFAUT`, `TYPE_AFFICHAGE`, `TYPE_LIEN`, `ENUM` *(optionnels, hérités de [`DonneeValidable`](../js/class/framework/DonneeValidable.js), mêmes rôles que pour [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js))*.
3. **Attribut statique vs calculé :**
   - **Statique :** initialisez la valeur par défaut dans `valeur`. Un attribut peut contenir n'importe quel type de données (y compris des instances de classes ou objets complexes).
   - **Calculé :** surchargez `async calculerValeur(peutVoirDonneesRestreintes)`. Utilisez `await this.objetParent.lire([...], peutVoirDonneesRestreintes)` pour accéder aux paramètres et attributs nécessaires au calcul. Le wrapper interne `#invoquerCalculSecurise` retourne :
     - la valeur calculée si tout réussit ;
     - la chaîne de restriction (`'Restreint'` ou `STRING_RESTRICTION`) si une dépendance lève [`ErreurRestriction`](../js/class/framework/ErreurRestriction.js) ;
     - `'<i>Incalculable</i>'` si le résultat est `NaN`, `null` ou `undefined`.
4. **Raccourcis de lecture sur [`ObjetForum`](../js/class/framework/ObjetForum.js)`.lire(noms)` :** En plus des noms individuels, [`ObjetForum`](../js/class/framework/ObjetForum.js)`.lire()` accepte les mots-clés suivants :
   - `null`, `'tout'` ou `'tous'` : retourne tous les paramètres (dernière version) et tous les attributs ;
   - `'parametres'` : retourne uniquement les paramètres ;
   - `'attributs'` : retourne uniquement tous les attributs ;
   - `'attributs_calculés'` : retourne uniquement les attributs calculés ;
   - `'attributs_non_calculés'` : retourne uniquement les attributs statiques (non calculés).
5. Déclarez la classe d'attribut dans [`ObjetForum`](../js/class/framework/ObjetForum.js)`.ATTRIBUTS_OBJET` et ajoutez le fichier dans [`bundle_sources.json`](../bundle_sources.json).

### 1.7 Ajouter une section

La déclaration d'une nouvelle section ne nécessite aucune création manuelle dans le code : il suffit de la déclarer dans [`ObjetForum`](../js/class/framework/ObjetForum.js)`.LOCATION_HISTORY`.
- Au démarrage, `initialiserFrameworkGlobal()` ([`js/main.js`](../js/main.js)) collecte automatiquement toutes les sections depuis `LOCATION_HISTORY` des [`ObjetForum`](../js/class/framework/ObjetForum.js), et les enregistre dans `window.sectionsRequises`.
- Sur la page Forum, [`AdministrerForum`](../js/class/fonctionnalite/forum/AdministrerForum.js) crée les sections manquantes à partir de `sectionsRequises`.
- [`GestionnaireSections`](../js/class/framework/GestionnaireSections.js) extrait ensuite les IDs depuis le DOM, vérifie/corrige les visibilités (pour les administrateurs) et synchronise les IDs entre membres.

### 1.8 Ajouter une boîte ([`Boite`](../js/class/framework/Boite.js)) ou un gestionnaire

- **Boîte ([`Boite`](../js/class/framework/Boite.js)) :** Créez une classe dans [`js/class/boite/`](../js/class/boite/) héritant directement de [`Boite`](../js/class/framework/Boite.js), enregistrez-la avec [`Utils`](../js/class/framework/Utils.js)`.register(...)` et ajoutez-la dans [`bundle_sources.json`](../bundle_sources.json).
- **Gestionnaire :** Tout nouveau gestionnaire doit hériter d'[`ObjetForum`](../js/class/framework/ObjetForum.js), déclarer sa section dans `LOCATION_HISTORY`, être instancié dans `initialiserFrameworkGlobal()` ([`js/main.js`](../js/main.js)), et être ajouté dans [`bundle_sources.json`](../bundle_sources.json).

### 1.9 Intégrer une nouvelle boîte (dock + page)

Une boîte peut être ouverte depuis le **dock** (barre d'outils globale, présente sur toutes les pages) ou depuis une **page** (bouton ou action spécifique à une page). Suivez les étapes ci-dessous.

#### Étapes communes

1. Créez la classe dans [`js/class/boite/`](../js/class/boite/) héritant directement de [`Boite`](../js/class/framework/Boite.js), enregistrée via [`Utils`](../js/class/framework/Utils.js)`.register(...)`.
2. Appelez `super(id, titre, contenuHtml)` dans le constructeur avec un `id` DOM unique (préfixe `o_boite<Nom>`), un titre lisible et le HTML racine de la boîte (structure `.o_tabs` si la boîte comporte des onglets).
3. Surchargez `async afficher()` : appelez d'abord `await super.afficher()`, qui retourne `true` uniquement à la **première** création de la boîte dans le DOM. Placez dans le bloc `if (await super.afficher()) { ... }` l'initialisation des onglets, des composants DataTables, des styles (`css()`) et des événements (`event()`), afin que cette initialisation ne s'exécute qu'une seule fois.
4. Surchargez `css()` (appelez `super.css()` puis appliquez les styles propres à la boîte) et, si nécessaire, `event()` (appelez `super.event()` pour conserver la fermeture via `.o_close`).
5. Ajoutez le fichier dans [`bundle_sources.json`](../bundle_sources.json) (clé `"js"`, dans l'ordre de chargement, après [`Boite.js`](../js/class/framework/Boite.js) et [`Dock.js`](../js/class/framework/Dock.js)).

#### Intégration au dock (barre d'outils globale)

1. Dans [`js/class/framework/Dock.js`](../js/class/framework/Dock.js) :
   - ajoutez un `<div id="o_toolbarItemN" class="o_toolbarItem" title="…"><span id="o_item<Nom>"/></div>` dans `this._html` (numérotation `N` incrémentale) ;
   - instanciez la boîte dans le constructeur : `this._boite<Nom> = new Boite<Nom>();` ;
   - ajoutez un `case "o_item<Nom>": await this._boite<Nom>.afficher(); break;` dans le `switch` du listener `.o_toolbarItem.click(...)`.
2. Le dock est instancié automatiquement par `initialiserFrameworkGlobal()` ([`js/main.js`](../js/main.js)) via `new Dock().afficher()`. Si la boîte doit être affichée d'emblée (sans clic), instanciez-la et appelez `await …afficher()` dans `initialiserFrameworkGlobal()` (comme [`BoiteComptePlus`](../js/class/autre/ComptePlus.js) et [`BoiteRadar`](../js/class/autre/Radar.js)).

#### Intégration à une page

1. Ajoutez un bouton Déclencheur dans le HTML / le rendu de la [`Page`](../js/class/framework/Page.js) concernée (ou une méthode de `FONCTIONNALITES`).
2. Liez le clic via [`onActionSecurisee`](../js/class/framework/ActionSecurisee.js) (voir [section 3](#3-vérification-de-robustesse)) ou un listener dédié, puis appelez `await maBoite.afficher()`.
3. Conservez une référence à l'instance (propriété d'instance de la page ou variable globale `window.maBoite`) si d'autres actions doivent y accéder.

### 1.10 Documenter tout nouveau mécanisme du framework

Tout ajout d'un **nouveau mécanisme** dans le framework (nouveau type de classe, nouvelle API d'[`ObjetForum`](../js/class/framework/ObjetForum.js), nouveau hook, nouveau cycle de vie, nouvelle propriété statique de configuration, etc.) doit s'accompagner de la **documentation de son utilisation et de son extension**, au même titre que les procédures d'ajout de sections/pages/fonctionnalités/objets/paramètres/attributs/boîtes ci-dessus :

- décrivez le rôle du mécanisme et son point d'entrée ;
- documentez comment l'**utiliser** (exemple minimal) et comment l'**étendre/surcharger** dans les classes filles ;
- précisez les propriétés statiques de configuration associées (nom, type, valeur par défaut, caractère obligatoire ou optionnel) ;
- mettez à jour la section correspondante de [`documentation/developpement.md`](developpement.md) et [`documentation/fonctionnement.md`](fonctionnement.md) et, si le mécanisme est visible côté utilisateur, de [`documentation/utilisation.md`](utilisation.md).

---

## 2. Modification de format, version logique et liste des paramètres

### 2.1 Modification d'un format de données

#### Règles d'historique et d'ancres uniques
- **Ancre de paramètre :** Le premier élément de [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js)`.FORMAT_HISTORY` sert d'ancre unique. Deux classes de paramètres ne doivent jamais partager la même ancre.
- **Ancres d'objet :** Le premier élément de [`ObjetForum`](../js/class/framework/ObjetForum.js)`.LOCATION_HISTORY` et le premier set de [`ObjetForum`](../js/class/framework/ObjetForum.js)`.PARAMETRES_OBJET` servent d'ancres uniques. Deux classes d'objets ne doivent jamais partager les mêmes ancres.
- **Évolution :**
  - Lors d'un changement de nom ou de format d'un paramètre, ajoutez un nouvel objet `{ nom: '...', format: '...' }` à la fin de `FORMAT_HISTORY` (ne modifiez jamais l'existant).
  - Lors d'un changement de lieu d'enregistrement d'un objet, ajoutez la nouvelle entrée à la fin de `LOCATION_HISTORY`.
  - Lors d'un changement des paramètres d'un objet, ajoutez un nouveau tableau de classes de paramètres à la fin de `PARAMETRES_OBJET`.
  - Ne réutilisez jamais un [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js) existant si sa signification change : créez-en un nouveau.
  - Les modifications de logique générique de format (parsing/template) ne doivent être effectuées que dans [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js), jamais dans les classes filles.

#### Migration d'un paramètre : `_migrerValeur(valeurChargee)`
- **Objectif :** Convertir une valeur de paramètre chargée depuis le forum d'un ancien format ou d'une ancienne valeur vers le format et la valeur actuels attendus par la classe fille.
- **Utilisation :** Cette méthode est appelée par [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js)`.chargerDepuisString()` juste après le parsing initial de la valeur. Elle doit être surchargée dans les classes filles lorsque le format interne (type de contenant) ou la signification de la valeur du paramètre change.
- **Fonctionnement :**
  1. La méthode reçoit `valeurChargee`, qui est la valeur brute parsée depuis le forum (souvent une chaîne, un nombre, un booléen, ou un objet/tableau si le JSON a été parsé).
  2. La classe fille implémente la logique de conversion pour transformer `valeurChargee` en un format et une valeur compatibles avec la propriété `valeur` actuelle de l'instance.
  3. Le framework tente ensuite de valider et de caster la valeur retournée par `_migrerValeur` avec la méthode `checkValeur`.

```javascript
Utils.register(class MonParametreMigrable extends ParametreObjetForum {
    static VERSION_LOGIQUE = '2.0';
    static FORMAT_HISTORY = [{ nom: 'MonParam', format: '(nom): (valeur) |' }];
    valeur = { cle1: 0, cle2: '' };

    async _migrerValeur(valeurChargee) {
        // Migration de type de contenant (primitive vers dictionnaire)
        if (typeof valeurChargee === 'number') {
            return { 'cle1': valeurChargee, 'cle2': 'valeur par défaut' };
        }
        // Migration de valeur (ex: 'a' en 0, 'b' en 1)
        if (typeof valeurChargee === 'string') {
            switch (valeurChargee.toLowerCase()) {
                case 'a': return 0;
                case 'b': return 1;
                default: return valeurChargee; // Retourne la valeur telle quelle si pas de correspondance
            }
        }
        // Si c'est déjà un dictionnaire ou un autre type, le retourner tel quel
        return valeurChargee;
    }
});
```

#### Migration d'un objet : `completerChargementPourVersionsAnterieures()`
- **Objectif :** Gérer la migration des données lors du chargement d'une version antérieure de l'objet.
- **Utilisation :** Cette méthode est appelée par [`ObjetForum`](../js/class/framework/ObjetForum.js)`.chargerDepuisString()` après que les paramètres de l'objet ont été chargés depuis une chaîne. Elle permet de calculer et de peupler les paramètres des versions récentes à partir des données d'une version plus ancienne.
- **Bonne pratique :** Utilisez `this.determinerVersionChargee()` pour identifier la version chargée et un `switch` dans une boucle `while` pour implémenter la logique de migration spécifique à chaque version. Utilisez `this.ecrire()` pour mettre à jour les valeurs des paramètres afin de garantir que l'état `estModifie` est correctement géré.

```javascript
async completerChargementPourVersionsAnterieures() {
    let versionActuelle = this.determinerVersionChargee();
    const versionCible = this.constructor.PARAMETRES_OBJET.length - 1;

    // Boucle tant que nous n'avons pas atteint la dernière version
    while (versionActuelle < versionCible && versionActuelle !== -1) {
        switch (versionActuelle) {
            case 0:
                // Logique pour migrer de la v0 à la v1 via await this.ecrire(...)
                break;
            case 1:
                // Logique pour migrer de la v1 à la v2 via await this.ecrire(...)
                break;
        }
        versionActuelle++;
    }
}
```

### 2.2 Modification d'une version logique (`VERSION_LOGIQUE`)

Incrémentez la propriété statique `VERSION_LOGIQUE` dès que la logique de fonctionnement change suffisamment pour ne plus être compatible avec la logique précédente :
- **Sur un [`ObjetForum`](../js/class/framework/ObjetForum.js) :** lorsque, dans des conditions identiques, les paramètres ne sont plus censés prendre la même valeur.
- **Sur un [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js) :** lorsque une même valeur brute est traitée différemment (changement de format interne, de type de contenant ou de sémantique).

### 2.3 Liste des paramètres (`PARAMETRES_OBJET`) et accès

- [`ObjetForum`](../js/class/framework/ObjetForum.js)`.PARAMETRES_OBJET` est un tableau de tableaux : chaque sous-tableau définit l'ensemble exact des [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js) pour une version de structure de l'objet (`v0`, `v1`, etc.).
- L'ordre des paramètres dans un sous-tableau détermine l'ordre d'enregistrement sur le forum.
- **Accès obligatoire via `lire()` et `ecrire()` :** Utilisez toujours `objet.lire(...)` et `objet.ecrire(...)` (qui délèguent à [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js)`.lire()` / `ecrire()` avec gestion des verrous et validation par `checkValeur`). N'accédez jamais directement à la propriété `valeur` d'un paramètre.

---

## 3. Vérification de robustesse

Pour garantir la robustesse de toute nouvelle fonctionnalité :

- **Imprécision temporelle :** Chaque fonctionnalité manipulant des dates d'arrivée (convois, attaques, chasses) doit tolérer une imprécision d'au moins **1 seconde**.
- **Sécurisation des boutons d'écriture ([`onActionSecurisee`](../js/class/framework/ActionSecurisee.js)) :** Utilisez systématiquement le plugin jQuery `$(el).onActionSecurisee(evenement, this, callback)` pour tout bouton ou lien déclenchant des modifications sur le forum. Pour les actions complexes ne reposant pas exclusivement sur des [`ObjetForum`](../js/class/framework/ObjetForum.js), assurez-vous manuellement que les informations clés n'ont pas changé.
  - *Note :* L'analyse AST détecte les dépendances `chargerObjetsForum` dans la classe actuelle et sa classe parente. [`onActionSecurisee`](../js/class/framework/ActionSecurisee.js) appelle déjà `executerTransaction` ([`Transaction`](../js/class/framework/Transaction.js)) en interne ; il est donc inutile d'appeler `executerTransaction` dans le callback.
- **Actualisation des données :**
  - Pour un [`ObjetForum`](../js/class/framework/ObjetForum.js) : utilisez `objet.rafraichir()` (et surchargez `completerRafraichissement()` pour charger des attributs supplémentaires hors paramètres/sous-objets, sans avoir à gérer manuellement la protection des `donneesInitiales`).
  - Fournissez en `options.donneesInitiales` uniquement les données fiables déjà connues, car elles priment automatiquement sur les chargements automatiques. Pour une mise à jour manuelle devant écraser ces valeurs initiales (ex. bouton d'actualisation), utilisez `ecrire(nom, val, true)` ou `chargerDonneesMembre(true)`.
  - Pour [`Joueur`](../js/class/objet/Joueur.js) : privilégiez le mode par défaut (export public) afin d'éviter les rafales de requêtes AJAX (pouvant être bloquées par le serveur), et ne passez `{ utiliserExport: false }` (directement ou via le 3e argument `optionsInstance` de `chargerObjetsForum()`) que lorsqu'un profil temps réel via `Membre.php` est nécessaire.
  - Pour des données Fourmizzz classiques : envoyez des requêtes AJAX pour récupérer le contenu actualisé sans rechargement visuel de la page.
- **Création/modification/suppression couplée à Fourmizzz :** Pour toute création, modification ou suppression d'objet forum consécutive à une action Fourmizzz, stockez l'opération dans le `localStorage`, attendez le rechargement pour vérifier que l'action Fourmizzz a bien eu lieu avant de l'effectuer sur le forum, et en cas d'erreur, annulez l'action Fourmizzz (via le mécanisme de rollback de [`Transaction`](../js/class/framework/Transaction.js)).
- **Limites de caractères à l'enregistrement :** [`ObjetForum`](../js/class/framework/ObjetForum.js)`.enregistrerSurForum()` estime la taille échappée via [`Utils`](../js/class/framework/Utils.js)`.estimerTailleEchappee(contenuFinal)` et lève une erreur en cas de dépassement des constantes de [`js/constants.js`](../js/constants.js) :
  - **Titre de sujet (`lieu === 'titre'`) :** `TITLE_MAX_LENGTH` = **255** caractères échappés maximum.
  - **Message (`lieu === 'message'`) :** `MESSAGE_MAX_LENGTH` = **65535** caractères échappés maximum.
- **Transactions ([`executerTransaction`](../js/class/framework/Transaction.js)) :**
  - Déclarez les transactions uniquement au niveau des [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js) et des [`Boite`](../js/class/framework/Boite.js) appelées par ces fonctionnalités.
  - Restreignez le périmètre de la transaction au plus près des écritures forum (ne pas englober de calculs longs ou requêtes préalables).
  - N'incluez **aucune** interaction utilisateur (formulaire, confirmation, clic) à l'intérieur d'une transaction.
- **Tolérance aux écritures partielles :** [`ObjetForum`](../js/class/framework/ObjetForum.js)`.enregistrerSurForum()` écrit l'objet parent et ses `objetsForumContenus` séquentiellement (atomicité applicative uniquement, non garantie par le forum) ; en cas d'erreur réseau ou de déconnexion intermédiaire, l'objet parent peut être mis à jour sans ses enfants. `chargerDepuisString()` et `chargerObjetsForumContenus()` doivent donc être conçus pour rester robustes face à des données partiellement écrites sur le forum.
- **Chargement paresseux des sous-objets :** Ne chargez [`ObjetForum`](../js/class/framework/ObjetForum.js)`.objetsForumContenus` (`chargerContenus = true`) que lorsque nécessaire afin de réduire la latence.

---

## 4. Bonnes pratiques de développement

### 4.1 Organisation des fichiers ([`js/class/`](../js/class/))
- [`framework/`](../js/class/framework/) : Classes mères du framework ([`Page`](../js/class/framework/Page.js), [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js), [`ObjetForum`](../js/class/framework/ObjetForum.js), [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js), [`AttributObjet`](../js/class/framework/AttributObjet.js), [`DonneeValidable`](../js/class/framework/DonneeValidable.js), [`Boite`](../js/class/framework/Boite.js), [`Dock`](../js/class/framework/Dock.js), [`Transaction`](../js/class/framework/Transaction.js), [`ActionSecurisee`](../js/class/framework/ActionSecurisee.js), [`AccesForum`](../js/class/framework/AccesForum.js), [`Utils`](../js/class/framework/Utils.js), [`Logger`](../js/class/framework/Logger.js), [`ErreurRestriction`](../js/class/framework/ErreurRestriction.js)) et gestionnaires ([`GestionnaireDroits`](../js/class/framework/GestionnaireDroits.js), [`GestionnaireSections`](../js/class/framework/GestionnaireSections.js), [`GestionnaireVersions`](../js/class/framework/GestionnaireVersions.js)).
- [`page/`](../js/class/page/) : Classes héritant de [`Page`](../js/class/framework/Page.js).
- [`fonctionnalite/<page>/`](../js/class/fonctionnalite/) : Classes héritant de [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js).
- [`objet/`](../js/class/objet/) : Classes héritant d'[`ObjetForum`](../js/class/framework/ObjetForum.js).
- [`parametre/<objet>/`](../js/class/parametre/) : Classes héritant de [`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js).
- [`attribut/<objet>/`](../js/class/attribut/) : Classes héritant d'[`AttributObjet`](../js/class/framework/AttributObjet.js).
- [`boite/`](../js/class/boite/) : Classes héritant de [`Boite`](../js/class/framework/Boite.js).
- [`autre/`](../js/class/autre/) : Autres classes utilitaires ou métier.

### 4.2 Conventions de code, architecture et maintenance technique
- **Conformité des fichiers existants :** Si vous constatez qu'un fichier existant ne respecte pas les règles et conventions de ce document (langue ou présence des commentaires et JSDoc, nommage, visibilité, code inutilisé, etc.), vous êtes invité à le corriger pour le remettre en conformité.
- **Code inutilisé :** Tout code mort ou inutilisé rencontré (variables, constantes, fonctions, méthodes, propriétés ou imports devenus sans usage) doit être retiré.
- **Héritage direct :** Les classes de paramètres, objets, fonctionnalités, pages et boîtes doivent hériter directement de leur classe mère respective ([`ParametreObjetForum`](../js/class/framework/ParametreObjetForum.js), [`ObjetForum`](../js/class/framework/ObjetForum.js), [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js), [`Page`](../js/class/framework/Page.js), [`Boite`](../js/class/framework/Boite.js)).
- **Enregistrement global :** Toutes les classes sans exception doivent être déclarées via [`Utils`](../js/class/framework/Utils.js)`.register(class NomClasse ...)`. Cela permet au [`Logger`](../js/class/framework/Logger.js) d'identifier les classes, tracer les instances et ignorer les membres privés lors de l'instrumentation/sérialisation.
- **Limitation des logs :** Limitez les ajouts de logs à l'essentiel, et uniquement pour les informations qui ne sont pas déjà couvertes par les logs automatiques du framework ([`Logger`](../js/class/framework/Logger.js), entrée et sortie de fonctions).
- **Visibilité et encapsulation :** Le projet distingue trois niveaux de visibilité (`private`, `protected`, `public`), détaillés à la [section 4.4](#44-conventions-de-visibilité-de-nommage-et-de-commentaire).
  - **Privé (`#` + `@private`) :** dans les classes filles, passez en privé (`#nomMethode`) toutes les méthodes internes (helpers, sous-routines de calcul ou d'affichage) ; dans les classes mères du framework, ne passez en privé que les fonctions internes très mineures, non utilisées par les héritières.
  - **Protégé (`_` + `@protected`) :** convention uniquement (aucune barrière runtime), réservée aux membres destinés à l'héritage ; le préfixe `_` est systématique.
  - **Public :** tout le reste, par défaut (ni `#`, ni `_`, ni tag).
- **Accès au forum :**
  - Ne créez jamais un [`ObjetForum`](../js/class/framework/ObjetForum.js) destiné à accéder au forum en dehors d'une [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js), d'un autre [`ObjetForum`](../js/class/framework/ObjetForum.js) (via `objetsForumContenus`) ou de `initialiserFrameworkGlobal()` ([`js/main.js`](../js/main.js), pour les objets globaux).
  - Ne manipulez jamais les sujets/messages directement avec [`AccesForum`](../js/class/framework/AccesForum.js) : passez toujours par les méthodes d'[`ObjetForum`](../js/class/framework/ObjetForum.js).
  - Ne recréez jamais sur le forum un objet supprimé (en dehors du mécanisme de rollback de [`Transaction`](../js/class/framework/Transaction.js)).
- **Mise à jour des droits accumulés :** Lorsqu'une fonctionnalité modifie des droits accumulés, mettez-les à jour directement au moment de l'opération plutôt que d'attendre une tâche de fond.
- **Affichage en colonnes multiples :** [`ObjetForum`](../js/class/framework/ObjetForum.js)`.afficherEntete()` et `.afficherCorps()` gèrent automatiquement les valeurs de type tableau : l'en-tête (`<th>`) reçoit un `colspan` égal à la taille du tableau (ou `1` si vide) et chaque élément est rendu dans son propre `<td>`. Les valeurs manquantes, `NaN`/`null`/`undefined` sont affichées comme des cellules vides.
- **Débogage des droits dynamiques ([`GestionnaireDroits`](../js/class/framework/GestionnaireDroits.js)) :** Les classes `ParametrePseudo`, `ParametreDroit_<Nom>` et `ObjetForumDroits` étant générées dynamiquement à l'exécution, appuyez-vous sur les commentaires détaillés du constructeur de [`GestionnaireDroits`](../js/class/framework/GestionnaireDroits.js).
- **Stack traces en production :** [`build_bundle.py`](../scripts/lib/build_bundle.py) génère `window.__OUTIIIL_SOURCES` pour le remapping des frames V8 par [`Logger.js`](../js/class/framework/Logger.js). Ne modifiez pas le format de cette table sans mettre à jour [`Logger.js`](../js/class/framework/Logger.js).
- **Indépendance des versions socle / runtime :** `window.__OUTIIIL_RUNTIME_VERSION` (embarquée dans `dist/runtime.js`) est indépendante de la version du socle dans [`manifest.json`](../manifest.json) (le runtime peut être plus récent que le socle) ; [`runtime_init.js`](../js/runtime_init.js) la compare à `availableVersion` (retournée par `CHECK_UPDATE` dans [`background.js`](../js/background.js)) pour décider d'un rechargement.
- **Rechargement sûr (`Transaction-safe reload`) :** [`Transaction.js`](../js/class/framework/Transaction.js) doit continuer à exposer `window.__outiiilTransactionActive` et à émettre `outiiil:transaction:end` à la fin effective de toutes les transactions imbriquées.
- **Normalisation du `SOCLE_HASH` :** Lors du calcul du hash ([`build_bundle.py`](../scripts/lib/build_bundle.py)), les URLs, serveurs, dépôts et versions sont normalisés à vide afin qu'un changement de dépôt ou d'URL de déploiement n'invalide pas le socle installé.
- **Nettoyage des artefacts de release :** [`scripts/lib/release_common.py`](../scripts/lib/release_common.py) fournit `cleanup_zip()` (supprime `Outiiil-vX.Y.Z.zip`) et `cleanup_test()` (supprime `Outiiil-test-*.zip`), appelés par [`release.py`](../scripts/release.py). [`test_prod.py`](../scripts/test_prod.py) conserve son zip pour permettre l'installation manuelle lors des tests.
- **Fallback de documentation :** Si aucune source de documentation n'est disponible dans [`BoiteDocumentation`](../js/class/boite/Documentation.js), elle affiche : *« Aucune documentation disponible. Lancez `python scripts/lib/build_bundle.py` puis rechargez la page. »*

### 4.3 Conventions JSDoc et tags pour la documentation automatique

L'extracteur AST ([`scripts/doc/extract_docs.js`](../scripts/doc/extract_docs.js)) génère automatiquement la référence API, les diagrammes de classes Mermaid et les diagrammes de flux dynamiques (`flowchart TD`) à partir du code et des commentaires **JSDoc moderne**.

- **Organisation des chemins de sortie :** les chemins des pages API (`api/...`) et des diagrammes d'interactions utilisateur (`diagrammes/flux/interactions/...`) reflètent la structure des dossiers du code source (par rapport à `js/class/`), y compris les sous-dossiers ; le nom de fichier reste le nom de la classe (ex. `js/class/parametre/commande/DateApres.js` → `api/parametre/commande/DateApres.md`, et `js/class/fonctionnalite/membres/Actualiser.js` → `diagrammes/flux/interactions/fonctionnalite/membres/Actualiser.md`).

- **Obligation de création et de maintien :**
  - Chaque **classe**, **méthode** (publique, protégée et privée `#`), **fonction globale**, **propriété** (statique et d'instance) et **variable/constante déclarée au niveau global ou module** créée ou modifiée doit posséder un bloc JSDoc `/** ... */` comportant une **description** (plus ou moins concise selon sa complexité) et sa signature complète.
  - Les variables locales internes aux fonctions ou méthodes sont exclues de la description JSDoc (voir ci-dessous pour le typage ponctuel AST).
  - Lors de toute modification de code (ajout/suppression/renommage de paramètre, changement de type de retour, évolution de comportement, changement de rôle d'une propriété/variable/constante), le bloc JSDoc correspondant doit être mis à jour simultanément.
- **Tags JSDoc attendus :**
  - **Classes :** description claire du rôle de la classe (plus ou moins concise selon sa complexité), `@class NomClasse`, `@extends ClasseMere`.
  - **Méthodes et fonctions :** description (plus ou moins concise selon la complexité), `@param {Type} nom - Description` pour chaque variable en entrée (utiliser `[nom]` ou `[nom=valeur]` pour les paramètres optionnels), `@returns {Type} Description`, `@throws {Type} Description` le cas échéant, ainsi que `@static`, `@async`, `@private`, `@protected`, `@override`.
  - **Propriétés (statiques et d'instance), variables et constantes globales (ou de niveau module) :** description systématique (plus ou moins concise selon leur complexité), `@type {Type}`, `@const` / `@global`, et `@typedef {Object} NomType` + `@property {Type} champ - Description` pour les structures de données complexes.
  - **Interactions utilisateur (diagrammes de flux) :** Le tag `@sequence Libellé fonctionnel de l'action` est **obligatoire sur tout enregistrement d'écouteur déclenché par une interaction utilisateur**, quel que soit le type d'événement : pointeur/souris (`click`, `dblclick`, `contextmenu`, `mousedown`, `mouseup`, `mousemove`, `mouseover`/`mouseout`, `mouseenter`/`mouseleave`, `wheel`, `scroll`, `resize`, `dragstart`...), clavier (`keydown`, `keypress`, `keyup`), formulaires (`change`, `input`, `submit`, `reset`, `focus`/`blur`, `focusin`/`focusout`, `select`) ou widgets jQuery UI attachés via `.on(...)` (`spin`/`slide` et leurs dérivés, ex. `.on("input spin", ...)`).
    - **Enregistrements détectés** ([`scripts/doc/extract_docs.js`](../scripts/doc/extract_docs.js)) : `$j(...).onActionSecurisee(...)`, `$j(...).on(...)`, `.off(...).on(...)`, `$j(...).click(fn)`, les raccourcis jQuery (`.change(fn)`, `.keyup(fn)`, `.scroll(fn)`, etc. — uniquement avec un handler en argument) et `addEventListener(type, fn)`. Chaque écouteur détecté devient le point d'entrée d'un diagramme de la section *Diagrammes de flux → Interactions utilisateur* de la documentation générée.
    - **Placement du tag :** placez le bloc `/** @sequence ... */` **immédiatement au-dessus** de l'appel d'enregistrement (aucun commentaire `//` ni autre texte ne doit séparer le bloc JSDoc de l'appel, sinon le tag est ignoré). Sans tag, le nœud reçoit le libellé technique par défaut `eventType sélecteur`, peu lisible.
    - **Ne sont pas des interactions utilisateur** (non détectés, à ne pas annoter) : les **initialisations de widgets** jQuery UI (`.slider({...})`, `.spinner({...})`, `.datepicker({...})`, `.autocomplete({...})`, `.tooltip({...})`, etc. — si leur comportement doit figurer dans les diagrammes, attachez-le plutôt via `.on(...)` avec un nom d'événement reconnu (ex. `.on("slidechange", ...)`) ; les événements **internes** (`message`, `DOMContentLoaded`, `success`/`error` de Clipboard, `beforeunload`, etc.) ; le pseudo-événement `.hover(entré, sorti)` (style purement cosmétique) ; et les déclenchements programmatiques sans handler (`$j(...).click()`, `$j(...).focus()`, `.submit()`, etc.).
- **Lisibilité des graphes d'appels AST :** Typage explicite des paramètres (`@param {Commande} cmd`) et, uniquement lorsque nécessaire pour la résolution statique des appels de méthodes sur une variable locale, annotation inline `/** @type {Joueur} */` (sans description obligatoire sur les variables internes aux fonctions/méthodes).

### 4.4 Conventions de visibilité, de nommage et de commentaire

#### Visibilité (`private` / `protected` / `public`)

JavaScript ne fournit qu'une seule barrière de visibilité réellement *enforced* : le champ/méthode privé `#` (ES2022). `protected` et `public` relèvent donc de **conventions**. Les trois niveaux sont combinés avec les tags JSDoc ([section 4.3](#43-conventions-jsdoc-et-tags-pour-la-documentation-automatique)), qui font foi pour la documentation générée par [`scripts/doc/extract_docs.js`](../scripts/doc/extract_docs.js) :

| Niveau | Mécanisme | Barrière runtime | Tag JSDoc | Nommage |
|---|---|---|---|---|
| **private** | `#` natif | ✅ inaccessible hors classe | `@private` | `camelCase` après `#` (`#calculerArmes`) |
| **protected** | convention (pas de `#`) | ❌ aucune | `@protected` | `camelCase` **préfixé `_`** (`_sansEcraserDonneesInitiales`) |
| **public** | défaut (ni `#` ni `_`) | ✅ accessible | *(aucun tag)* | `camelCase` (`executerTransaction`) |

Règles :
- Le `#` est la **seule** visibilité réellement appliquée : il est réservé au privé strict et ne peut **pas** être surchargé par les classes filles.
- Tout membre `@protected` **doit** porter le préfixe `_`.
- `protected` étant une simple convention, ne jamais s'y fier pour masquer une donnée sensible : utiliser `#`.
- Les tags `@private` / `@protected` sont **obligatoires** sur les membres concernés : l'extracteur AST s'appuie dessus (et sur le `#`) pour classer la visibilité dans la documentation.

#### Nommage

| Élément | Convention | Exemple |
|---|---|---|
| Classes | `PascalCase` | [`GestionnaireDroits`](../js/class/framework/GestionnaireDroits.js), [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js) |
| Méthodes et fonctions | `camelCase` | `chargerDonneesMembre`, `verifierConditionsInitiales` |
| Propriétés et variables d'instance | `camelCase` (préfixe `_` si `@protected`) | `utiliserExport`, `_valeur` |
| Constantes et configuration déclarative statique | `UPPER_SNAKE_CASE` | `VERSION_LOGIQUE`, `ATTRIBUTS_OBJET`, `NIVEAU_DROIT_OUTIIIL_REQUIS` |
| Propriétés statiques de configuration (valeur par défaut non `null`) | `UPPER_SNAKE_CASE` | `STRING_RESTRICTION`, `FONCTIONNALITES` |
| Booléens | préfixe `est` / `peut` (français) ou `is` / `has` (anglais) | `estModifie`, `peutVoirDonneesRestreintes`, `isDevMode` |
| Fichiers | `PascalCase`, même nom que la classe | [`ObjetForum.js`](../js/class/framework/ObjetForum.js), [`Joueur.js`](../js/class/objet/Joueur.js) |

#### Commentaire du code

Le code doit être **extensivement commenté**, et tous les commentaires (blocs JSDoc et commentaires inline) doivent être rédigés en **français** :
- Chaque **logique non triviale** (calcul, transformation de données, gestion d'erreur, séquencement asynchrone, contournement) doit être expliquée par un commentaire inline `//` placé juste au-dessus ou à droite de l'instruction concernée.
- Les commentaires expriment à la fois le **quoi** et le **pourquoi** :
  - le **quoi**, à haut niveau : un commentaire placé au-dessus de chaque bloc de code (ou groupe d'instructions logiquement liées) décrit ce que fait ce bloc, afin de comprendre en une lecture rapide l'articulation générale du code et l'enchaînement des étapes ;
  - le **pourquoi** : intention, contrainte, piège ou contournement, lorsque la raison n'est pas évidente.
- Éviter le commentaire purement paraphrase du code (qui n'apporte rien) : viser le niveau d'abstraction utile (intention du bloc, rôle de l'étape) plutôt que la description ligne à ligne.
- Les en-têtes de fichier (nom, rôle) et les séparateurs de section (`// --- ... ---`) sont attendus.
- Ces commentaires s'ajoutent aux blocs JSDoc obligatoires ([section 4.3](#43-conventions-jsdoc-et-tags-pour-la-documentation-automatique)) : le JSDoc décrit la signature et le contrat, les commentaires inline décrivent la logique interne et son articulation.

---

## 5. Tests, pré-déploiement et release

> **Règles impératives de parité (dev / pré-déploiement / production) :**
> - **Parité dev / production (`DEV_MODE = true` vs `DEV_MODE = false`) :** L'intégralité de l'extension doit pouvoir fonctionner en mode développement comme en mode production, avec les adaptations nécessaires lorsque les deux environnements diffèrent (chargement local vs distant dans [`js/background.js`](../js/background.js) et [`js/runtime_init.js`](../js/runtime_init.js), documentation, résolution d'URLs, etc.).
> - **Parité pré-déploiement / déploiement ([`scripts/test_prod.py`](../scripts/test_prod.py) vs [`scripts/release.py`](../scripts/release.py)) :** Le pré-déploiement et le déploiement doivent être constamment maintenus identiques dans leur fonctionnement (en s'appuyant sur la logique partagée dans [`scripts/lib/release_common.py`](../scripts/lib/release_common.py)), en adaptant si besoin l'adresse exacte de récupération des données (URLs, nom de dépôt, branche déployée, préfixe d'archive) pour qu'elle corresponde au répertoire réellement utilisé (`Outiiil-test` en pré-déploiement, `Outiiil` en production). **Seule exception :** la référence pour le calcul de différence dans le cadre d'un pré-déploiement reste la dernière release / le dernier push `release` du répertoire principal (`Outiiil`).

### 5.1 Catalogue des tests

Tous les niveaux de test sont décrits ci-dessous ; les sections [5.2](#52-tests-en-mode-développement-dev_mode--true) et [5.3](#53-tests-de-pré-déploiement-simulation-production-dev_mode--false) précisent lesquels sont exécutés en mode développement et en pré-déploiement.

#### 5.1.1 Tests statiques et build

- **Syntaxe Python** de tous les scripts de [`scripts/`](../scripts/) :
  ```bash
  python -c "import pathlib, py_compile; [py_compile.compile(str(p), doraise=True) for p in pathlib.Path('scripts').rglob('*.py')]"
  ```
- **Validation JSON** de tous les fichiers à la racine ([`manifest.json`](../manifest.json), [`bundle_sources.json`](../bundle_sources.json)) :
  ```bash
  python -c "import json, pathlib; [json.load(open(p, encoding='utf-8')) for p in pathlib.Path('.').glob('*.json')]"
  ```
- **Linting JS** (ESLint) et **génération du bundle** ([`scripts/lib/build_bundle.py`](../scripts/lib/build_bundle.py)) : `python scripts/lib/build_bundle.py`.

#### 5.1.2 Tests unitaires (Vitest)

Locaux, rapides, sans réseau. Couvrent toute fonction pure / logique isolée (calculs, formatage, sérialisation/désérialisation, logique d'[`ObjetForum`](../js/class/framework/ObjetForum.js)) ainsi que ses cas limites et cas d'erreur.

#### 5.1.3 Tests d'analyse et d'intégration DOM (jsdom)

Locaux, rapides. Couvrent le parsing HTML/JSON et l'injection DOM à partir des réponses réelles capturées dans [`tests/.live-cache/`](../tests/.live-cache/) (dossier local gitignoré), sans maintenir de fixtures manuelles.

#### 5.1.4 Tests E2E (Playwright)

Parcourent Fourmizzz dans des navigateurs réels, sur l'ensemble des navigateurs supportés (desktop et smartphone) : chargement du socle, `userScripts`, [`browserAPI`](../js/browserAPI.js), `chrome.storage`, bridge RPC (`postMessage` ↔ [`background.js`](../js/background.js)), cache, et interactions complètes sur chaque page et boîte (navigation, clics, soumission de formulaires ; boîte du dock, boîte C+ [`BoiteComptePlus`](../js/class/autre/ComptePlus.js), boîte radar [`BoiteRadar`](../js/class/autre/Radar.js)). Les mutations sensibles ou non réversibles sont interceptées via `page.route()` pour valider leur payload avant blocage/simulation. Utilise un compte de test dédié avec session persistée (`storageState.json` gitignoré) ; les réponses reçues alimentent [`tests/.live-cache/`](../tests/.live-cache/), sur lequel il faut relancer les tests d'analyse/DOM ([5.1.3](#513-tests-danalyse-et-dintégration-dom-jsdom)) après chaque exécution.

#### 5.1.5 Procédure de test sur le forum (changement de format ou altération d'objets)

Lors des phases de test, dès qu'un test est susceptible d'altérer des objets sur le forum (changement de format de données, test de migration, création/modification/suppression expérimentale) :
1. Créez une nouvelle section sur le forum dédiée aux tests, dont le nom contient celui de la section originale à tester.
2. Enregistrez l'ID de cette nouvelle section dans l'utilitaire de configuration ([`js/class/boite/Parametres.js`](../js/class/boite/Parametres.js)) là où est attendu l'ID de la section de production afin qu'elle soit utilisée lors des tests sans impacter les données réelles.

### 5.2 Tests en mode développement (`DEV_MODE = true`)

En développement, l'extension est chargée depuis les sources locales (`DEV_MODE = true` dans [`js/background.js`](../js/background.js), voir [`documentation/installation.md`](installation.md#3-pour-les-développeurs--installation-depuis-les-sources)) : chaque rechargement de page (`F5`) recharge directement les fichiers listés dans [`bundle_sources.json`](../bundle_sources.json).

Tests exécutés (locaux, rapides, sans réseau) : **statiques et build** ([5.1.1](#511-tests-statiques-et-build)), **unitaires** ([5.1.2](#512-tests-unitaires-vitest)), **analyse et DOM** ([5.1.3](#513-tests-danalyse-et-dintégration-dom-jsdom)).

**Flux d'exécution recommandés :**
- **Post-implémentation :** après chaque implémentation, créez ou mettez à jour les tests des niveaux concernés, puis exécutez immédiatement les tests statiques et build, unitaires, et DOM créés ou modifiés, ainsi que la validation manuelle sur une section de test du forum ([5.1.5](#515-procédure-de-test-sur-le-forum-changement-de-format-ou-altération-dobjets)) si la fonctionnalité écrit sur Fourmizzz.
- **Avant commit :** Tests statiques et build → Tests unitaires → Tests d'analyse/DOM sur le dernier [`tests/.live-cache/`](../tests/.live-cache/) capturé.
- **Hygiène Git :** assurez-vous que `tests/.live-cache/`, `storageState.json` et les artefacts générés (`dist/`, `.doc_cache/`, `.doc_build/`, `doc/`) restent bien ignorés par Git ([`.gitignore`](../.gitignore)).

---

### 5.3 Tests de pré-déploiement (simulation production, `DEV_MODE = false`)

Avant toute release officielle, validez l'extension dans des conditions identiques à la production (`DEV_MODE = false`) à l'aide du script [`scripts/test_prod.py`](../scripts/test_prod.py) sur un dépôt secondaire de test (`Outiiil-test`), sans toucher à la branche `release`, aux tags ni aux releases du dépôt principal `Outiiil`.

Tests exécutés : **tous les tests dev** ([5.1.1](#511-tests-statiques-et-build) à [5.1.3](#513-tests-danalyse-et-dintégration-dom-jsdom)), puis **suite E2E complète** ([5.1.4](#514-tests-e2e-playwright)) sur l'ensemble des navigateurs supportés (desktop et smartphone).

#### 5.3.1 Prérequis

1. Disposez d'un dépôt GitHub secondaire sur votre compte (par défaut `Outiiil-test`) avec **GitHub Pages** activé sur sa branche `test`.
2. Assurez-vous que toutes vos modifications sont commitées (état Git propre) — sinon utilisez `--no-commit-check` uniquement pour des essais locaux ponctuels.
3. Vérifiez que les dépendances et les tests dev passent (`python scripts/install_deps.py --check` via [`scripts/install_deps.py`](../scripts/install_deps.py), tests statiques, unitaires et DOM), et que l'outil `gh` (GitHub CLI) est authentifié sur votre compte afin de détecter automatiquement le propriétaire cible (sinon précisez `--test-owner`) et de publier les releases de test.

#### 5.3.2 Configurer un dépôt de pré-déploiement

[`scripts/test_prod.py`](../scripts/test_prod.py) détermine le propriétaire du dépôt de test dans cet ordre : option `--test-owner`, puis compte GitHub authentifié via `gh` CLI (`gh api user`), puis repli sur le propriétaire du remote `origin`. Un contributeur peut donc **conserver son clone direct du dépôt principal (`origin = ArpegorPSGH/Outiiil`)** sans avoir à remplacer `origin` par un fork, et déployer directement vers son propre dépôt de test :

1. **Cloner le dépôt principal (ou conserver votre clone/fork actuel) :** aucun changement de remote `origin` n'est nécessaire (`origin` peut rester sur `https://github.com/ArpegorPSGH/Outiiil.git`).
2. **Authentifier Git et GitHub CLI :** vérifiez que `git push` et `gh` (`gh auth login`) sont authentifiés sur votre compte `<votre-compte>`. Grâce à `gh`, le script détecte automatiquement `<votre-compte>` sans option supplémentaire (sinon, passez `--test-owner <votre-compte>`).
3. **Créer le dépôt secondaire de test :** sous `<votre-compte>`, créez un dépôt GitHub nommé `Outiiil-test` par défaut (ou un autre nom passé via `--test-repo`). Gardez-le **public** si vous utilisez GitHub Free afin de pouvoir activer GitHub Pages et charger `dist/` sans authentification.
   - *Alternative sans second dépôt :* si vous avez déjà un fork `<votre-compte>/Outiiil`, vous pouvez réutiliser une branche `test` dédiée dessus avec `python scripts/test_prod.py --test-repo Outiiil --test-branch test`.
4. **Initialiser la branche de déploiement puis activer GitHub Pages :**
   - Lancez une première fois `python scripts/test_prod.py` (cf. [section 5.3.3](#533-lancement-de-scriptstest_prodpy)) : si la branche `test` (ou celle passée via `--test-branch`) n'existe pas encore sur `<votre-compte>/Outiiil-test`, le script la crée automatiquement en branche orpheline et y pousse `dist/`, `doc/` et `.nojekyll`.
   - Dans les paramètres GitHub du dépôt de test (*Settings → Pages → Build and deployment*), sélectionnez **Deploy from a branch**, choisissez la branche `test` et le dossier **`/ (root)`**, puis enregistrez.
   - Vérifiez l'accès public à `https://<votre-compte>.github.io/Outiiil-test/dist/version.json` et `https://<votre-compte>.github.io/Outiiil-test/doc/` (ou relancez `python scripts/test_prod.py --verify`).
5. **Comportement spécifique pour un contributeur :**
   - **Référence de comparaison :** [`test_prod.py`](../scripts/test_prod.py) évalue toujours les conditions de release par rapport au dépôt principal **`ArpegorPSGH/Outiiil`** (`UPSTREAM_REMOTE_URL` dans [`scripts/lib/release_common.py`](../scripts/lib/release_common.py)), en lecture seule : la détection de changement de socle, la comparaison de version et l'historique du dernier push `release` reflètent donc l'état réel de la production. Si le `source_commit` de `ArpegorPSGH/Outiiil` est absent localement, [`get_release_branch_push_info()`](../scripts/lib/release_common.py) tente d'abord de le récupérer depuis le dépôt de référence (`git fetch --no-tags <remote> <source_commit>`, sans modifier vos branches locales) ; uniquement en cas d'échec, le script bascule sur la comparaison depuis le dernier tag local.
   - **Constantes patchées automatiquement :** [`generate_zip_socle()`](../scripts/lib/release_common.py) patche `GITHUB_OWNER`, `DEV_MODE`, `BASE_UPDATE_URL`, `SOCLE_HASH`, `GITHUB_REPO`, `GITHUB_ZIP_PREFIX` et `DEPLOYED_BRANCH` avec le propriétaire cible résolu. La mise à jour du runtime, la documentation et les liens de release et de téléchargement du zip de test pointent donc bien vers `<votre-compte>/Outiiil-test`, sans modifier `SOCLE_HASH`.

#### 5.3.3 Lancement de [`scripts/test_prod.py`](../scripts/test_prod.py)

```bash
python scripts/test_prod.py --verify
```

Options disponibles :
- `--test-owner COMPTE` : propriétaire GitHub du dépôt de test (défaut : compte authentifié via `gh`, sinon propriétaire de `origin`).
- `--test-repo NOM` : nom du dépôt secondaire pour GitHub Pages (défaut : `Outiiil-test`).
- `--test-branch BRANCHE` : branche cible sur le dépôt secondaire (défaut : `test`).
- `--test-version VERSION` : force une version de test (sinon générée au format Chrome-valide `<version_manifest>.<sha_int>`).
- `--verify` : vérifie à distance la cohérence SHA-256 de `dist/` et la disponibilité minimale de la documentation déployée (attente propagation CDN, ~60 s max).
- `--no-commit-check` : ignore la vérification d'état Git propre.
- `--keep-dist` : conserve le dossier `dist/` local après exécution.

Le script exécute automatiquement :
1. La comparaison (informative, non bloquante) avec la **dernière release GitHub** et le **dernier push sur la branche `release`** du dépôt principal `Outiiil` (en l'absence de release ou de push existant sur `Outiiil`, la release de test et le push sont tous deux effectués).
2. Le build du runtime ([`build_bundle.py`](../scripts/lib/build_bundle.py)) avec la version de test et l'URL `https://<owner>.github.io/<test-repo>/dist/` pour le calcul de `socle_hash`, puis la vérification locale du hash SHA-256 de `dist/`.
3. La génération complète de la documentation ([`scripts/build_docs.py`](../scripts/build_docs.py) `--full`) pointant vers `https://<owner>.github.io/<test-repo>/doc/`.
4. La génération systématique de l'archive zip socle locale `Outiiil-test-<version_test>.zip` configurée avec `DEV_MODE = false`, `SOCLE_HASH` patché, `DEPLOYED_BRANCH = 'test'`, `GITHUB_OWNER = '<owner>'`, `GITHUB_REPO = '<test-repo>'`, `GITHUB_ZIP_PREFIX = 'Outiiil-test-'` et `BASE_UPDATE_URL` pointant vers le dépôt de test (l'archive est conservée à la racine pour installation manuelle).
5. Le déploiement (`push`) de `dist/` et `doc/` (avec `.nojekyll`) sur la branche `test` du dépôt secondaire, suivi de la vérification distante optionnelle (`--verify`).
6. La création du tag Git `<version_test>` et la publication de la Release GitHub sur le dépôt secondaire (`Outiiil-test`) avec `Outiiil-test-<version_test>.zip` en asset, si le socle a changé par rapport à la dernière release d'`Outiiil` (ou si aucune release n'existe encore sur `Outiiil`). Sinon, le tag et la release de test sont sautés tout en conservant le zip local.
7. Le nettoyage local de `dist/` (sauf `--keep-dist`) et un rapport informatif (non bloquant) des conditions spéciales de release.

#### 5.3.4 Validation navigateur et suite E2E avant release

1. **Test manuel du socle de pré-déploiement :** extrayez `Outiiil-test-<version_test>.zip` et chargez-le dans les navigateurs supportés (voir [`documentation/installation.md`](installation.md)). Si un ancien socle était installé, supprimez/désactivez-le puis, sous Chromium, **désactivez puis réactivez** l'autorisation *Scripts utilisateurs* (cf. [`documentation/installation.md`](installation.md#étape-4--désactiver-puis-réactiver-les-scripts-utilisateurs)).
2. **Suite E2E automatisée :** exécutez la suite E2E Playwright ([5.1.4](#514-tests-e2e-playwright)) sur l'ensemble des navigateurs supportés, puis relancez les tests d'analyse/DOM ([5.1.3](#513-tests-danalyse-et-dintégration-dom-jsdom)) sur le [`tests/.live-cache/`](../tests/.live-cache/) fraîchement capturé avant de procéder à la release.

---

### 5.4 Effectuer une release ([`scripts/release.py`](../scripts/release.py))

> ⚠️ **Ne lancez [`scripts/release.py`](../scripts/release.py) qu'après validation complète en pré-déploiement**

#### 5.4.1 Prérequis

1. Toutes les vérifications dev et pré-déploiement ([`test_prod.py`](../scripts/test_prod.py), tests statiques/unitaires/DOM et suite E2E) sont vertes.
2. La documentation ([`documentation/`](../documentation/) et les commentaires JSDoc) est à jour pour les évolutions livrées.
3. La version cible dans [`manifest.json`](../manifest.json) a été incrémentée si nécessaire et **toutes les modifications sont commitées** sur votre branche de travail (`dev`) : le répertoire Git doit être propre (`dist/`, `.doc_cache/`, `.doc_build/` et `doc/` sont ignorés par la vérification).
4. Les dépendances doc/build sont installées (`python scripts/install_deps.py --check`) et l'outil `gh` (GitHub CLI) est authentifié si le socle a changé.

#### 5.4.2 Déroulement de `python scripts/release.py`

1. **Contrôle initial :** vérifie que Git est propre et lit la version cible dans [`manifest.json`](../manifest.json).
2. **Vérification des conditions spéciales :** compare le socle local au zip de la dernière release GitHub et contrôle l'historique depuis le dernier push sur `release` (`source_commit` dans `dist/version.json` sur `origin/release`, récupéré si besoin via `git fetch --no-tags` depuis le dépôt de référence, avec repli sur le dernier tag local en cas d'échec). En l'absence de release ou de push existant, la release et le push sont effectués. Une confirmation interactive `[y/N]` est demandée si :
   - le **socle** ([`manifest.json`](../manifest.json), [`js/background.js`](../js/background.js), [`js/bridge.js`](../js/bridge.js), icônes — hors numéro de version et constantes serveur) a changé ou s'il n'existe encore aucune release GitHub ;
   - la version de [`manifest.json`](../manifest.json) est identique ou inférieure à la dernière release GitHub ou au dernier push sur `release` ;
   - aucun fichier (ou uniquement [`manifest.json`](../manifest.json)) n'a été modifié depuis le dernier push sur `release`.
3. **Build & vérification locale :** génère `dist/` via [`build_bundle.py`](../scripts/lib/build_bundle.py), vérifie le SHA-256 local de `dist/`, puis génère la documentation complète ([`scripts/build_docs.py`](../scripts/build_docs.py) `--full`).
4. **Archive socle (conditionnelle) :** si le socle a changé ou s'il n'existe encore aucune release GitHub, génère `Outiiil-v<version>.zip` (`DEV_MODE = false`, `SOCLE_HASH` patché, `BASE_UPDATE_URL` prod). Sinon, aucune archive zip, aucun tag Git et aucune release GitHub ne sont créés : seul le runtime/doc est mis à jour.
5. **Déploiement sur `release` :** déploie `dist/` et `doc/` (avec `.nojekyll`) sur la branche distante `release`, puis vérifie la cohérence SHA-256 du runtime distant et la disponibilité de la documentation en ligne (`verify_deployment` et `verify_doc_deployment`).
6. **Tag Git & Release GitHub (si le socle a changé ou s'il n'existe encore aucune release GitHub) :** crée/met à jour le tag `<version>` sur `release` et publie la Release GitHub ([`https://github.com/ArpegorPSGH/Outiiil/releases`](https://github.com/ArpegorPSGH/Outiiil/releases)) avec `Outiiil-v<version>.zip` via `gh release create` (ou invite à la publier manuellement si `gh` est absent).
7. **Nettoyage :** supprime `dist/` local, `Outiiil-v<version>.zip` et les éventuels artefacts `Outiiil-test-*` restants ; votre dépôt local reste sur sa branche d'origine (`dev`).

#### 5.4.3 Rollback d'une release ([`scripts/rollback.py`](../scripts/rollback.py))

En cas de régression critique détectée après publication, exécutez depuis une branche autre que `release` (avec un dépôt Git propre) :

```bash
python scripts/rollback.py [--dry-run] [--branch release]
```

- Utilisez `--dry-run` pour simuler l'opération sans rien modifier.
- En exécution réelle, le script lit la version courante sur `origin/release`, supprime la Release GitHub et le tag Git associés, puis réinitialise la branche `release` sur le commit précédent (`HEAD~1`) par `git push --force`.
- Le coordinateur de mise à jour ([`js/background.js`](../js/background.js)) des utilisateurs détecte automatiquement le changement de version/hash au prochain contrôle et réinstalle le runtime précédent.

---

## 6. Points de fragilité connus

- **Dépendances d'objets non déclarées :** Si un [`ObjetForum`](../js/class/framework/ObjetForum.js) est utilisé dans un autre [`ObjetForum`](../js/class/framework/ObjetForum.js) sans être déclaré dans `classeObjetsForumContenus` et sans être détecté par [`FonctionnaliteAlliance`](../js/class/framework/FonctionnaliteAlliance.js) (`objetsDependants`), la vérification de version ([`ObjetForum`](../js/class/framework/ObjetForum.js)`.verifierVersionSuffisante()`) ne le couvrira pas automatiquement.
