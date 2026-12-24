import { Family, RAMPS, type VfxPalette } from "../core/VfxPalette";
import { MUD_TONES } from "../terrain/terrainTones";
export interface CombatPalettes {
    /** Wet soil. */
    mud: number;
    /** Dry dust in the air: paler than the soil it comes from. */
    dust: number;
    /** Smoke with fire inside: the shaded sides glow, the lit ones are sooty. */
    ember: number;
    /** Burnt out fire: grey smoke with a last glow in its gaps. */
    soot: number;
    /** Empty cartridges. */
    brass: number;
    /** Light over a wide area that fades to nothing at its edge. */
    glare: number;
}
export function addCombatPalettes(palette: VfxPalette): CombatPalettes {
    const { amber, earth, fire, ink, smoke } = RAMPS;
    return {
        mud: palette.addRamp("combatMud", [MUD_TONES[1], MUD_TONES[3], MUD_TONES[4], MUD_TONES[5]]) ?? palette.row("dust"),
        dust: palette.addRamp("combatDust", [earth[1], earth[2], earth[2], smoke[3], smoke[4], smoke[4], smoke[5], earth[5]]) ?? palette.row("sand"),
        ember: palette.addRamp("combatEmber", [fire[4], fire[3], fire[2], fire[1], smoke[2], smoke[3], smoke[4], smoke[5]]) ?? palette.row("oil"),
        soot: palette.addRamp("combatSoot", [smoke[2], smoke[3], smoke[3], fire[1], fire[2], fire[3], fire[4], fire[5]], Family.Fire) ?? palette.row("burn"),
        brass: palette.addRamp("combatBrass", [earth[0], earth[1], earth[2], earth[3], amber[1], earth[4], earth[5], amber[4]]) ?? palette.row("gold"),
        glare: palette.addRamp("combatGlare", [ink[1], earth[1], amber[0], amber[1], amber[2], amber[3], amber[4], amber[5]]) ?? palette.row("gold"),
    };
}
