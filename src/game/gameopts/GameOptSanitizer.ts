import { clamp } from "@/util/math";
import { isNotNullOrUndefined } from "@/util/typeGuard";
import type { GameOpts } from "./GameOpts";
import { RANDOM_COLOR_ID, RANDOM_COUNTRY_ID, RANDOM_START_POS } from "./constants";
export class GameOptSanitizer {
    static sanitize(gameOpts: any, rules: any): void {
        const mpDialogSettings = rules.mpDialogSettings;
        gameOpts.credits = Math.floor(clamp(gameOpts.credits, mpDialogSettings.minMoney, mpDialogSettings.maxMoney));
        gameOpts.gameSpeed = Math.floor(clamp(gameOpts.gameSpeed, 0, 6));
        gameOpts.unitCount = Math.floor(clamp(gameOpts.unitCount, mpDialogSettings.minUnitCount, mpDialogSettings.maxUnitCount));
    }
    /** What does not exist in these rules or on this map becomes random: the choice of one player must not end the match of all. */
    static sanitizeChoices({ humanPlayers, aiPlayers }: GameOpts, countries: number, colors: number, startLocations: number): void {
        for (const player of [...humanPlayers, ...aiPlayers].filter(isNotNullOrUndefined)) {
            if (player.countryId >= countries) {
                player.countryId = RANDOM_COUNTRY_ID;
            }
            if (player.colorId >= colors) {
                player.colorId = RANDOM_COLOR_ID;
            }
            if (player.startPos >= startLocations) {
                player.startPos = RANDOM_START_POS;
            }
        }
    }
}
