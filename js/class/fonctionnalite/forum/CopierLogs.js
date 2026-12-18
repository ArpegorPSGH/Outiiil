/*
 * CopierLogs.js
 * Hraesvelg
 **********************************************************************/

/**
 * Fonctionnalité d'alliance : Copie ordonnée des logs du forum dans le presse-papier.
 *
 * @class CopierLogs
 * @extends FonctionnaliteAlliance
 */
Utils.register(class CopierLogs extends FonctionnaliteAlliance {

    /**
     * Historique des abréviations de la fonctionnalité.
     * @type {Array<string>}
     * @static
     */
    static ABREVIATIONS_HISTORY = ['CLF'];

    /**
     * Niveau de droit Outiiil requis pour cette fonctionnalité.
     * @type {string}
     * @static
     */
    static NIVEAU_DROIT_OUTIIIL_REQUIS = 'A';

    /**
     * Clé de permission Fourmizzz requise.
     * @type {string}
     * @static
     */
    static NIVEAU_DROIT_FOURMIZZZ_REQUIS = 'Administrer le forum';

    /**
     * Point d'entrée principal de la fonctionnalité.
     * @override
     * @async
     * @returns {Promise<void>}
     */
    async run() {
        const elementActive = $j("#alliance").find("span[class^='forum'][class$='ligne_paire']");
        const estSurLogsOutiiil = elementActive.html() === "Logs Outiiil";

        if (estSurLogsOutiiil) {
            if ($j("#form_cat").length && !$j("#o_copierLogs").length) {
                $j("#form_cat td:last")
                    .prepend(`<img class="cursor" id="o_copierLogs" src="${IMG_COPIER}" height="16" alt="copier" title="Copier les logs sélectionnés dans le presse-papier"/>`);

                /** @sequence Copier les logs sélectionnés dans le presse-papier */
                $j("#o_copierLogs").click(async (e) => {
                    const sujetsCoches = $j("#form_cat tr:gt(0) input[name='topic[]']:checked");

                    if (!sujetsCoches.length) {
                        return;
                    }

                    try {
                        let contenuGlobal = "";

                        for (let i = 0; i < sujetsCoches.length; i++) {
                            const idSujet = parseInt($j(sujetsCoches[i]).val(), 10);
                            if (!idSujet) continue;

                            const { titre, messages } = await AccesForum.consulterSujetAvecMessagesEtIds(idSujet);

                            if (titre !== null && Array.isArray(messages)) {
                                messages.sort((a, b) => a.id - b.id);

                                if (contenuGlobal.length > 0) {
                                    contenuGlobal += "\n\n";
                                }
                                contenuGlobal += titre + "\n";
                                contenuGlobal += messages.map(m => m.contenu).join("\n");
                            }
                        }

                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            await navigator.clipboard.writeText(contenuGlobal);
                        } else {
                            const $temp = $j("<textarea>")
                                .val(contenuGlobal)
                                .appendTo("body")
                                .select();
                            document.execCommand("copy");
                            $temp.remove();
                        }

                        $j.toast({
                            ...TOAST_SUCCESS,
                            text: sujetsCoches.length > 1 ? "Les logs ont été copiés dans le presse-papier." : "Le log a été copié dans le presse-papier."
                        });
                    } catch (error) {
                        console.error("[CopierLogs] Erreur lors de la copie des logs :", error);
                        $j.toast({
                            ...TOAST_ERROR,
                            text: "Une erreur est survenue lors de la copie des logs."
                        });
                    }
                });
            }
        }
    }
});
