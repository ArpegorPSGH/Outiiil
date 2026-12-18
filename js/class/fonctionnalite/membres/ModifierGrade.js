/**
 * ModifierGrade.js
 * Fonctionnalité d'alliance pour la modification des grades des membres de l'alliance.
 */
/**
 * Fonctionnalité d'alliance : Modification des grades des membres de l'alliance.
 *
 * @class ModifierGrade
 * @extends FonctionnaliteAlliance
 */
Utils.register(class ModifierGrade extends FonctionnaliteAlliance {
    /**
     * Historique des abréviations de la fonctionnalité.
     * @type {Array<string>}
     * @static
     */
    static ABREVIATIONS_HISTORY = ['MGR'];

    /**
     * Niveau de droit Outiiil requis pour cette fonctionnalité.
     * @type {string}
     * @static
     */
    static NIVEAU_DROIT_OUTIIIL_REQUIS = 'A';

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
            const pseudo = await j.lire('Pseudo');
            const id = await j.lire('Id');
            membresForumMap.set(pseudo, { joueur: j, id });
        }

        const pseudoColIndex = this.page.getColonneIndex('Pseudo');

        // Parcourir toutes les lignes pour ajouter l'icône de modification
        $j("#tabMembresAlliance tbody tr").each((i, elt) => {
            const pseudo = $j(elt).find(`td:eq(${pseudoColIndex})`).text().split(' ')[0];
            const data = membresForumMap.get(pseudo);

            if (data) {
                const premierTd = $j(elt).find('td:eq(0)');
                if (premierTd.find('img[alt="grade"]').length > 0) {
                    return;
                }
                const { joueur, id } = data;
                const bouton = $j(`<a href="#"><img src="${IMG_UTILITY}" alt="grade"/></a>`);
                /** @sequence Ouvrir la boîte de modification du grade du membre */
                bouton.onActionSecurisee('click', this, (e) => {
                    const boite = new BoiteGrade(joueur, this.page, id);
                    boite.afficher();
                });
                premierTd.append(bouton);
            }
        });
    }

});
