# Instrumentation des propriétés, méthodes et callbacks par tags JSDoc et symbole

## Objectifs
- Découpler totalement ce qui est journalisé par `Logger` (`js/class/framework/Logger.js`) du niveau de visibilité JS (`#`, `_`, public).
- Unifier la sérialisation des propriétés d'instance autour d'un mécanisme unique basé sur des tags JSDoc (`@log` / `@nolog`) et un accesseur `Symbol`, permettant de restreindre chaque propriété à son niveau de visibilité maximal possible (`#` dès que possible).
- Étendre l'instrumentation des appels aux méthodes privées `#` critiques et aux callbacks UI anonymes annotés `@sequence`.
- Garantir la parité dev / production (`DEV_MODE = true` dans `js/background.js` vs `scripts/lib/build_bundle.py`) sans fausser les numéros de ligne des stacktraces.

## Fonctionnement Détaillé

### 1. Propriétés : mécanisme unique par tags JSDoc et `Symbol` interne
- Convention unique par tag JSDoc `@nolog` (opt-out) applicable à **toutes** les propriétés d'instance, quelle que soit leur visibilité (`#`, `_` ou publique).
- Lors d'une passe AST (`js/lib/acorn.js`), injecter automatiquement dans chaque classe disposant de propriétés à logger une méthode identifiée par un `Symbol` interne non exposé hors du runtime (ex. `[LOG_SYM]()` — préférée à un getter pour éviter l'évaluation automatique par les DevTools, non énumérable et sans collision possible) :
  - récupère d'abord l'état des classes parentes via chaînage prototype (`const res = typeof super[LOG_SYM] === 'function' ? super[LOG_SYM]() : {};`), ce qui permet de lire aussi bien les propriétés `#` de la classe courante que celles de toute sa hiérarchie d'héritage ;
  - renseigne uniquement les propriétés retenues par les tags pour cette classe.
- Faire en sorte que `Logger.#serialiser` (`js/class/framework/Logger.js`) s'appuie **exclusivement** sur `[LOG_SYM]()` pour toutes les classes de l'extension (sans double mécanisme via `Object.keys()`), tout en conservant les garde-fous de circularité/profondeur et le passage de chaque valeur retournée dans `#traiterElementSerialise()` pour préserver IDs d'instance, snapshots et deltas.
- Les objets natifs ou hors extension (`Object`, `Array`, `Map`, `Set`, `Error`, etc.) conservent leur sérialisation standard.

### 2. Méthodes (y compris privées `#`)
- Piloter l'instrumentation des méthodes par tags JSDoc (`@nolog`) via la passe AST plutôt que par visibilité (`Object.getOwnPropertyNames` ne voyant pas les `#`).
- Envelopper le corps des méthodes retenues pour journaliser `[Entrée]`, `[Sortie]` (synchrone et promesses résolues) et `[Sortie Exception]` avec leurs arguments et `this`.
- Permettre ainsi de tracer les sous-routines `#` critiques (ex. calculs dans `Combat`, `Armee`, `Chasse`) tout en excluant via `@nolog` les méthodes publiques/protégées bruyantes appelées en boucle.

### 3. Callbacks UI anonymes (`@sequence`)
- Exploiter les blocs `/** @sequence Libellé */` déjà obligatoires sur les écouteurs d'interactions utilisateur (`.on()`, `.click()`, `.onActionSecurisee()`, `addEventListener()`, etc.) pour détecter et envelopper automatiquement les callbacks lors de la passe AST.
- Tracer `[Entrée] [Action] <Libellé>` (et `[Sortie]` / `[Sortie Exception]`) afin d'identifier l'action utilisateur déclenchant le sous-arbre d'appels sans logger la logique interne du callback.
- Préserver impérativement le `this` DOM lié par jQuery (ne pas utiliser de fonction fléchée pour le wrapper), les arguments et la valeur de retour (`return false`, `Promise`), et éviter tout doublon avec `ActionSecurisee.traiter`.
- Conserver le filtrage par distance de pile (`LOGGER_PERIMETRE_STACK_DISTANCE`) : les logs d'un callback restent écartés si l'erreur survient en dehors de ce callback.

### 4. Parité dev / prod et intégrité des stacktraces
- Appliquer la même transformation AST en mode production (`scripts/lib/build_bundle.py`) et en mode développement (`DEV_MODE = true` dans `js/background.js`, en chargeant le code transformé via `{ code }` au lieu de `{ file }`).
- Maintenir strictement la correspondance des numéros de ligne lors de l'injection AST (transformations mono-lignes) pour préserver `window.__OUTIIIL_SOURCES` et les stacktraces en dev comme en prod.

## Plan d'Implémentation
1. **Transformateur AST partagé (`js/lib/acorn.js`) :**
   - Parser les classes, leurs blocs JSDoc (`@log`, `@nolog`, `@sequence`) et leurs propriétés/méthodes (`#`, `_`, publiques).
   - Générer et injecter `[LOG_SYM]()` avec appel `super[LOG_SYM]()`, envelopper les méthodes retenues et les callbacks `@sequence` sans altérer les numéros de ligne.
2. **Adaptation de `Logger` (`js/class/framework/Logger.js`) :**
   - Faire utiliser exclusivement `[LOG_SYM]()` dans `#serialiser` pour les instances de classes enregistrées de l'extension.
   - Adapter `#instrumenterObject` / `#estFrameALignorer` pour fonctionner avec l'instrumentation AST (éviter toute double instrumentation).
3. **Intégration build et dev :**
   - Brancher la passe AST dans `scripts/lib/build_bundle.py` (mode prod) et dans `js/background.js` (`registerDevRuntime` en `DEV_MODE = true`).
4. **Mise à jour de la documentation :**
   - Mettre à jour `documentation/developpement.md` (nouveaux tags `@log`/`@nolog`, règle de protection maximale des propriétés, utilisation de `@sequence` pour l'instrumentation, règles d'héritage).
   - Mettre à jour `documentation/fonctionnement.md` (architecture d'instrumentation AST, sérialisation par `Symbol`, parité dev/prod).
   - Vérifier si `AGENTS.md` ou `README.md` nécessitent un ajustement.
5. **Passe complète sur tous les fichiers `js/` :**
   - Passer en revue toutes les classes de `js/` pour appliquer les tags `@log` / `@nolog` sur les propriétés et méthodes selon leur utilité de diagnostic.
   - Restreindre chaque propriété et méthode au niveau de protection maximal possible (`#` pour tout ce qui n'est pas appelé hors de la classe déclarante, `_` uniquement si hérité, public uniquement si nécessaire à l'extérieur).
   - Vérifier la complétude et la cohérence des `@sequence` sur tous les écouteurs UI.

## Tests à effectuer
- **Tests unitaires du transformateur AST :**
  - Héritage multi-niveaux de propriétés `#`, `_` et publiques via `super[LOG_SYM]()` (classes mères, intermédiaires sans redéfinition, classes filles).
  - Instrumentation de méthodes `#`, `_`, publiques et statiques (sync, `async`, exceptions) et respect de `@log`/`@nolog`.
  - Instrumentation des callbacks `@sequence` : préservation du `this` DOM, de `e`, du `return false` / `Promise`, et absence de doublon avec `ActionSecurisee`.
  - Préservation stricte du nombre de lignes avant/après transformation.
- **Tests unitaires de `Logger` :**
  - Sérialisation exclusive via `[LOG_SYM]()`, compatibilité avec `#calculerDeltaInstance`, snapshots, circularité et références `R*`.
  - Filtrage `LOGGER_PERIMETRE_STACK_DISTANCE` lors des signalements automatiques.
- **Validation build, dev/prod et documentation :**
  - Build bundle (`python scripts/lib/build_bundle.py`), vérification du remapping `window.__OUTIIIL_SOURCES` et tests comparatifs `DEV_MODE = true` vs `DEV_MODE = false`.
  - Régénération complète de la documentation (`python scripts/build_docs.py --full`).

## Avancement
- Spécification créée, implémentation à démarrer.
