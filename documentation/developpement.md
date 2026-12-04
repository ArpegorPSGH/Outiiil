# Développement et maintenance

Ce document fournit les instructions et bonnes pratiques pour étendre et maintenir l'extension (ajout de pages, fonctionnalités, objets, paramètres, attributs, boîtes, gestionnaires et sections, modification de formats, gestion des versions logiques, listes de paramètres, vérifications de robustesse et conventions techniques).

L'extension est destinée à être déployée et testée sur les plateformes suivantes : Windows, macOS, Linux, Android et iPhone.

Pour comprendre l'architecture interne, référez-vous à `documentation/fonctionnement.md`.

---

## 0. Règle impérative : maintien de la documentation

Toute évolution du code doit s'accompagner du maintien à jour de **l'ensemble des fichiers du dossier `documentation/`** ainsi que des **commentaires JSDoc dans les sources JS** :
- **`documentation/developpement.md`** : Mettre à jour dès qu'une API du framework, une convention, une procédure d'ajout, un script de build/release ou une bonne pratique évolue.
- **`documentation/fonctionnement.md`** : Mettre à jour si l'architecture interne, les mécanismes de stockage/synchronisation ou les workflows techniques changent.
- **`documentation/utilisation.md`** : Mettre à jour dès qu'une fonctionnalité visible par l'utilisateur est ajoutée, modifiée ou supprimée.
- **`documentation/installation.md`** : Mettre à jour si la procédure d'installation/mise à jour, les permissions ou la compatibilité navigateur changent.
- **Commentaires JSDoc des sources (`js/`) :** Créer et maintenir à jour la description et la signature JSDoc de **toutes** les classes, méthodes, fonctions (paramètres d'entrée inclus), propriétés (statiques et d'instance), ainsi que des variables et constantes globales ou de niveau module (voir section 4.3). Le code doit par ailleurs être **extensivement commenté** (commentaires inline expliquant le *quoi* à haut niveau de chaque bloc et le *pourquoi* des logiques non triviales ; voir section 4.4).

> **Rappel `bundle_sources.json` :** Les guides manuels ci-dessus sont listés dans la clé `"docs"` de `bundle_sources.json`. Tout ajout ou renommage de ceux-ci doit y être reporté pour qu'il soit intégré au bundle et visible dans `BoiteDocumentation`. La documentation technique auto-générée (référence API, diagrammes de classes et diagrammes de flux) n'est **pas** embarquée dans `dist/runtime.js` ni dans `BoiteDocumentation`.

### Documentation technique auto-générée (API et diagrammes)

- **Version en ligne (dernière release) :** [__DOC_BASE_URL__](__DOC_BASE_URL__)
  > **Attention (décalage de version) :** La documentation en ligne correspond à la dernière release publiée sur la branche `release`. Elle peut donc présenter un décalage par rapport à la branche `dev` ou si votre copie locale n'est pas à jour.
- **Consultation et build en local (`dev`) :**
  1. Installez et vérifiez les dépendances du projet une seule fois : `python scripts/install_deps.py` (installe `requirements-doc.txt` — `mkdocs`, `mkdocs-material` — et vérifie/installe automatiquement `node`, `git` et `gh` si absents ; utilisez `--check` pour vérifier sans installer, `--upgrade` pour mettre à jour ou `--no-gh` pour ignorer `gh`).
  2. Double-cliquez sur `ouvrir_doc.bat` à la racine du dépôt (ou exécutez `python scripts/serve_doc.py`) pour générer la documentation de façon incrémentale puis l'ouvrir automatiquement dans votre navigateur.
  3. Pour générer uniquement le site sans serveur : `python scripts/build_docs.py` (options : `--full` pour forcer un rebuild complet, `--max-depth N` pour ajuster la profondeur des diagrammes de flux, `--clean` pour purger le cache, `--output DIR` pour choisir le dossier cible).
- **Pré-déploiement (`test_prod.py`) :** `python scripts/test_prod.py [--verify]` compile également la documentation complète (`scripts/build_docs.py --full`) et la déploie dans `doc/` (avec `.nojekyll`) à côté de `dist/` sur le dépôt de test (ex. `https://<owner>.github.io/Outiiil-test/doc/`) afin de valider la documentation en conditions réelles avant toute release. Avec `--verify`, le script contrôle aussi la disponibilité et le rendu minimal de la documentation distante.
- **Déploiement en release :** `python scripts/release.py` lance automatiquement un build complet (`scripts/build_docs.py --full`) et déploie le site généré dans `doc/` (avec `.nojekyll`) à côté de `dist/` sur la branche `release`. Aucun artefact généré (`.doc_cache/`, `.doc_build/`, `doc/`) n'est suivi dans Git sur `dev`.

---

## 1. Ajout de nouveaux éléments

> **Prérequis commun :** Tout nouveau fichier `.js` ou `.css` créé doit être ajouté à la liste correspondante (`"js"` ou `"css"`) dans `bundle_sources.json` (dans le bon ordre de chargement), sans quoi il ne sera ni chargé en mode dev ni inclus dans `dist/runtime.js` / `dist/runtime.css`.
>
> **Règle générale sur les propriétés statiques :** De manière générale, toute propriété statique dont la valeur par défaut dans la classe mère (ou une classe ascendante) est non `null` n'est pas obligatoire dans la classe fille ; ne la surchargez que si vous souhaitez en modifier le comportement.

### 1.1 Ajouter une page (`Page`)

1. Créez une classe dans `js/class/page/` héritant directement de `Page`.
2. Déclarez la propriété statique `URIs` (chaîne, objet `{ href, search }`, ou tableau de critères) pour identifier les URL Fourmizzz ciblées.
3. Déclarez la liste statique unifiée `static FONCTIONNALITES = [...]` contenant, dans l'ordre souhaité d'exécution :
   - les classes héritant de `FonctionnaliteAlliance` ;
   - les références aux méthodes de fonctionnalités locales de la page (`this.maMethodeLocale` ou `MaPage.prototype.maMethodeLocale`).
4. Enregistrez la classe dans l'objet global via `Utils.register(class MaPage extends Page { ... });`.
5. Ajoutez le fichier dans `bundle_sources.json`.

### 1.2 Ajouter une fonctionnalité locale (sans données forum)

1. Implémentez la logique dans une méthode de la classe `Page` concernée.
2. Ajoutez cette méthode à la liste statique `FONCTIONNALITES` de cette classe `Page`.

### 1.3 Ajouter une fonctionnalité d'alliance (`FonctionnaliteAlliance`)

1. Créez une classe dans `js/class/fonctionnalite/<nom_page>/` héritant directement de `FonctionnaliteAlliance`.
2. Enregistrez-la avec `Utils.register(...)`.
3. Configurez les propriétés statiques :
   - `static ABREVIATIONS_HISTORY = ['...'];` *(obligatoire)* : historique des abréviations de la fonctionnalité (utilisé par `GestionnaireDroits`).
   - `static NIVEAU_DROIT_OUTIIIL_REQUIS = 'R';` *(optionnel)* : niveau de droit Outiiil requis (ex. `'R'`, `'A'`, etc.).
   - `static NIVEAU_DROIT_FOURMIZZZ_REQUIS = "Administrer l'alliance";` *(optionnel)* : clé de permission Fourmizzz requise (ex. `"Administrer l'alliance"`, `'Administrer le forum'`, `'Voir les forums cachés'`, etc.). `verifierDroits()` vérifie si l'utilisateur possède l'un ou l'autre de ces droits.
   - `static VERIFICATION_MEMBRE_REQUIS = true;` *(optionnel)* : impose la vérification d'appartenance à l'alliance.
4. Implémentez le point d'entrée de la fonctionnalité (le `run` ne doit contenir que les opérations séquentielles au chargement de la page ; le reste doit être lancé dans des fonctions `async` non `await`-ées).
5. Ajoutez la classe à la liste statique `FONCTIONNALITES` de la classe `Page` correspondante.
6. Ajoutez le fichier dans `bundle_sources.json`.

### 1.4 Ajouter un objet (`ObjetForum`)

1. Créez une classe dans `js/class/objet/` héritant directement de `ObjetForum`, enregistrée via `Utils.register(...)`.
2. Définissez ses propriétés statiques :
   - `static VERSION_LOGIQUE = '1.0';` *(obligatoire)* : version de la logique métier de l'objet.
   - `static LOCATION_HISTORY = [{ section: '...', visibilite: 'restreint', lieu: 'titre' }];` *(obligatoire)* : historique des lieux de stockage (`visibilite` : `'caché'`, `'restreint'` ou `'visible'` ; `lieu` : `'titre'` ou `'message'`).
   - `static PARAMETRES_OBJET = [[Param1, Param2, ...]];` *(obligatoire)* : liste des listes de classes de paramètres par version de l'objet (voir section 2.3).
   - `static ATTRIBUTS_OBJET = [Attr1, ...];` *(optionnel, défaut `[]`)* : liste des classes d'attributs utilisées par l'objet.
   - `static classeObjetsForumContenus = SousObjet;` *(si applicable)* : classe des sous-objets `ObjetForum` contenus (stockés en messages dans son sujet).
   - `static COLONNES_DEFAUT = ['...'];` *(optionnel, par défaut toutes)* : colonnes affichées par défaut par `afficherEntete()` et `afficherCorps()`.
   - `static SEPARATEUR_PARAMETRES = '\n';` *(optionnel, défaut `' '`)* : séparateur purement cosmétique entre paramètres lors de la sérialisation.
3. **Auteur et date :** Chaque objet doit posséder des paramètres définissant son auteur et sa date, sauf s'ils sont déjà déductibles du contexte (ex. un recensement dont l'auteur est le joueur qui le contient).
4. Ajoutez le fichier dans `bundle_sources.json`.

### 1.5 Ajouter un paramètre (`ParametreObjetForum`)

1. Créez une classe dans `js/class/parametre/<nom_objet>/` héritant directement de `ParametreObjetForum`, enregistrée via `Utils.register(...)`.
2. Définissez ses propriétés statiques :
   - `static VERSION_LOGIQUE = '1.0';` *(obligatoire)* : version logique du paramètre.
   - `static FORMAT_HISTORY = [{ nom: 'NomDuParam', format: '(nom): (valeur) |' }];` *(obligatoire)* : historique des formats (chaque élément contient `nom` et `format`, qui est une chaîne contenant `(nom)` et `(valeur)`, le reste étant libre).
   - `static NOM_APPEL = ['...'];` *(optionnel, défaut `[]`, hérité de `DonneeValidable`)* : historique d'alias pour `objet.lire('...')` / `objet.ecrire(...)`.
   - `static NOM_AFFICHAGE = ['...'];` *(optionnel, défaut `[]`, hérité de `DonneeValidable`)* : historique des noms affichés en en-tête de tableau, le dernier étant l'actuel.
   - `static STRING_RESTRICTION = null;` *(optionnel, hérité de `DonneeValidable`)* : chaîne affichée si l'accès est restreint (si `null`, aucune restriction).
   - `static FORMAT_AFFICHAGE = FORMAT_DATE_DEFAUT;` *(optionnel, hérité de `DonneeValidable`)* : format d'affichage personnalisé pour les dates `moment` (par défaut `FORMAT_DATE_DEFAUT`, défini dans `js/constants.js`).
   - `static FORMAT_ENREGISTREMENT = null;` *(optionnel)* : format d'enregistrement personnalisé pour les `moment` (si `null`, `toISOString()` est utilisé).
   - **Propriétés d'affichage et de typage héritées de `DonneeValidable` (optionnelles) :**
     - `static VISIBLE_PAR_DEFAUT = true;` : indique si la colonne est visible par défaut dans les tableaux DataTables.
     - `static SORTABLE_PAR_DEFAUT = true;` : indique si la colonne est triable par défaut dans les tableaux.
     - `static TYPE_AFFICHAGE = null;` : type de donnée pour le tri et le rendu DataTables (ex. `'quantite-grade'`, `'time-unformat'`, `'moment-D MMM YYYY'`).
     - `static TYPE_LIEN = null;` : type de lien automatique appliqué lors de l'affichage (`'joueur'` ou `'alliance'`, sinon `null`).
     - `static ENUM = null;` : mapping (`Object` ou `Array`) utilisé par `formaterValeur()` pour traduire les valeurs ou indices en libellés lisibles.
3. **Valeur par défaut et types autorisés :**
   - Initialisez la valeur par défaut directement dans la déclaration de la classe fille (ex. `valeur = 0;`).
   - Un paramètre ne peut contenir que des listes, des dictionnaires ou des types primitifs (nombre, chaîne, booléen), quel que soit le niveau d'imbrication.
   - En cas d'utilisation d'une classe personnalisée comme valeur de paramètre, celle-ci doit obligatoirement implémenter la sérialisation.
4. Déclarez la classe de paramètre dans `ObjetForum.PARAMETRES_OBJET` et ajoutez le fichier dans `bundle_sources.json`.

### 1.6 Ajouter un attribut (`AttributObjet`)

1. Créez une classe dans `js/class/attribut/<nom_objet>/` héritant directement de `AttributObjet`, enregistrée via `Utils.register(...)`.
2. Définissez ses propriétés statiques :
   - `static NOM_AFFICHAGE = ['Nom affiché'];` *(hérité de `DonneeValidable`)* : historique des noms d'en-tête (le dernier élément est le nom actuel).
   - `static NOM_APPEL = ['...'];` *(optionnel, défaut `[]`, hérité de `DonneeValidable`)* : historique d'alias pour `objet.lire('...')` / `objet.ecrire(...)`.
   - `static STRING_RESTRICTION = 'Restreint';` *(optionnel, hérité de `DonneeValidable`)* : chaîne affichée si l'accès est restreint.
   - `static EST_INCLUS_DANS_EMPREINTE = true;` *(optionnel)* : indique si l'attribut participe à la prise d'empreinte de `onActionSecurisee`.
   - `static FORMAT_AFFICHAGE = FORMAT_DATE_DEFAUT;`, `VISIBLE_PAR_DEFAUT`, `SORTABLE_PAR_DEFAUT`, `TYPE_AFFICHAGE`, `TYPE_LIEN`, `ENUM` *(optionnels, hérités de `DonneeValidable`, mêmes rôles que pour `ParametreObjetForum`)*.
3. **Attribut statique vs calculé :**
   - **Statique :** initialisez la valeur par défaut dans `valeur`. Un attribut peut contenir n'importe quel type de données (y compris des instances de classes ou objets complexes).
   - **Calculé :** surchargez `async calculerValeur(peutVoirDonneesRestreintes)`. Utilisez `await this.objetParent.lire([...], peutVoirDonneesRestreintes)` pour accéder aux paramètres et attributs nécessaires au calcul. Le wrapper interne `#invoquerCalculSecurise` retourne :
     - la valeur calculée si tout réussit ;
     - la chaîne de restriction (`'Restreint'` ou `STRING_RESTRICTION`) si une dépendance lève `ErreurRestriction` ;
     - `'<i>Incalculable</i>'` si le résultat est `NaN`, `null` ou `undefined`.
4. **Raccourcis de lecture sur `ObjetForum.lire(noms)` :** En plus des noms individuels, `ObjetForum.lire()` accepte les mots-clés suivants :
   - `null`, `'tout'` ou `'tous'` : retourne tous les paramètres (dernière version) et tous les attributs ;
   - `'parametres'` : retourne uniquement les paramètres ;
   - `'attributs'` : retourne uniquement tous les attributs ;
   - `'attributs_calculés'` : retourne uniquement les attributs calculés ;
   - `'attributs_non_calculés'` : retourne uniquement les attributs statiques (non calculés).
5. Déclarez la classe d'attribut dans `ObjetForum.ATTRIBUTS_OBJET` et ajoutez le fichier dans `bundle_sources.json`.

### 1.7 Ajouter une section

La déclaration d'une nouvelle section ne nécessite aucune création manuelle dans le code : il suffit de la déclarer dans `ObjetForum.LOCATION_HISTORY`.
- Au démarrage, `initialiserFrameworkGlobal()` (`js/main.js`) collecte automatiquement toutes les sections depuis `LOCATION_HISTORY` des `ObjetForum`, et les enregistre dans `window.sectionsRequises`.
- Sur la page Forum, `AdministrerForum` crée les sections manquantes à partir de `sectionsRequises`.
- `GestionnaireSections` extrait ensuite les IDs depuis le DOM, vérifie/corrige les visibilités (pour les administrateurs) et synchronise les IDs entre membres.

### 1.8 Ajouter une boîte (`Boite`) ou un gestionnaire

- **Boîte (`Boite`) :** Créez une classe dans `js/class/boite/` héritant directement de `Boite`, enregistrez-la avec `Utils.register(...)` et ajoutez-la dans `bundle_sources.json`.
- **Gestionnaire :** Tout nouveau gestionnaire doit hériter d'`ObjetForum`, déclarer sa section dans `LOCATION_HISTORY`, être instancié dans `initialiserFrameworkGlobal()` (`js/main.js`), et être ajouté dans `bundle_sources.json`.

### 1.9 Intégrer une nouvelle boîte (dock + page)

Une boîte peut être ouverte depuis le **dock** (barre d'outils globale, présente sur toutes les pages) ou depuis une **page** (bouton ou action spécifique à une page). Suivez les étapes ci-dessous.

#### Étapes communes

1. Créez la classe dans `js/class/boite/` héritant directement de `Boite`, enregistrée via `Utils.register(...)`.
2. Appelez `super(id, titre, contenuHtml)` dans le constructeur avec un `id` DOM unique (préfixe `o_boite<Nom>`), un titre lisible et le HTML racine de la boîte (structure `.o_tabs` si la boîte comporte des onglets).
3. Surchargez `async afficher()` : appelez d'abord `await super.afficher()`, qui retourne `true` uniquement à la **première** création de la boîte dans le DOM. Placez dans le bloc `if (await super.afficher()) { ... }` l'initialisation des onglets, des composants DataTables, des styles (`css()`) et des événements (`event()`), afin que cette initialisation ne s'exécute qu'une seule fois.
4. Surchargez `css()` (appelez `super.css()` puis appliquez les styles propres à la boîte) et, si nécessaire, `event()` (appelez `super.event()` pour conserver la fermeture via `.o_close`).
5. Ajoutez le fichier dans `bundle_sources.json` (clé `"js"`, dans l'ordre de chargement, après `Boite.js` et `Dock.js`).

#### Intégration au dock (barre d'outils globale)

1. Dans `js/class/framework/Dock.js` :
   - ajoutez un `<div id="o_toolbarItemN" class="o_toolbarItem" title="…"><span id="o_item<Nom>"/></div>` dans `this._html` (numérotation `N` incrémentale) ;
   - instanciez la boîte dans le constructeur : `this._boite<Nom> = new Boite<Nom>();` ;
   - ajoutez un `case "o_item<Nom>": await this._boite<Nom>.afficher(); break;` dans le `switch` du listener `.o_toolbarItem.click(...)`.
2. Le dock est instancié automatiquement par `initialiserFrameworkGlobal()` (`js/main.js`) via `new Dock().afficher()`. Si la boîte doit être affichée d'emblée (sans clic), instanciez-la et appelez `await …afficher()` dans `initialiserFrameworkGlobal()` (comme `BoiteComptePlus` et `BoiteRadar`).

#### Intégration à une page

1. Ajoutez un bouton Déclencheur dans le HTML / le rendu de la `Page` concernée (ou une méthode de `FONCTIONNALITES`).
2. Liez le clic via `onActionSecurisee` (voir section 3) ou un listener dédié, puis appelez `await maBoite.afficher()`.
3. Conservez une référence à l'instance (propriété d'instance de la page ou variable globale `window.maBoite`) si d'autres actions doivent y accéder.

### 1.10 Documenter tout nouveau mécanisme du framework

Tout ajout d'un **nouveau mécanisme** dans le framework (nouveau type de classe, nouvelle API de `ObjetForum`, nouveau hook, nouveau cycle de vie, nouvelle propriété statique de configuration, etc.) doit s'accompagner de la **documentation de son utilisation et de son extension**, au même titre que les procédures d'ajout de sections/pages/fonctionnalités/objets/paramètres/attributs/boîtes ci-dessus :

- décrivez le rôle du mécanisme et son point d'entrée ;
- documentez comment l'**utiliser** (exemple minimal) et comment l'**étendre/surcharger** dans les classes filles ;
- précisez les propriétés statiques de configuration associées (nom, type, valeur par défaut, caractère obligatoire ou optionnel) ;
- mettez à jour la section correspondante de `documentation/developpement.md` et `documentation/fonctionnement.md` et, si le mécanisme est visible côté utilisateur, de `documentation/utilisation.md`.

---

## 2. Modification de format, version logique et liste des paramètres

### 2.1 Modification d'un format de données

#### Règles d'historique et d'ancres uniques
- **Ancre de paramètre :** Le premier élément de `ParametreObjetForum.FORMAT_HISTORY` sert d'ancre unique. Deux classes de paramètres ne doivent jamais partager la même ancre.
- **Ancres d'objet :** Le premier élément de `ObjetForum.LOCATION_HISTORY` et le premier set de `ObjetForum.PARAMETRES_OBJET` servent d'ancres uniques. Deux classes d'objets ne doivent jamais partager les mêmes ancres.
- **Évolution :**
  - Lors d'un changement de nom ou de format d'un paramètre, ajoutez un nouvel objet `{ nom: '...', format: '...' }` à la fin de `FORMAT_HISTORY` (ne modifiez jamais l'existant).
  - Lors d'un changement de lieu d'enregistrement d'un objet, ajoutez la nouvelle entrée à la fin de `LOCATION_HISTORY`.
  - Lors d'un changement des paramètres d'un objet, ajoutez un nouveau tableau de classes de paramètres à la fin de `PARAMETRES_OBJET`.
  - Ne réutilisez jamais un `ParametreObjetForum` existant si sa signification change : créez-en un nouveau.
  - Les modifications de logique générique de format (parsing/template) ne doivent être effectuées que dans `ParametreObjetForum`, jamais dans les classes filles.

#### Migration d'un paramètre : `_migrerValeur(valeurChargee)`
- **Objectif :** Convertir une valeur de paramètre chargée depuis le forum d'un ancien format ou d'une ancienne valeur vers le format et la valeur actuels attendus par la classe fille.
- **Utilisation :** Cette méthode est appelée par `ParametreObjetForum.chargerDepuisString()` juste après le parsing initial de la valeur. Elle doit être surchargée dans les classes filles lorsque le format interne (type de contenant) ou la signification de la valeur du paramètre change.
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
- **Utilisation :** Cette méthode est appelée par `ObjetForum.chargerDepuisString()` après que les paramètres de l'objet ont été chargés depuis une chaîne. Elle permet de calculer et de peupler les paramètres des versions récentes à partir des données d'une version plus ancienne.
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

#### Procédure de test sur le forum (changement de format ou altération d'objets)
Lors des phases de test, dès qu'un test est susceptible d'altérer des objets sur le forum (changement de format de données, test de migration, création/modification/suppression expérimentale) :
1. Créez une nouvelle section sur le forum dédiée aux tests, dont le nom contient celui de la section originale à tester.
2. Enregistrez l'ID de cette nouvelle section dans l'utilitaire de configuration là où est attendu l'ID de la section de production afin qu'elle soit utilisée lors des tests sans impacter les données réelles.

### 2.2 Modification d'une version logique (`VERSION_LOGIQUE`)

Incrémentez la propriété statique `VERSION_LOGIQUE` dès que la logique de fonctionnement change suffisamment pour ne plus être compatible avec la logique précédente :
- **Sur un `ObjetForum` :** lorsque, dans des conditions identiques, les paramètres ne sont plus censés prendre la même valeur.
- **Sur un `ParametreObjetForum` :** lorsque une même valeur brute est traitée différemment (changement de format interne, de type de contenant ou de sémantique).

### 2.3 Liste des paramètres (`PARAMETRES_OBJET`) et accès

- `ObjetForum.PARAMETRES_OBJET` est un tableau de tableaux : chaque sous-tableau définit l'ensemble exact des `ParametreObjetForum` pour une version de structure de l'objet (`v0`, `v1`, etc.).
- L'ordre des paramètres dans un sous-tableau détermine l'ordre d'enregistrement sur le forum.
- **Accès obligatoire via `lire()` et `ecrire()` :** Utilisez toujours `objet.lire(...)` et `objet.ecrire(...)` (qui délèguent à `ParametreObjetForum.lire()` / `ecrire()` avec gestion des verrous et validation par `checkValeur`). N'accédez jamais directement à la propriété `valeur` d'un paramètre.

---

## 3. Vérification de robustesse

Pour garantir la robustesse de toute nouvelle fonctionnalité :

- **Imprécision temporelle :** Chaque fonctionnalité manipulant des dates d'arrivée (convois, attaques, chasses) doit tolérer une imprécision d'au moins **1 seconde**.
- **Sécurisation des boutons d'écriture (`onActionSecurisee`) :** Utilisez systématiquement le plugin jQuery `$(el).onActionSecurisee(evenement, this, callback)` pour tout bouton ou lien déclenchant des modifications sur le forum. Pour les actions complexes ne reposant pas exclusivement sur des `ObjetForum`, assurez-vous manuellement que les informations clés n'ont pas changé.
  - *Note :* L'analyse AST détecte les dépendances `chargerObjetsForum` dans la classe actuelle et sa classe parente. `onActionSecurisee` appelle déjà `executerTransaction` en interne ; il est donc inutile d'appeler `executerTransaction` dans le callback.
- **Actualisation des données :**
  - Pour un `ObjetForum` : utilisez `objet.rafraichir()` (et surchargez `completerRafraichissement()` pour charger des attributs supplémentaires hors paramètres/sous-objets, sans avoir à gérer manuellement la protection des `donneesInitiales`).
  - Fournissez en `options.donneesInitiales` uniquement les données fiables déjà connues, car elles priment automatiquement sur les chargements automatiques. Pour une mise à jour manuelle devant écraser ces valeurs initiales (ex. bouton d'actualisation), utilisez `ecrire(nom, val, true)` ou `chargerDonneesMembre(true)`.
  - Pour `Joueur` : privilégiez le mode par défaut (export public) afin d'éviter les rafales de requêtes AJAX (pouvant être bloquées par le serveur), et ne passez `{ utiliserExport: false }` (directement ou via le 3e argument `optionsInstance` de `chargerObjetsForum()`) que lorsqu'un profil temps réel via `Membre.php` est nécessaire.
  - Pour des données Fourmizzz classiques : envoyez des requêtes AJAX pour récupérer le contenu actualisé sans rechargement visuel de la page.
- **Création/modification/suppression couplée à Fourmizzz :** Pour toute création, modification ou suppression d'objet forum consécutive à une action Fourmizzz, stockez l'opération dans le `localStorage`, attendez le rechargement pour vérifier que l'action Fourmizzz a bien eu lieu avant de l'effectuer sur le forum, et en cas d'erreur, annulez l'action Fourmizzz (via le mécanisme de rollback de `Transaction`).
- **Limites de caractères à l'enregistrement :** `ObjetForum.enregistrerSurForum()` estime la taille échappée via `Utils.estimerTailleEchappee(contenuFinal)` et lève une erreur en cas de dépassement des constantes de `js/constants.js` :
  - **Titre de sujet (`lieu === 'titre'`) :** `TITLE_MAX_LENGTH` = **255** caractères échappés maximum.
  - **Message (`lieu === 'message'`) :** `MESSAGE_MAX_LENGTH` = **65535** caractères échappés maximum.
- **Transactions (`executerTransaction`) :**
  - Déclarez les transactions uniquement au niveau des `FonctionnaliteAlliance` et des `Boite` appelées par ces fonctionnalités.
  - Restreignez le périmètre de la transaction au plus près des écritures forum (ne pas englober de calculs longs ou requêtes préalables).
  - N'incluez **aucune** interaction utilisateur (formulaire, confirmation, clic) à l'intérieur d'une transaction.
- **Tolérance aux écritures partielles :** `ObjetForum.enregistrerSurForum()` écrit l'objet parent et ses `objetsForumContenus` séquentiellement (atomicité applicative uniquement, non garantie par le forum) ; en cas d'erreur réseau ou de déconnexion intermédiaire, l'objet parent peut être mis à jour sans ses enfants. `chargerDepuisString()` et `chargerObjetsForumContenus()` doivent donc être conçus pour rester robustes face à des données partiellement écrites sur le forum.
- **Chargement paresseux des sous-objets :** Ne chargez `ObjetForum.objetsForumContenus` (`chargerContenus = true`) que lorsque nécessaire afin de réduire la latence.

---

## 4. Bonnes pratiques de développement

### 4.1 Organisation des fichiers (`js/class/`)
- `framework/` : Classes mères du framework (`Page`, `FonctionnaliteAlliance`, `ObjetForum`, `ParametreObjetForum`, `AttributObjet`, `DonneeValidable`, `Boite`, `Dock`, `Transaction`, `ActionSecurisee`, `AccesForum`, `Utils`, `Logger`, `ErreurRestriction`) et gestionnaires (`GestionnaireDroits`, `GestionnaireSections`, `GestionnaireVersions`).
- `page/` : Classes héritant de `Page`.
- `fonctionnalite/<page>/` : Classes héritant de `FonctionnaliteAlliance`.
- `objet/` : Classes héritant de `ObjetForum`.
- `parametre/<objet>/` : Classes héritant de `ParametreObjetForum`.
- `attribut/<objet>/` : Classes héritant de `AttributObjet`.
- `boite/` : Classes héritant de `Boite`.
- `autre/` : Autres classes utilitaires ou métier.

### 4.2 Conventions de code, architecture et maintenance technique
- **Héritage direct :** Les classes de paramètres, objets, fonctionnalités, pages et boîtes doivent hériter directement de leur classe mère respective (`ParametreObjetForum`, `ObjetForum`, `FonctionnaliteAlliance`, `Page`, `Boite`).
- **Enregistrement global :** Toutes les classes sans exception doivent être déclarées via `Utils.register(class NomClasse ...)`. Cela permet au `Logger` d'identifier les classes, tracer les instances et ignorer les membres privés lors de l'instrumentation/sérialisation.
- **Limitation des logs :** Limitez les ajouts de logs à l'essentiel, et uniquement pour les informations qui ne sont pas déjà couvertes par les logs automatiques du framework (entrée et sortie de fonctions).
- **Visibilité et encapsulation :** Le projet distingue trois niveaux de visibilité (`private`, `protected`, `public`), détaillés à la section 4.4.
  - **Privé (`#` + `@private`) :** dans les classes filles, passez en privé (`#nomMethode`) toutes les méthodes internes (helpers, sous-routines de calcul ou d'affichage) ; dans les classes mères du framework, ne passez en privé que les fonctions internes très mineures, non utilisées par les héritières.
  - **Protégé (`_` + `@protected`) :** convention uniquement (aucune barrière runtime), réservée aux membres destinés à l'héritage ; le préfixe `_` est systématique.
  - **Public :** tout le reste, par défaut (ni `#`, ni `_`, ni tag).
- **Accès au forum :**
  - Ne créez jamais un `ObjetForum` destiné à accéder au forum en dehors d'une `FonctionnaliteAlliance`, d'un autre `ObjetForum` (via `objetsForumContenus`) ou de `initialiserFrameworkGlobal()` (pour les objets globaux).
  - Ne manipulez jamais les sujets/messages directement avec `AccesForum` : passez toujours par les méthodes de `ObjetForum`.
  - Ne recréez jamais sur le forum un objet supprimé (en dehors du mécanisme de rollback de `Transaction`).
- **Mise à jour des droits accumulés :** Lorsqu'une fonctionnalité modifie des droits accumulés, mettez-les à jour directement au moment de l'opération plutôt que d'attendre une tâche de fond.
- **Affichage en colonnes multiples :** `ObjetForum.afficherEntete()` et `ObjetForum.afficherCorps()` gèrent automatiquement les valeurs de type tableau : l'en-tête (`<th>`) reçoit un `colspan` égal à la taille du tableau (ou `1` si vide) et chaque élément est rendu dans son propre `<td>`. Les valeurs manquantes, `NaN`/`null`/`undefined` sont affichées comme des cellules vides.
- **Débogage des droits dynamiques (`GestionnaireDroits`) :** Les classes `ParametrePseudo`, `ParametreDroit_<Nom>` et `ObjetForumDroits` étant générées dynamiquement à l'exécution, appuyez-vous sur les commentaires détaillés du constructeur de `GestionnaireDroits`.
- **Stack traces en production :** `build_bundle.py` génère `window.__OUTIIIL_SOURCES` pour le remapping des frames V8 par `Logger.js`. Ne modifiez pas le format de cette table sans mettre à jour `Logger.js`.
- **Indépendance des versions socle / runtime :** `window.__OUTIIIL_RUNTIME_VERSION` (embarquée dans `dist/runtime.js`) est indépendante de la version du socle dans `manifest.json` (le runtime peut être plus récent que le socle) ; `runtime_init.js` la compare à `availableVersion` (retournée par `CHECK_UPDATE`) pour décider d'un rechargement.
- **Rechargement sûr (`Transaction-safe reload`) :** `Transaction.js` doit continuer à exposer `window.__outiiilTransactionActive` et à émettre `outiiil:transaction:end` à la fin effective de toutes les transactions imbriquées.
- **Normalisation du `SOCLE_HASH` :** Lors du calcul du hash, les URLs, serveurs, dépôts et versions sont normalisés à vide afin qu'un changement de dépôt ou d'URL de déploiement n'invalide pas le socle installé.
- **Nettoyage des artefacts de release :** `scripts/lib/release_common.py` fournit `cleanup_zip()` (supprime `Outiiil-vX.Y.Z.zip`) et `cleanup_test()` (supprime `Outiiil-test-*.zip`), appelés par `release.py`. `test_prod.py` conserve son zip pour permettre l'installation manuelle lors des tests.
- **Fallback de documentation :** Si aucune source de documentation n'est disponible dans `BoiteDocumentation`, elle affiche : *« Aucune documentation disponible. Lancez `python scripts/lib/build_bundle.py` puis rechargez la page. »*

### 4.3 Conventions JSDoc et tags pour la documentation automatique

L'extracteur AST (`scripts/doc/extract_docs.js`) génère automatiquement la référence API, les diagrammes de classes Mermaid et les diagrammes de flux dynamiques (`flowchart TD`) à partir du code et des commentaires **JSDoc moderne**.

- **Obligation de création et de maintien :**
  - Chaque **classe**, **méthode** (publique, protégée et privée `#`), **fonction globale**, **propriété** (statique et d'instance) et **variable/constante déclarée au niveau global ou module** créée ou modifiée doit posséder un bloc JSDoc `/** ... */` comportant une **description** (plus ou moins concise selon sa complexité) et sa signature complète.
  - Les variables locales internes aux fonctions ou méthodes sont exclues de la description JSDoc (voir ci-dessous pour le typage ponctuel AST).
  - Lors de toute modification de code (ajout/suppression/renommage de paramètre, changement de type de retour, évolution de comportement, changement de rôle d'une propriété/variable/constante), le bloc JSDoc correspondant doit être mis à jour simultanément.
- **Tags JSDoc attendus :**
  - **Classes :** description claire du rôle de la classe (plus ou moins concise selon sa complexité), `@class NomClasse`, `@extends ClasseMere`.
  - **Méthodes et fonctions :** description (plus ou moins concise selon la complexité), `@param {Type} nom - Description` pour chaque variable en entrée (utiliser `[nom]` ou `[nom=valeur]` pour les paramètres optionnels), `@returns {Type} Description`, `@throws {Type} Description` le cas échéant, ainsi que `@static`, `@async`, `@private`, `@protected`, `@override`.
  - **Propriétés (statiques et d'instance), variables et constantes globales (ou de niveau module) :** description systématique (plus ou moins concise selon leur complexité), `@type {Type}`, `@const` / `@global`, et `@typedef {Object} NomType` + `@property {Type} champ - Description` pour les structures de données complexes.
  - **Interactions utilisateur (diagrammes de flux) :** Ajoutez le tag `@sequence Libellé fonctionnel de l'action` juste au-dessus d'un listener UI (`$j(...).onActionSecurisee(...)`, `.on('click', ...)`, `.click(...)`, `.addEventListener(...)`) pour lui attribuer un titre explicite dans les diagrammes de flux générés.
- **Lisibilité des graphes d'appels AST :** Typage explicite des paramètres (`@param {Commande} cmd`) et, uniquement lorsque nécessaire pour la résolution statique des appels de méthodes sur une variable locale, annotation inline `/** @type {Joueur} */` (sans description obligatoire sur les variables internes aux fonctions/méthodes).

### 4.4 Conventions de visibilité, de nommage et de commentaire

#### Visibilité (`private` / `protected` / `public`)

JavaScript ne fournit qu'une seule barrière de visibilité réellement *enforced* : le champ/méthode privé `#` (ES2022). `protected` et `public` relèvent donc de **conventions**. Les trois niveaux sont combinés avec les tags JSDoc (section 4.3), qui font foi pour la documentation générée par `scripts/doc/extract_docs.js` :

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
| Classes | `PascalCase` | `GestionnaireDroits`, `FonctionnaliteAlliance` |
| Méthodes et fonctions | `camelCase` | `chargerDonneesMembre`, `verifierConditionsInitiales` |
| Propriétés et variables d'instance | `camelCase` (préfixe `_` si `@protected`) | `utiliserExport`, `_valeur` |
| Constantes et configuration déclarative statique | `UPPER_SNAKE_CASE` | `VERSION_LOGIQUE`, `ATTRIBUTS_OBJET`, `NIVEAU_DROIT_OUTIIIL_REQUIS` |
| Propriétés statiques de configuration (valeur par défaut non `null`) | `UPPER_SNAKE_CASE` | `STRING_RESTRICTION`, `FONCTIONNALITES` |
| Booléens | préfixe `est` / `peut` (français) ou `is` / `has` (anglais) | `estModifie`, `peutVoirDonneesRestreintes`, `isDevMode` |
| Fichiers | `PascalCase`, même nom que la classe | `ObjetForum.js`, `Joueur.js` |

#### Commentaire du code

Le code doit être **extensivement commenté** :
- Chaque **logique non triviale** (calcul, transformation de données, gestion d'erreur, séquencement asynchrone, contournement) doit être expliquée par un commentaire inline `//` placé juste au-dessus ou à droite de l'instruction concernée.
- Les commentaires expriment à la fois le **quoi** et le **pourquoi** :
  - le **quoi**, à haut niveau : un commentaire placé au-dessus de chaque bloc de code (ou groupe d'instructions logiquement liées) décrit ce que fait ce bloc, afin de comprendre en une lecture rapide l'articulation générale du code et l'enchaînement des étapes ;
  - le **pourquoi** : intention, contrainte, piège ou contournement, lorsque la raison n'est pas évidente.
- Éviter le commentaire purement paraphrase du code (qui n'apporte rien) : viser le niveau d'abstraction utile (intention du bloc, rôle de l'étape) plutôt que la description ligne à ligne.
- Les en-têtes de fichier (nom, rôle) et les séparateurs de section (`// --- ... ---`) sont attendus.
- Ces commentaires s'ajoutent aux blocs JSDoc obligatoires (section 4.3) : le JSDoc décrit la signature et le contrat, les commentaires inline décrivent la logique interne et son articulation.

---

## 5. Points de fragilité connus

- **Dépendances d'objets non déclarées :** Si un `ObjetForum` est utilisé dans un autre `ObjetForum` sans être déclaré dans `classeObjetsForumContenus` et sans être détecté par `FonctionnaliteAlliance` (`objetsDependants`), la vérification de version (`ObjetForum.verifierVersionSuffisante()`) ne le couvrira pas automatiquement.
