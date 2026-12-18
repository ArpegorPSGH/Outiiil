/*
 * Laboratoire.js
 * Page d'extension pour /laboratoire.php (synchronisation des recherches, infobulles de rentabilité et suivi Compte+).
 **********************************************************************/

/**
 * Classe de page pour `/laboratoire.php`.
 * Synchronise les niveaux de recherches du joueur, ajoute des infobulles de rentabilité
 * pour Bouclier et Armes, et suit la recherche en cours pour les comptes sans Compte+.
 *
 * @class Laboratoire
 * @extends Page
 */
Utils.register(class Laboratoire extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {string}
     */
    static URIs = "/laboratoire.php";

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.chargerRecherche,
        this.prototype.titleBouclier,
        this.prototype.titleArmes,
        this.prototype.plus
    ];

    /**
     * Extrait les niveaux des recherches affichés sur la page et met à jour le profil local.
     *
     * @async
     * @returns {Promise<void>}
     */
    async chargerRecherche() {
        // Lecture des 10 niveaux de recherches depuis le DOM
        let niveau = new Array(10);
        let recherches = await monProfilJoueur.lire('Niveaux Recherches');
        $j(".ligneAmelioration").each((i, elt) => { niveau[i] = parseInt($j(elt).find(".niveau_amelioration").text().split(" ")[1]); });

        // Mise à jour en mémoire uniquement si un niveau a évolué
        if (niveau.join(",") != recherches.join(",")) {
            recherches = niveau;
            await monProfilJoueur.ecrire("Niveaux Recherches", recherches);
        }

        // La sauvegarde est toujours effectuée : le localStorage doit refléter l'état réel du jeu,
        // même si la valeur en mémoire était déjà identique (sinon le niveau périmé est conservé)
        await monProfilJoueur.enregistrerLocalStorage();
    }

    /**
     * Ajoute une infobulle détaillée comparant le gain en vie du niveau Bouclier suivant
     * à une ponte équivalente de JSN sur la même durée.
     *
     * @async
     * @returns {Promise<Laboratoire>} Instance courante pour le chaînage.
     */
    async titleBouclier() {
        // Calcul de la vie actuelle, de la ponte équivalente en JSN et de la vie au niveau supérieur
        let recherches = await monProfilJoueur.lire('Niveaux Recherches');
        let armee = await monProfilJoueur.lire('Armée');
        let vieAB = armee.getBaseVie() + armee.getBonusVie(recherches[1]);
        let tOuv = numeral($j(".ligneAmelioration:eq(1)").find(".ouvriere").text()).value() * (TEMPS_UNITE[0] * Math.pow(0.9, await monProfilJoueur.getTDP()));
        let apportPonte = Math.round(parseInt(tOuv / (TEMPS_UNITE[1] * Math.pow(0.9, await monProfilJoueur.getTDP()))) * (8 + 8 * recherches[1] / 10));
        let vieABSupp = armee.getBaseVie() + armee.getBonusVie(recherches[1] + 1);
        let estLigneGras = vieAB + apportPonte >= vieABSupp;

        // Construction et attachement de l'infobulle comparative
        let title = `<table>
            <tr><td>Vie AB actuelle</td><td class='right'>${numeral(vieAB).format()}</td></tr>
            <tr${(estLigneGras ? " class='gras' " : "")}><td>Vie AB + ponte JSN</td><td class='right' style='padding-left:10px'>${numeral(vieAB + apportPonte).format()} (+ ${numeral(apportPonte).format()})</td></tr>
            <tr${(!estLigneGras ? " class='gras' " : "")}><td>Vie AB niveau ${(recherches[1] + 1)}</td><td class='right'>${numeral(vieABSupp).format()} (+ ${numeral(vieABSupp - vieAB).format()})</td></tr>
            </table>`;
        $j(".desciption_amelioration:eq(1) h2").attr("title", title).tooltip({
            position: { my: "left+5 top", at: "right top" },
            content: title,
            tooltipClass: "ui-tooltip-brown ui-tooltip-lightBrown"
        });
        return this;
    }

    /**
     * Ajoute une infobulle détaillée comparant le gain en attaque et en défense du niveau Armes suivant
     * à des pontes équivalentes de JS, Tank et TuE sur la même durée.
     *
     * @async
     * @returns {Promise<Laboratoire>} Instance courante pour le chaînage.
     */
    async titleArmes() {
        // Calcul de l'attaque actuelle, des pontes équivalentes (JS/Tank) et de l'attaque au niveau supérieur
        let recherches = await monProfilJoueur.lire('Niveaux Recherches');
        let armee = await monProfilJoueur.lire('Armée');
        let attAB = armee.getTotalAtt(recherches[2]);
        let tOuv = numeral($j(".ligneAmelioration:eq(2)").find(".ouvriere").text()).value() * (TEMPS_UNITE[0] * Math.pow(0.9, await monProfilJoueur.getTDP()));
        let apportPonteJS = Math.round(parseInt(tOuv / (TEMPS_UNITE[4] * Math.pow(0.9, await monProfilJoueur.getTDP()))) * (10 + 10 * recherches[1] / 10));
        let apportPonteTk = Math.round(parseInt(tOuv / (TEMPS_UNITE[11] * Math.pow(0.9, await monProfilJoueur.getTDP()))) * (55 + 55 * recherches[1] / 10));
        let attABSupp = armee.getTotalAtt(recherches[2] + 1);
        let estLigneGrasJS = attAB + apportPonteJS >= attABSupp;
        let estLigneGrasTk = attAB + apportPonteTk >= attABSupp;

        // Calcul de la défense actuelle, de la ponte équivalente en TuE et de la défense au niveau supérieur
        let defAB = armee.getTotalDef(recherches[2]);
        let apportPonteTuE = Math.round(parseInt(tOuv / (TEMPS_UNITE[14] * Math.pow(0.9, await monProfilJoueur.getTDP()))) * (55 + 55 * recherches[1] / 10));
        let defABSupp = armee.getTotalDef(recherches[2] + 1);
        let estLigneGrasTuE = defAB + apportPonteTuE >= defABSupp;

        // Construction et attachement de l'infobulle comparative
        let title = `<table>
            <tr><td>Attaque AB actuelle</td><td class='right'>${numeral(attAB).format()}</td></tr>
            <tr${(estLigneGrasJS ? " class='gras' " : "")}><td>Attaque AB + ponte JS</td><td class='right' style='padding-left:10px'>${numeral(attAB + apportPonteJS).format()} (+ ${numeral(apportPonteJS).format()})</td></tr>
            <tr${(estLigneGrasTk ? " class='gras' " : "")}><td>Attaque AB + ponte Tank</td><td class='right' style='padding-left:10px'>${numeral(attAB + apportPonteTk).format()} (+ ${numeral(apportPonteTk).format()})</td></tr>
            <tr${(!estLigneGrasTk ? " class='gras' " : "")}><td>Attaque AB niveau ${(recherches[2] + 1)}</td><td class='right'>${numeral(attABSupp).format()} (+ ${numeral(attABSupp - attAB).format()})</td></tr></table><hr/><table>
            <tr><td>Défense AB actuelle</td><td class='right'>${numeral(defAB).format()}</td></tr>
            <tr${(estLigneGrasTuE ? " class='gras' " : "")}><td>Défense AB + ponte TuE</td><td class='right' style='padding-left:10px'>${numeral(defAB + apportPonteTuE).format()} (+ ${numeral(apportPonteTuE).format()})</td></tr>
            <tr${(!estLigneGrasTuE ? " class='gras' " : "")}><td>Défense AB niveau ${(recherches[2] + 1)}</td><td class='right'>${numeral(defABSupp).format()} (+ ${numeral(defABSupp - defAB).format()})</td></tr>
            </table>`;
        $j(".desciption_amelioration:eq(2) h2").attr("title", title).tooltip({
            position: { my: "left+5 top", at: "right top" },
            content: title,
            tooltipClass: "ui-tooltip-brown ui-tooltip-lightBrown"
        });
        return this;
    }

    /**
     * Affiche l'heure de fin estimée et synchronise la recherche en cours dans la boîte Compte+
     * lorsque le joueur ne dispose pas du Compte+ officiel.
     *
     * @returns {Laboratoire|undefined} Instance courante pour le chaînage, ou `undefined` si Compte+ est actif.
     */
    plus() {
        if (Utils.comptePlus) return;

        // Affichage de la date de fin estimée de la recherche
        let str = $j("#centre strong").text();
        let temps = parseInt(str.split(",")[0].split("(")[1]);
        if ($j("#centre > strong").length && !isNaN(temps))
            $j("#centre > strong").after(`<span class='small'> Terminé le ${Utils.roundMinute(temps).format("D MMM YYYY à HH[h]mm")}</span>`);

        // Sauvegarde de la recherche en cours dans la boîte Compte+
        this.#saveRecherche(str);

        // Suppression de la recherche enregistrée lors de la confirmation d'annulation
        if ($j("a:contains('Je confirme')").length)
            /** @sequence Confirmer l'annulation et effacer la recherche du Compte Plus */
            $j("a:contains('Je confirme')").click(() => {
                boiteComptePlus.expRecherche = 0;
                boiteComptePlus.recherche = "";
                boiteComptePlus.startRecherche = 0;
                boiteComptePlus.sauvegarder();
            });
        return this;
    }

    /**
     * Extrait et enregistre la recherche en cours dans la boîte Compte+.
     *
     * @private
     * @param {string} str - Texte de statut de la recherche affiché par la page.
     * @returns {Laboratoire} Instance courante pour le chaînage.
     */
    #saveRecherche(str) {
        let recherche = str.substring(2, str.indexOf("termin") - 1);
        if (recherche && !Utils.comptePlus && $j("#boiteComptePlus").length) {
            // La page fait foi : la recherche enregistrée dans la boîte est alignée sur celle
            // affichée par la page, afin que le timer corresponde toujours à la date de fin prévue
            boiteComptePlus.recherche = recherche.substr(0, 1).toUpperCase() + recherche.substr(1);
            boiteComptePlus.expRecherche = moment().add(parseInt(str.split(",")[0].split("(")[1]), 's');
            boiteComptePlus.startRecherche = moment();
            boiteComptePlus.sauvegarder().majRecherche();
        }
        return this;
    }
});
