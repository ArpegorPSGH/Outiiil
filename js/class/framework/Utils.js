/*
 * Utils.js
 * Données globales du projet, accesseurs Fourmizzz et fonctions utilitaires partagées.
 **********************************************************************/

/**
 * Données globales du projet, accesseurs sur le jeu Fourmizzz et fonctions utilitaires
 * réutilisables partout dans le code.
 *
 * @class Utils
 */
class Utils {
    // --- Accesseurs de contexte Fourmizzz ---

    /**
     * Renvoie le serveur sur lequel joue le joueur.
     *
     * @static
     * @returns {String} Le nom du serveur en majuscules.
     */
    static get serveur() {
        return location.hostname.split(".")[0].toUpperCase();
    }

    /**
     * Renvoie le tag de l'alliance du joueur courant affiché dans l'interface.
     *
     * @static
     * @returns {String} Le tag d'alliance.
     */
    static get alliance() {
        return $j("#tag_alliance").text();
    }

    /**
     * Indique si le joueur possède le Compte Plus actif.
     *
     * @static
     * @returns {Boolean} `true` si le joueur dispose du Compte Plus, `false` sinon.
     */
    static get comptePlus() {
        return $j("#menuComptePlus a.boutonStatJoueur").length && $j("#menuComptePlus a.boutonStatJoueur").text() == "Stat" ? true : false;
    }

    /**
     * Renvoie le terrain de chasse du joueur en cm².
     *
     * @static
     * @returns {Number} Le nombre de cm².
     */
    static get terrain() {
        return parseInt($j("#quantite_tdc").text());
    }

    /**
     * Renvoie le nombre d'ouvrières du joueur.
     *
     * @static
     * @returns {Number} Le nombre d'ouvrières.
     */
    static get ouvrieres() {
        return parseInt($j("#nb_ouvrieres").text());
    }

    /**
     * Renvoie la quantité de nourriture stockée dans l'entrepôt.
     *
     * @static
     * @returns {Number} La quantité de nourriture.
     */
    static get nourriture() {
        return parseInt($j("#nb_nourriture").text());
    }

    /**
     * Renvoie la quantité de matériaux stockée dans l'entrepôt.
     *
     * @static
     * @returns {Number} La quantité de matériaux.
     */
    static get materiaux() {
        return parseInt($j("#nb_materiaux").text());
    }

    // --- Calculs et formatage métier ---

    /**
     * Calcule les quantités de ressources nécessaires pour une commande d'évolution
     * (construction ou recherche) selon les niveaux actuels du joueur.
     *
     * @async
     * @static
     * @param {Number} evo_commande - Identifiant numérique de la construction (0..12) ou recherche (13..22).
     * @returns {Promise<Array<Number>>} Un couple `[nourriture, materiaux]`.
     */
    static async calculQuantite(evo_commande) {
        const constructions = await monProfilJoueur.lire('Niveaux Constructions');
        switch (true) {
            // Cas de la champignonnière (progression géométrique x1.85)
            case evo_commande == 0:
                return [0, COUT_CONSTUCTION[evo_commande] * Math.pow(1.85, constructions[evo_commande])];
            // Cas des autres constructions (coût doublé à chaque niveau)
            case evo_commande > 0 && evo_commande < 13:
                return [0, COUT_CONSTUCTION[evo_commande] * Math.pow(2, constructions[evo_commande])];
            // Cas des recherches (index décalé de 13)
            case evo_commande >= 13 && evo_commande < 23:
                const recherches = await monProfilJoueur.lire('Niveaux Recherches');
                return [COUT_RECHERCHE_POM[evo_commande - 13] * Math.pow(2, recherches[evo_commande - 13]), COUT_RECHERCHE_BOI[evo_commande - 13] * Math.pow(2, recherches[evo_commande - 13])];
            default:
                return [0, 0];
        }
    }

    /**
     * Arrondit une quantité par défaut selon son ordre de grandeur (milliard, million ou millier).
     *
     * @static
     * @param {Number} val - La quantité à arrondir.
     * @returns {Number} La quantité arrondie à l'échelon inférieur.
     */
    static arrondiQuantite(val) {
        if (val > 10000000000) return Math.floor(val / 1000000000) * 1000000000;
        if (val > 10000000) return Math.floor(val / 1000000) * 1000000;
        if (val > 1000) return Math.floor(val / 1000) * 1000;
        return val;
    }

    // --- Manipulation et affichage des durées et dates ---

    /**
     * Formate une durée en secondes en chaîne lisible.
     *
     * @static
     * @param {Number} val - Durée en secondes.
     * @returns {String} La chaîne formatée, ou `"0 sec"` si la durée est nulle.
     */
    static intToTime(val) {
        return val ? moment.duration(val, 's').format(FORMAT_DUREE_DEFAUT).split(" ").filter((elt) => { return parseInt(elt); }).join(" ") : "0 sec";
    }

    /**
     * Convertit une chaîne de durée Fourmizzz (ex: `"1J 2h 3m 4s"`) en secondes.
     *
     * @static
     * @param {String} val - La chaîne de durée à analyser.
     * @returns {Number} Le nombre de secondes correspondant.
     */
    static timeToInt(val) {
        const regexp = new RegExp("((\\d+)J ?)?\\s*((\\d+)h ?)?\\s*((\\d+)m ?)?\\s*((\\d+)s)?\\s*", "i");
        let duree = 0, sec, minute, heure, jour;
        if (sec = val.replace(regexp, "$8"))
            duree += ~~sec;
        if (minute = val.replace(regexp, "$6"))
            duree += (~~minute * 60);
        if (heure = val.replace(regexp, "$4"))
            duree += (~~heure * 3600);
        if (jour = val.replace(regexp, "$2"))
            duree += (~~jour * 86400);
        return duree;
    }

    /**
     * Arrondit un instant ou une durée en secondes à la minute supérieure.
     *
     * @static
     * @param {Object|Number} temps - Un objet `moment` ou une durée en secondes à partir de maintenant.
     * @returns {Object} L'objet `moment` arrondi au début de la minute suivante.
     */
    static roundMinute(temps) {
        if (moment.isMoment(temps)) {
            // Si c'est un objet moment, arrondit au début de la minute suivante
            return temps.add(1, 'minute').startOf('minute');
        }
        // Si c'est un entier (durée en secondes), calcule l'instant futur puis arrondit
        return moment().add(temps, 's').add(1, "minute").startOf("minute");
    }

    /**
     * Décrémente un compte à rebours dynamique dans le DOM toutes les secondes.
     *
     * @static
     * @param {Number} time - Temps restant en secondes.
     * @param {String} id - Identifiant DOM de l'élément à mettre à jour.
     */
    static decreaseTime(time, id) {
        $j("#" + id).text(this.intToTime(time));
        if (time > 0)
            setTimeout(() => { Utils.decreaseTime(time - 1, id); }, 1000);
    }

    /**
     * Met à jour chaque seconde l'horodatage futur d'arrivée dans le DOM.
     *
     * @static
     * @param {Number} time - Durée du trajet en secondes.
     * @param {String} id - Identifiant DOM affichant la date exacte.
     * @param {String} [idRound=""] - Identifiant DOM optionnel affichant la date arrondie à la minute supérieure.
     */
    static incrementTime(time, id, idRound = "") {
        const retour = moment().add(time, 's');
        $j("#" + id).text(retour.format("D MMM à HH[h]mm[m]ss[s]"));
        if (idRound && retour.seconds() % 60 == 0) $j("#" + idRound).text(Utils.roundMinute(time).format("D MMM à HH[h]mm"));
        setTimeout(() => { Utils.incrementTime(time, id, idRound); }, 1000);
    }

    /**
     * Réduit la longueur d'une chaîne représentant une durée en ne gardant que les unités majeures.
     *
     * @static
     * @param {Number} time - Durée en secondes.
     * @returns {String} La chaîne abrégée.
     */
    static shortcutTime(time) {
        const tmp = this.intToTime(time).split(" ");
        if (tmp.length > 4)
            return tmp.splice(0, tmp.length - 3).join(" ");
        else if (tmp.length > 3)
            return tmp.splice(0, tmp.length - 2).join(" ");
        else if (tmp.length > 2)
            return tmp.splice(0, tmp.length - 1).join(" ");
        else
            return tmp.join(" ");
    }

    // --- URL et parsing HTML Fourmizzz ---

    /**
     * Extrait les paramètres de requête de l'URL courante.
     *
     * @static
     * @returns {Array<String>} Un tableau associatif `cle => valeur` des paramètres.
     */
    static extractUrlParams() {
        const f = new Array(), t = location.search.substring(1).split('&');
        if (t != '') {
            for (const elt of t) {
                const x = elt.split('=');
                f["" + x[0]] = "" + x[1];
            }
        }
        return f;
    }

    /**
     * Extrait les résultats de recherche de joueurs et/ou d'alliances depuis la réponse HTML Fourmizzz.
     *
     * @static
     * @param {String} data - Code HTML retourné par la recherche Fourmizzz.
     * @param {Boolean} [joueur=true] - Inclure les profils joueurs.
     * @param {Boolean} [alliance=true] - Inclure les alliances.
     * @returns {Array<{ value: String, value_avec_html: String, url: String, tag?: String }>} Liste des suggestions formatées pour l'autocomplétion.
     */
    static extraitRecherche(data, joueur = true, alliance = true) {
        const element = new Array();
        let cptJ = alliance ? 3 : 6, cptA = joueur ? 3 : 6;
        // Si la recherche ne retourne qu'un résultat, Fourmizzz redirige directement vers le profil du joueur
        if ($j(data).find("h2").length) {
            const pseudo = $j(data).find("h2").text();
            element.push({ value: pseudo, value_avec_html: pseudo, url: "Membre.php?Pseudo=" + pseudo });
        } else {
            $j(data).find(".simulateur:eq(0) tr").each((i, elt) => {
                // Les lignes de résultats (joueurs et alliances) comportent exactement 6 cellules
                if ($j(elt).find("td").length == 6) {
                    const cellule = $j(elt).find("td:eq(1) a"), lien = cellule.attr("href"), nom = cellule.text();
                    // Résultat joueur identifié par un lien vers Membre.php
                    if (joueur && lien.includes("Membre.php") && cptJ) {
                        element.push({ value: nom, value_avec_html: nom, url: "Membre.php?Pseudo=" + nom });
                        cptJ--;
                    }
                    // Résultat alliance identifié par un lien vers classementAlliance.php
                    if (alliance && lien.includes("classementAlliance.php") && cptA) {
                        const tag = $j(elt).find("td:eq(0)").text();
                        element.push({ value: nom, value_avec_html: `<span style="white-space:nowrap;"><strong>${tag}</strong> ${nom}</span>`, tag: tag, url: "classementAlliance.php?alliance=" + tag });
                        cptA--;
                    }
                }
            });
        }
        return element;
    }

    // --- Versions, registre de classes et utilitaires génériques ---

    /**
     * Compare deux chaînes de version sémantique (ex: `"1.0.0"`, `"1.1.0"`).
     *
     * @static
     * @param {String} v1 - La première chaîne de version.
     * @param {String} v2 - La deuxième chaîne de version.
     * @returns {Number} `-1` si `v1 < v2`, `0` si `v1 == v2`, `1` si `v1 > v2`.
     */
    static compareVersions(v1, v2) {
        const parts1 = v1.split('.').map(Number);
        const parts2 = v2.split('.').map(Number);
        const maxLength = Math.max(parts1.length, parts2.length);

        for (let i = 0; i < maxLength; i++) {
            const p1 = parts1[i] || 0;
            const p2 = parts2[i] || 0;

            if (p1 < p2) {
                return -1;
            }
            if (p1 > p2) {
                return 1;
            }
        }
        return 0;
    }

    /**
     * Enregistre une classe sur l'objet `window` et dans le registre global `window.classRegistry`.
     *
     * @static
     * @param {Function} classObject - La classe à enregistrer.
     */
    static register(classObject) {
        if (classObject && classObject.name) {
            window[classObject.name] = classObject;
            if (!window.classRegistry) {
                window.classRegistry = new Map();
            }
            window.classRegistry.set(classObject.name, classObject);
        }
    }

    /**
     * Met en pause l'exécution asynchrone pendant un nombre de millisecondes donné.
     *
     * @static
     * @param {Number} ms - Le nombre de millisecondes à attendre.
     * @returns {Promise<void>} Une promesse résolue après le délai spécifié.
     */
    static sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Formate un nombre avec un séparateur de milliers (espace par défaut).
     *
     * @static
     * @param {Number|String} val - Le nombre à formater.
     * @param {String} [separateur=' '] - Le séparateur de milliers à utiliser.
     * @returns {String|Number} Le nombre formaté, la valeur d'origine si ce n'est pas un nombre pur, ou `''` si vide.
     */
    static formatNombre(val, separateur = ' ') {
        if (val === null || val === undefined) return '';
        const s = val.toString().trim();
        // Laisse intactes les valeurs qui ne représentent pas un nombre pur (entier ou décimal)
        if (!/^-?\d+(\.\d+)?$/.test(s)) return val;

        const parts = s.split(".");
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, separateur);
        return parts.join(".");
    }

    /**
     * Normalise une chaîne (minuscules, sans accents ni caractères non alphanumériques).
     *
     * @static
     * @param {String} str - La chaîne à normaliser.
     * @returns {String} La chaîne normalisée.
     */
    static normaliser(str) {
        return str.toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]/g, "");
    }

    /**
     * Élimine les doublons logiques d'une liste d'instances d'`ObjetForum` et supprime les doublons sur le forum.
     *
     * @async
     * @static
     * @param {Array<ObjetForum>} instances - La liste des instances à dédupliquer.
     * @returns {Promise<Array<ObjetForum>>} La liste filtrée sans doublons.
     */
    static async eliminerDoublons(instances) {
        const listeSansDoublons = [];
        for (const instance of instances) {
            let estDoublon = false;
            for (const uniqueInstance of listeSansDoublons) {
                if (await instance.estDoublonDe(uniqueInstance)) {
                    estDoublon = true;
                    break;
                }
            }
            if (estDoublon) {
                console.log(`Doublon détecté pour ${instance.constructor.name} ID ${instance.idMessage || instance.idSujet}. Suppression du doublon.`);
                await instance.supprimer();
            } else {
                listeSansDoublons.push(instance);
            }
        }
        return listeSansDoublons;
    }

    /**
     * Estime la taille d'une chaîne après échappement par le serveur Fourmizzz
     * (entités HTML, retours chariot CRLF et caractères multi-octets).
     *
     * @static
     * @param {String} str - La chaîne à évaluer.
     * @returns {Number} La taille échappée estimée.
     */
    static estimerTailleEchappee(str) {
        if (!str) return 0;
        let extra = 0;
        const mQuotes = str.match(/["']/g);
        if (mQuotes) extra += mQuotes.length * 5;
        const mAmps = str.match(/&/g);
        if (mAmps) extra += mAmps.length * 4;
        const mLtGt = str.match(/[<>]/g);
        if (mLtGt) extra += mLtGt.length * 3;
        const mNl = str.match(/\n/g);
        if (mNl) extra += mNl.length;
        const mNonAscii = str.match(/[^\x00-\x7F]/g);
        if (mNonAscii) extra += mNonAscii.length * 2;
        return str.length + extra;
    }

    /**
     * Calcule le hash DJB2 d'une chaîne de caractères.
     *
     * @static
     * @param {String} str - La chaîne à hacher.
     * @returns {String} Le hash sous forme de chaîne hexadécimale non signée.
     */
    static genererHash(str) {
        let hash = 5381;
        for (let i = 0; i < str.length; i++) {
            hash = ((hash << 5) + hash) + str.charCodeAt(i);
        }
        return (hash >>> 0).toString(16);
    }

    /**
     * Retourne le registre global des classes enregistrées via `Utils.register()`,
     * en excluant les classes générées dynamiquement.
     *
     * @async
     * @static
     * @returns {Promise<Map<String, Function>>} Une promesse résolue avec la Map `nomClasse => Constructeur`.
     */
    static async decouvrirClasses() {
        if (!window.classRegistry) {
            window.classRegistry = new Map();
        }
        // Exclut les classes dynamiques qui ne doivent pas être inspectées comme des classes statiques
        const excludedClasses = new Set([
            'ObjetForumDroits'
        ]);
        const filtered = new Map();
        for (const [key, value] of window.classRegistry) {
            if (!excludedClasses.has(key)) {
                filtered.set(key, value);
            }
        }
        return filtered;
    }

    /**
     * Résout l'URL absolue d'une ressource de l'extension.
     * Les images (`images/...`) sont résolues en priorité vers le cache local mis à jour
     * dynamiquement (URLs blob exposées par le loader), avec repli sur l'extension (`chrome.runtime.getURL`)
     * puis sur l'URL de base injectée sur le DOM.
     *
     * @static
     * @param {String} path - Chemin relatif de la ressource dans l'extension.
     * @returns {String} L'URL résolue.
     */
    static getExtensionURL(path) {
        const normalise = path.startsWith('/') ? path.slice(1) : path;
        // Images servies dynamiquement (mises à jour via la branche release)
        if (normalise.startsWith('images/') && typeof window !== 'undefined' && window.OUTIIIL_DYNAMIC_IMAGES) {
            const url = window.OUTIIIL_DYNAMIC_IMAGES[normalise];
            if (url) return url;
        }
        if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
            return chrome.runtime.getURL(normalise);
        }
        const base = (typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-outiiil-base-url'))
            || (typeof window !== 'undefined' && window.OUTIIIL_BASE_URL)
            || '';
        return base + normalise;
    }
}

Utils.register(Utils);