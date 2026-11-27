# Créer une documentation utilisateur et développeur

## Objectifs
Créer une documentation utilisateur et développeur.

## Fonctionnement Détaillé
- [x] Instructions installation utilisateur et développeur et mise à jour du socle (préciser suppression ancien socle et désactiver/réactiver autorisation scripts utilisateurs)
- [x] Intégration des instructions à l'extension (boîte dock + bouton toast "Instructions" + bundle markdown inline dans runtime.js/version.json)
- [x] Instructions utilisation (les rendre disponibles dans l'extension)
- [x] Documentation de fonctionnement global de l'extension et spécificités (décrit dans les notes de documentation)
- [x] Instructions d'ajout de pages/fonctionnalités alliance et locales/objets/paramètres/attributs/sections, modification de format, version logique, liste des paramètres, vérification de robustesse et de bonnes pratiques pour étendre l'extension (et plus généralement de tout ce qui en relève décrit dans les notes de documentation)(ajouter maintien de toutes les instructions et documentation du dossier de documentation)
- [ ] Créer les signatures et descriptions des fonctions et variables manquantes (ajouter instructions description + signature de toutes les fonctions et variables pour la génération automatique de la documentation et décider d'où elle sera générée)
- [ ] Commenter le code de façon extensive
- [ ] Instructions de comment effectuer les tests (notamment sections de test) en mode dev, puis pré-déploiement et comment effectuer une release dans les instructions pour les développeurs
- [ ] Renvoyer vers le dossier de documentation et d'instructions dans le AGENTS.md pour que l'IA aie une vue gobale des infos liées au projet et forcer leur prise en compte. Préciser que sauf demande/autorisation expresse de l'utilisateur, il ne doit pas lancer de release.
- [ ] Créer un script pour générer la doc automatique, les diagrammes de classes et les diagrammes de séquences pour chaque chargement de page et chaque clic utilisateur (si impossible à faire de manière systématique, intégrer dans les instructions de développement pour que l'agent utilise un script/instruction/ MCP pour générer chaque diagramme de séquence qu'il juge demandé). Ajouter l'appel au script dans le workflow de release.
- [ ] Compléter le readme avec les liens vers la doc et les instructions, ainsi que le AGENTS.md comme point d'entrée pour le développement assité par IA.
- [ ] Mentionner que les suggestions d'amélioration doivent être faites en contribuant à ou créant des issues sur la page du projet (mettre un lien vers la page des issues du projet et intégrer au readme et aux instructions d'utilisation au moment de parler du signalement de bug).
- [ ] Vérifier que le code actuel satisfait aux instructions de développement.
- [ ] Ajouter image livre pour boite documentation
- [ ] Ajouter dans le readme la procédure pour configurer Aperant avec les settings du projet (via un dossier .aperant?)

## Plan d'Implémentation

## Tests à effectuer
- [x] Tester boite documentation (dev + release)
- [x] Tester mise à jour en cas d'évolution de la doc (sans changement de numéro de version), mais pas de changement de socle
- [x] Tester bouton documentation toast de bloquage mène vers la version de documentation correspondant à la dernière release

## Avancement