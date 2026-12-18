/**
 * DonneesPrivees.js
 * Fonctionnalité d'alliance pour la mise à jour de la colonne Grade dans le tableau des membres.
 */
/**
 * Fonctionnalité d'alliance : Mise à jour de la colonne Grade dans le tableau des membres de l'alliance.
 *
 * @class DonneesPrivees
 * @extends FonctionnaliteAlliance
 */
Utils.register(class DonneesPrivees extends FonctionnaliteAlliance {
    /**
     * Historique des abréviations de la fonctionnalité.
     * @type {Array<string>}
     * @static
     */
    static ABREVIATIONS_HISTORY = ['DPR'];

    /**
     * Exécute la fonctionnalité.
     * @override
     * @async
     * @returns {Promise<void>}
     */
    async run() {
        let membresForum;
        await this.executerTransaction(async () => {
            membresForum = await this.chargerObjetsForum(Joueur, false);
        });

        const membresForumMap = new Map();
        for (const j of membresForum) {
            membresForumMap.set(await j.lire('Pseudo'), j);
        }

        const initialPseudoColIndex = this.page.getColonneIndex('Pseudo');
        const initialRangColIndex = this.page.getColonneIndex('Rang');
        let gradeColIndex = this.page.getColonneIndex('Grade');

        if (gradeColIndex === -1) {
            // La colonne 'Grade' n'existe pas, on la crée
            console.log(`[${this.constructor.name}] Création de la colonne 'Grade'.`);
            $j('<th class="dt-head-center">Grade</th>').insertBefore($j(`#tabMembresAlliance thead tr th:eq(${initialRangColIndex})`));

            const promises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
                const row = $j(elt);
                const pseudo = row.find(`td:eq(${initialPseudoColIndex})`).text().split(' ')[0];
                const joueur = membresForumMap.get(pseudo);

                let grade = '';
                if (joueur) {
                    grade = await joueur.lire('Grade') || '';
                }
                const gradeCell = `<td align="center">${grade}</td>`;
                $j(gradeCell).insertBefore(row.find(`td:eq(${initialRangColIndex})`));
            }).get();

            await Promise.all(promises);
        } else {
            // La colonne 'Grade' existe, on la met à jour
            console.log(`[${this.constructor.name}] Mise à jour de la colonne 'Grade'.`);
            const promises = $j("#tabMembresAlliance tbody tr").map(async (i, elt) => {
                const row = $j(elt);
                const pseudo = row.find(`td:eq(${initialPseudoColIndex})`).text().split(' ')[0];
                const joueur = membresForumMap.get(pseudo);

                let grade = '';
                if (joueur) {
                    grade = await joueur.lire('Grade') || '';
                }
                row.find(`td:eq(${gradeColIndex})`).text(grade);
            }).get();

            await Promise.all(promises);
        }
    }
});
