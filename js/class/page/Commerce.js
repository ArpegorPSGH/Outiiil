/*
 * Commerce.js
 * Page d'extension pour /commerce.php (étable, arrondi des convois, commandes et suivi Compte+).
 **********************************************************************/

/**
 * Classe de page pour `/commerce.php`.
 * Affiche la capacité de transport de l'étable, ajoute les boutons d'arrondi,
 * intègre la gestion des commandes/convois d'alliance et le suivi Compte+.
 *
 * @class Commerce
 * @extends Page
 */
Utils.register(class Commerce extends Page {
    /**
     * Motif d'URL Fourmizzz ciblé par la page.
     *
     * @static
     * @type {string}
     */
    static URIs = "/commerce.php";

    /**
     * Liste ordonnée des fonctionnalités locales et d'alliance exécutées au chargement de la page.
     *
     * @static
     * @type {Array<Function|typeof FonctionnaliteAlliance>}
     */
    static FONCTIONNALITES = [
        this.prototype.ajouterInfosEtable,
        this.prototype.ajouterBoutonsArrondi,
        this.prototype.plus,
        GererCommandes,
        AfficherConvois
    ];

    /**
     * Ajoute une ligne d'information sur le niveau d'étable et la capacité de transport par ouvrière.
     *
     * @async
     * @returns {Promise<void>}
     */
    async ajouterInfosEtable() {
        // La construction d'indice 11 correspond à l'étable à pucerons
        let constructions = await monProfilJoueur.lire('Niveaux Constructions');
        $j("form table").append(`<tr class='centre'><td colspan=6>Info : Niveau d'étable <strong>${constructions[11]}</strong>, 1 ouvrière peut transporter : <strong>${(10 + (constructions[11] / 2))}</strong> ressources.</td></tr>`);
    }

    /**
     * Ajoute les boutons pour arrondir les quantités de nourriture et de matériaux et recalcule le nombre d'ouvrières.
     *
     * @async
     * @returns {Promise<void>}
     */
    async ajouterBoutonsArrondi() {
        // Chargement unique du niveau d'étable avant l'attachement des écouteurs de clic
        const constructions = await monProfilJoueur.lire('Niveaux Constructions');
        const transportCapacity = 10 + (constructions[11] / 2);

        // Bouton d'arrondi pour la nourriture
        $j("#bouton_nourriture_max").html(`Nourriture donnée <span id="o_arrondirNou" class="gras small">arrondir...</span>`);
        /** @sequence Arrondir la nourriture donnée et ajuster les ouvrières du convoi */
        $j("#o_arrondirNou").click((e) => {
            e.preventDefault();
            const value = Math.floor($j("#nbNourriture").val());
            const nbMat = Math.floor($j("#nbMateriaux").val());
            const newValue = Utils.arrondiQuantite(value);
            $j("#input_nbNourriture").val(numeral(newValue).format());
            $j("#nbNourriture").val(newValue);
            $j("#input_nbOuvriere").val(numeral(Math.floor((newValue + nbMat) / transportCapacity)).format());
            $j("#nbOuvriere").val(Math.floor((newValue + nbMat) / transportCapacity));
            return false;
        });

        // Bouton d'arrondi pour les matériaux
        $j("#bouton_materiaux_max").html(`Matériaux donnés <span id="o_arrondirMat" class="gras small">arrondir...</span>`);
        /** @sequence Arrondir les matériaux donnés et ajuster les ouvrières du convoi */
        $j("#o_arrondirMat").click((e) => {
            e.preventDefault();
            const value = Math.floor($j("#nbMateriaux").val());
            const nbNou = Math.floor($j("#nbNourriture").val());
            const newValue = Utils.arrondiQuantite(value);
            $j("#input_nbMateriaux").val(numeral(newValue).format());
            $j("#nbMateriaux").val(newValue);
            $j("#input_nbOuvriere").val(numeral(Math.floor((newValue + nbNou) / transportCapacity)).format());
            $j("#nbOuvriere").val(Math.floor((newValue + nbNou) / transportCapacity));
            return false;
        });
    }

    /**
     * Ajoute les fonctionnalités de substitution Compte+ : autocomplétion du destinataire, retours et sauvegarde des convois.
     *
     * @returns {void}
     */
    plus() {
        if (Utils.comptePlus) return;

        // Autocomplétion des pseudos sur le champ destinataire
        $j("#pseudo_convoi").autocomplete({
            source: (request, response) => {
                Joueur.rechercher(request.term).then((data) => {
                    response(Utils.extraitRecherche(data, true, false));
                });
            },
            position: { my: "left top-5", at: "left bottom" },
            delay: 0,
            minLength: 3
        });

        // Extraction des convois en cours et affichage de leur heure de retour arrondie à la minute RC
        const listeConvoi = [];
        $j("#centre > strong").each((i, elt) => {
            if ($j(elt).next().text().indexOf("Retour") == -1) {
                const tempsRestant = Utils.timeToInt($j(elt).text().split("dans")[1].trim());
                $j(elt).after(`<span class='small'>- Retour le ${Utils.roundMinute(tempsRestant).format("D MMM YYYY à HH[h]mm")}</span>`);
            }
            const nombres = $j(elt).text().replace(/ /g, '').split("dans")[0].match(/^\d+|\d+\b|\d+(?=\w)/g);
            if (nombres) {
                const convoiData = {
                    "cible": $j(elt).find("a").text(),
                    "sens": $j(elt).text().includes("livrer"),
                    "nou": nombres[0],
                    "mat": nombres[1],
                    "exp": moment().add(Utils.timeToInt($j(elt).text().split("dans")[1].trim()), 's')
                };
                listeConvoi.push(convoiData);
            }
        });

        // Tri chronologique par date d'arrivée avant sauvegarde dans la boîte Compte+
        listeConvoi.sort((a, b) => moment(a.exp).diff(moment(b.exp)));
        this.#saveConvoi(listeConvoi);
    }

    /**
     * Enregistre la liste des convois dans la boîte Compte+ et met à jour son affichage.
     *
     * @private
     * @param {Array<{cible: string, sens: boolean, nou: string, mat: string, exp: moment.Moment}>} liste - Convois triés par date d'arrivée.
     * @returns {void}
     */
    #saveConvoi(liste) {
        if (boiteComptePlus) {
            boiteComptePlus.convoi = liste;
            boiteComptePlus.startConvoi = moment();
            boiteComptePlus.sauvegarder().majConvoi();
        }
    }
})
