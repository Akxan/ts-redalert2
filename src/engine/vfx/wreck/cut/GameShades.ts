const REMAP_START = 16;
const REMAP_END = 32;
const LIGHT_STEPS = 8;
const LIGHT_MAX = 1.3;
const SOOT_STEPS = 4;
const SOOT = [30, 27, 25];
/** Bare metal without paint, from black with soot to almost clean. */
const METAL = [[34, 31, 28], [50, 46, 43], [72, 67, 62], [98, 92, 86]];
/**
 * Darker, brighter and sooty versions of palette indices within the same palette of the game.
 * Indices of the player's colour stay among each other, so one picture serves all players.
 */
export class GameShades {
    private red = new Uint8Array(256);
    private green = new Uint8Array(256);
    private blue = new Uint8Array(256);
    private cache = new Uint8Array(256 * LIGHT_STEPS * SOOT_STEPS);
    private metal: number[];
    constructor(getColor: (index: number) => number) {
        for (let index = 0; index < 256; index++) {
            const color = getColor(index);
            this.red[index] = color >> 16;
            this.green[index] = color >> 8;
            this.blue[index] = color;
        }
        this.metal = METAL.map(([red, green, blue]) => this.findNearest(red, green, blue));
    }
    /**
     * @param light 1 leaves the colour as it is, up to 1.3
     * @param soot 0 = clean, 1 = black with soot
     */
    shade(index: number, light: number, soot: number = 0): number {
        const lightStep = Math.min(LIGHT_STEPS - 1, Math.max(0, Math.round((light / LIGHT_MAX) * (LIGHT_STEPS - 1))));
        const sootStep = Math.min(SOOT_STEPS - 1, Math.max(0, Math.round(soot * (SOOT_STEPS - 1))));
        const key = index + 256 * (lightStep + LIGHT_STEPS * sootStep);
        return (this.cache[key] ||= this.find(index, (lightStep / (LIGHT_STEPS - 1)) * LIGHT_MAX, sootStep / (SOOT_STEPS - 1)));
    }
    /** For edges and backs of broken things. `tone` 0 is the darkest, 3 the brightest. */
    getMetal(tone: number): number {
        return this.metal[Math.min(METAL.length - 1, Math.max(0, Math.round(tone)))];
    }
    /** 0 to 1. */
    getBrightness(index: number): number {
        return (this.red[index] * 0.3 + this.green[index] * 0.59 + this.blue[index] * 0.11) / 255;
    }
    private find(index: number, light: number, soot: number): number {
        if (index >= REMAP_START && index < REMAP_END && soot < 0.9) {
            const brightness = (1 - (index - REMAP_START) / 17) * light * (1 - soot * 0.75);
            return Math.min(REMAP_END - 1, Math.max(REMAP_START, Math.round(REMAP_START + (1 - brightness) * 17)));
        }
        const mix = (value: number, sootValue: number) => Math.min(255, value * light) * (1 - soot * 0.85) + sootValue * light * soot * 0.85;
        return this.findNearest(mix(this.red[index], SOOT[0]), mix(this.green[index], SOOT[1]), mix(this.blue[index], SOOT[2]));
    }
    private findNearest(red: number, green: number, blue: number): number {
        let best = 1;
        let nearest = Infinity;
        for (let index = 1; index < 256; index++) {
            if (index === REMAP_START) {
                index = REMAP_END;
            }
            const distance = 3 * (this.red[index] - red) ** 2 + 4 * (this.green[index] - green) ** 2 + 2 * (this.blue[index] - blue) ** 2;
            if (distance < nearest) {
                nearest = distance;
                best = index;
            }
        }
        return best;
    }
}
