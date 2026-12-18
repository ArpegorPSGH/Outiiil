/**
 * JoueursExterieurs.js
 * Fonctionnalité d'alliance pour l'ajout des joueurs hébergés à l'extérieur dans le tableau des membres.
 */
/**
 * Fonctionnalité d'alliance : Ajout des joueurs hébergés à l'extérieur dans le tableau des membres de l'alliance.
 *
 * @class JoueursExterieurs
 * @extends FonctionnaliteAlliance
 */
Utils.register(class JoueursExterieurs extends FonctionnaliteAlliance {
    /**
     * Historique des abréviations de la fonctionnalité.
     * @type {Array<string>}
     * @static
     */
    static ABREVIATIONS_HISTORY = ['JEX'];

    /**
     * Exécute la fonctionnalité.
     * @override
     * @async
     * @returns {Promise<void>}
     */
    async run() {
        await this.page.synchroniserJoueursDepuisDOM();
        const joueursDejaDansTableau = Object.keys(this.page._alliance.joueurs);
        let tousLesMembres;
        await this.executerTransaction(async () => {
            tousLesMembres = await this.chargerObjetsForum(Joueur, false, { utiliserExport: false });
        });
        const tousLesMembresMap = new Map();
        for (const m of tousLesMembres) {
            tousLesMembresMap.set(await m.lire('Pseudo'), m);
        }

        const membresExterieurs = [];
        for (const membre of tousLesMembres) {
            if (!joueursDejaDansTableau.includes(await membre.lire('Pseudo'))) {
                membresExterieurs.push(membre);
            }
        }
        console.log('membresExterieurs: ', membresExterieurs);

        if (membresExterieurs.length > 0) {

            const pseudoColIndex = this.page.getColonneIndex('Pseudo');
            let tagAllianceColIndex = this.page.getColonneIndex('Tag Alliance');

            if (tagAllianceColIndex === -1) {
                // Créer la colonne "Tag Alliance" juste après "Pseudo"
                $j('<th>Tag Alliance</th>').insertAfter($j(`#tabMembresAlliance thead tr th:eq(${pseudoColIndex})`));
                tagAllianceColIndex = pseudoColIndex + 1;
                console.log(`[${this.constructor.name}] Colonne 'Tag Alliance' créée.`);
            }

            // Peupler la colonne pour tous les joueurs déjà dans le tableau
            const promises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
                const row = $j(elt);
                const pseudo = row.find(`td:eq(${pseudoColIndex})`).text().split(' ')[0];
                const joueur = tousLesMembresMap.get(pseudo);

                let tag = '';
                if (joueur) {
                    const tagBrut = await joueur.lire('Tag Alliance');
                    if (tagBrut) {
                        tag = `<a href="classementAlliance.php?alliance=${encodeURIComponent(tagBrut)}" target="_blank">${tagBrut}</a>`;
                    }
                }
                const tagCell = `<td align="center">${tag}</td>`;
                $j(tagCell).insertAfter(row.find(`td:eq(${pseudoColIndex})`));
            }).get();
            await Promise.all(promises);

            // Ajouter les lignes des joueurs extérieurs
            const headers = [];
            $j("#tabMembresAlliance thead tr th").each(function () {
                headers.push($j(this).text().trim());
            });

            for (const membre of membresExterieurs) {
                const $corps = await membre.afficherCorps(headers);
                $j("#tabMembresAlliance tbody").append($corps);
                const pseudo = await membre.lire('Pseudo');
                console.log(`[${this.constructor.name}] Ligne ajoutée pour le joueur ${pseudo}.`);
            }
        } else {
            console.log(`[${this.constructor.name}] Aucun joueur extérieur à ajouter.`);
        }
    }
});
