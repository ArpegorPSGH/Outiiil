# Créer une documentation utilisateur et développeur

## Objectifs
Créer une documentation utilisateur et développeur.

## Fonctionnement Détaillé
- [x] Instructions installation utilisateur et développeur et mise à jour du socle (préciser suppression ancien socle et désactiver/réactiver autorisation scripts utilisateurs)
- [x] Intégration des instructions à l'extension (boîte dock + bouton toast "Instructions" + bundle markdown inline dans runtime.js/version.json)
- [x] Instructions utilisation (les rendre disponibles dans l'extension)
- [x] Documentation de fonctionnement global de l'extension et spécificités (décrit dans les notes de documentation)
- [x] Instructions d'ajout de pages/fonctionnalités alliance et locales/objets/paramètres/attributs/sections, modification de format, version logique, liste des paramètres, vérification de robustesse et de bonnes pratiques pour étendre l'extension (et plus généralement de tout ce qui en relève décrit dans les notes de documentation)(ajouter maintien de toutes les instructions et documentation du dossier de documentation)
- [x] Créer un script pour générer la doc automatique, les diagrammes de classes et les diagrammes de séquences pour chaque chargement de page et chaque clic utilisateur (ajouter instructions développement description + signature de toutes les fonctions et variables (création et maintenance) + accès à la doc dev et lien doc release dernière version). Ajouter l'appel au script dans le workflow de release.
- [x] Déterminier les règles pour définir une méthode/variable de classe comme private/protected/public, et la convention de nommage associée (mettre à jour doc développement). Ajouter que le code doit être extensivement commenté.
- [x] Instructions de comment effectuer les tests (notamment sections de test) en mode dev, puis pré-déploiement et comment effectuer une release dans les instructions pour les développeurs
- [x] Renvoyer vers la doc automatique et le dossier de documentation et d'instructions dans le AGENTS.md pour que l'IA aie une vue gobale des infos liées au projet et forcer leur prise en compte. Retirer tout ce qui a été délocalisé dans la documentation. Préciser que sauf demande/autorisation expresse de l'utilisateur, il ne doit pas lancer de release.
- [x] Compléter le readme avec les liens vers la doc release et les instructions, ainsi que le AGENTS.md comme point d'entrée pour le développement assisté par IA.
- [x] Mentionner que les suggestions d'amélioration doivent être faites en contribuant à ou créant des issues sur la page du projet (mettre un lien vers la page des issues du projet dans le readme et les instructions d'utilisation au moment de parler du signalement de bug).
- [x] Ajouter image livre pour boite documentation
- [x] Vérifier que le code (y compris scripts) et les guides actuels satisfont aux instructions de développement (notamment signatures et descriptions JSDoc et commentaires code).
- [ ] S'assurer qu'un autre développeur ne peut pas effectuer de release ni de pré-déploiement sur mon repo. Ajouter dans la documentation comment configurer un repo de pré-déploiement.
- [ ] Vérifier que la suite complète n'est effectué que dans le script de release. Vérifier les tests liés au pré-déploiement. (guide développement + card tests)
- [ ] Lier les tests autres que sur le site direct au push et pull request sur le repo (tests on push copiés avec fork? Si oui, pas besoin de tests sur pull request?). Ajouter dans la doc qu'en cas de tests pré-déploiement avant de faire un commit, pour éviter de multiples rounds de tests automatiques, effectuer uniquement le commit en local, et pusher après validation pré-déploiement.
- [ ] Gérer le cas où un décalage entre Fourmizzz et les fixtures actuelles cause un échec des tests alors que le code marche sur le vrai site. Mettre à jour guide développement et card tests.
- [ ] Donner la possibilité de lancer une liste spécifique de tests (full suite ou autre), en plus du lancement des séries de test classiques. Renseigner cette possibilité dans la doc développement et card tests.

## Plan d'Implémentation

## Tests à effectuer
- [x] Tester boite documentation (dev + release)
- [x] Tester mise à jour en cas d'évolution de la doc (sans changement de numéro de version), mais pas de changement de socle
- [x] Tester bouton documentation toast de bloquage mène vers la version de documentation correspondant à la dernière release

## Avancement