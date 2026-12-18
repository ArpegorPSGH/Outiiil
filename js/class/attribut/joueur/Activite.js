/*
 * Activite.js
 * Attribut du joueur donnant l'activité (actif, vacances, etc.).
 **********************************************************************/

/**
 * Attribut du joueur donnant l'activité (actif, vacances, etc.).
 *
 * @class Activite
 * @extends AttributObjet
 */
Utils.register(class Activite extends AttributObjet {
    /**
     * Historique des libellés d'en-tête de la colonne.
     *
     * @type {Array<string>}
     * @static
     */
    static NOM_AFFICHAGE = ['Activité'];

    /**
     * Valeur courante de l'attribut.
     *
     * @type {string}
     */
    valeur = '';

    /**
     * Modifie la valeur de l'activité du joueur.
     * Accepte une chaîne d'activité directe ('actif', 'vacances', etc.)
     * ou une URL/tag HTML d'image et la convertit.
     *
     * @async
     * @override
     * @param {string|object} nouvelleValeur - La nouvelle valeur d'activité.
     * @returns {Promise<Boolean>} Vrai si la modification a réussi.
     */
    async ecrire(nouvelleValeur) {
        let valeurNormalisee = nouvelleValeur;
        if (typeof nouvelleValeur === 'object' && nouvelleValeur !== null && typeof nouvelleValeur.attr === 'function') {
            // Objet jQuery : extraire le src
            valeurNormalisee = this.#convertirImageEtatEnString(nouvelleValeur.attr('src'));
        } else if (typeof nouvelleValeur === 'string' && nouvelleValeur.includes('images/icone')) {
            // URL d'image ou balise HTML img
            const srcMatch = nouvelleValeur.match(/src=['"]([^'"]*)['"]/);
            const src = srcMatch ? srcMatch[1] : nouvelleValeur;
            valeurNormalisee = this.#convertirImageEtatEnString(src);
        }

        return await super.ecrire(valeurNormalisee);
    }

    /**
     * Convertit une URL d'image de pastille d'activité en sa chaîne d'activité correspondante.
     * @param {string} imageUrl - L'URL de l'image.
     * @returns {string} La chaîne d'activité ou chaîne vide si non reconnue.
     * @private
     */
    #convertirImageEtatEnString(imageUrl) {
        let normalizedUrl = imageUrl;
        const absoluteMatch = imageUrl.match(/https?:\/\/[^/]+(\/images\/icone\/[^'"]*\.gif)/);
        if (absoluteMatch) {
            normalizedUrl = absoluteMatch[1];
        }

        const _getSrc = (tag) => {
            const m = tag.match(/src=['"]([^'"]*)['"]/);
            return m ? m[1] : '';
        };

        if (normalizedUrl.includes(_getSrc(IMG_ACTIF))) return 'actif';
        if (normalizedUrl.includes(_getSrc(IMG_INACTIF_3))) return 'inactif_3_jours';
        if (normalizedUrl.includes(_getSrc(IMG_INACTIF_10))) return 'inactif_10_jours';
        if (normalizedUrl.includes(_getSrc(IMG_VACANCES))) return 'vacances';
        if (normalizedUrl.includes(_getSrc(IMG_BANNI))) return 'banni';
        console.warn(`[Activite] Image d'activité non reconnue: ${imageUrl}.`);
        return '';
    }
});
