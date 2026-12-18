/*
 * Construction.js
 * Page d'extension pour /construction.php (synchronisation des niveaux, rentabilité d'étable et suivi Compte+).
 **********************************************************************/

/**
 * Classe de page pour `/construction.php`.
 * Met à jour les niveaux de constructions du joueur, ajoute l'infobulle de rentabilité
 * de l'étable à pucerons et suit la construction en cours pour Compte+.
 *
 * @class Construction
 * @extends Page
 */
Utils.register(class Construction extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {string}
     */
    static URIs = "/construction.php";

    /**
     * Liste ordonnée des fonctionnalités locales exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function>}
     */
    static FONCTIONNALITES = [
        this.prototype.recuperationConstruction,
        this.prototype.titleEtable,
        this.prototype.plus,
    ];

    /**
     * Relève les niveaux de constructions affichés sur la page et les persiste dans le profil local.
     *
     * @async
     * @returns {Promise<void>}
     */
    async recuperationConstruction() {
        // Extraction des 13 niveaux de constructions depuis le DOM
        let niveau = new Array(13);
        $j(".ligneAmelioration").each((i, elt) => { niveau[i] = parseInt($j(elt).find(".niveau_amelioration").text().split(" ")[1]); });
        let constructions = await monProfilJoueur.lire('Niveaux Constructions');
        if (niveau.join(",") != constructions.join(",")) {
            constructions = niveau;
            await monProfilJoueur.ecrire("Niveaux Constructions", constructions);
        }
        // La sauvegarde est toujours effectuée : le localStorage doit refléter l'état réel du jeu,
        // même si la valeur en mémoire était déjà identique (sinon le niveau périmé est conservé)
        await monProfilJoueur.enregistrerLocalStorage();
    }

    /**
     * Ajoute une infobulle détaillant la rentabilité du prochain niveau de l'étable à pucerons.
     *
     * @async
     * @returns {Promise<Construction|undefined>} Instance courante, ou `undefined` si la construction est déjà lancée/bloquée.
     */
    async titleEtable() {
        if ($j(".desciption_amelioration:eq(11) table").find(".verificationOK").length) return;
        // La recherche d'indice 4 donne le coût en ouvrières (technique d'élevage / bouclier de ponte) et la construction 11 l'étable
        let recherche = await monProfilJoueur.lire('Niveaux Recherches');
        let constructions = await monProfilJoueur.lire('Niveaux Constructions');
        let ouvDispo = Utils.ouvrieres - Utils.terrain, perte = 80 * Math.pow(2, recherche[4]);
        let title = `<table>
            <tr><td>Ouvrières</td><td class='right'>${numeral(Utils.ouvrieres).format()}</td></tr>
            <tr><td>Disponible</td><td class='right'>${numeral(ouvDispo).format()}</td></tr>
            <tr><td>Capacité de livraison actuelle</td><td class='right'>${numeral(ouvDispo * (10 + (constructions[11] / 2))).format()}</td></tr>
            <tr><td>Perte ouvrières pour niveau ${(constructions[11] + 1)}</td><td class='right'>${numeral(perte).format()}</td></tr>
            <tr><td>Capacité de livraison niveau suivant</td><td class='right' style='padding-left:10px'>${numeral((ouvDispo - perte) * (10 + ((constructions[11] + 1) / 2))).format()}</td></tr>
            <tr><td>Seuil rentabilité ouvrière</td><td class='right gras' style='padding-left:10px'>${numeral((21 + constructions[11]) * 40 * Math.pow(2, (constructions[11] + 3))).format()}</td></tr>
            </table>`;
        $j(".cout_amelioration:eq(11) table").prepend("<tr class='centre'><td colspan='2' id='o_rentabiliteEtable' title=''>Rentabilité</td></tr>");
        $j("#o_rentabiliteEtable").tooltip({
            position: { my: "right+15 center", at: "left center" },
            content: title,
            tooltipClass: "ui-tooltip-brown ui-tooltip-lightBrown"
        });
        return this;
    }

    /**
     * Ajoute la fonctionnalité de substitution Compte+ : affiche la date de fin et suit la construction en cours.
     *
     * @returns {Construction|undefined} Instance courante, ou `undefined` si Compte+ est actif.
     */
    plus() {
        if (Utils.comptePlus) return;
        // Affichage de la date de fin arrondie à la minute RC si une construction est en cours
        let str = $j("#centre > strong").text();
        let temps = parseInt(str.split(',')[0].split('(')[1]);
        if ($j("#centre > strong").length && !isNaN(temps))
            $j("#centre > strong").after(`<span class='small'> Terminé le ${Utils.roundMinute(temps).format("D MMM YYYY à HH[h]mm")}</span>`);
        // Synchronisation de la construction en cours avec la boîte Compte+
        this.#saveConstruction(str);
        // Réinitialisation dans la boîte Compte+ lors de l'annulation de la construction
        if ($j("a:contains('Annuler')").length)
            /** @sequence Annuler la construction et l'effacer du Compte Plus */
            $j("a:contains('Annuler')").click((e) => {
                boiteComptePlus.expConstruction = 0;
                boiteComptePlus.construction = "";
                boiteComptePlus.startConstruction = 0;
                boiteComptePlus.sauvegarder();
            });
        return this;
    }

    /**
     * Sauvegarde la construction en cours dans la boîte Compte+ si présente.
     *
     * @private
     * @param {string} str - Texte de statut de la construction affiché par la page.
     * @returns {Construction} Instance courante.
     */
    #saveConstruction(str) {
        let construction = str.substring(2, str.indexOf("se termine") - 1);
        if (construction && !Utils.comptePlus && $j("#boiteComptePlus").length) {
            // La page fait foi : la construction enregistrée dans la boîte est alignée sur celle
            // affichée par la page, afin que le timer corresponde toujours à la date de fin prévue
            boiteComptePlus.construction = construction.substr(0, 1).toUpperCase() + construction.substr(1);
            boiteComptePlus.expConstruction = moment().add(parseInt(str.split(',')[0].split('(')[1]), 's');
            boiteComptePlus.startConstruction = moment();
            boiteComptePlus.sauvegarder().majConstruction();
        }
        return this;
    }
})
