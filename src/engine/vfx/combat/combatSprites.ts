import type { SpriteBank } from "../core/SpriteBank";
import { defineBlastSprites, type BlastSprites } from "./sprites/blastSprites";
import { defineFlashSprites, type FlashName, type FlashSprites } from "./sprites/muzzleSprites";
import { defineObjectSprites, type ObjectSprites } from "./sprites/objectSprites";
export interface CombatSprites extends BlastSprites, ObjectSprites {
    flash: Record<FlashName, FlashSprites>;
}
export function defineCombatSprites(bank: SpriteBank): CombatSprites {
    return { ...defineBlastSprites(bank), ...defineObjectSprites(bank), flash: defineFlashSprites(bank) };
}
