import type { Noise } from "./Noise";
import { AMBER, BLUE, COLOR_COUNT, GREEN, INK, LINEAR, nearestColor, RED, SMOKE } from "./Palette";
import type { World } from "./World";
/** Outer to inner. */
const BOW = [RED + 4, AMBER + 2, AMBER + 4, GREEN + 3, BLUE + 4, BLUE + 2];
const BAND = 3;
const LEVELS = 8;
const AURORA_LIGHT = [LINEAR[GREEN + 3], LINEAR[BLUE + 3]] as const;
/** What a sky pixel becomes under light of one colour, for every level of strength. */
function tableFor(light: readonly [number, number, number], mode: "veil" | "glow"): Uint8Array {
    const table = new Uint8Array(LEVELS * COLOR_COUNT);
    for (let level = 0; level < LEVELS; level++) {
        const share = level / (LEVELS - 1);
        const keep = mode === "veil" ? 1 - share : 1;
        for (let color = 0; color < COLOR_COUNT; color++) {
            const [r, g, b] = LINEAR[color];
            table[level * COLOR_COUNT + color] = level === 0 ? color : nearestColor(r * keep + light[0] * share, g * keep + light[1] * share, b * keep + light[2] * share);
        }
    }
    return table;
}
/** Rare things in the sky of the menu: a rainbow, northern lights and a tornado far away. */
export class Phenomena {
    private readonly bowTables = BOW.map((color) => tableFor(LINEAR[color], "veil"));
    private readonly auroraTables = AURORA_LIGHT.map((light) => tableFor(light, "glow"));
    private readonly shade = tableFor(LINEAR[INK + 1], "veil");
    private readonly shine = tableFor(LINEAR[SMOKE + 5], "veil");
    /** Pixels of every band of the rainbow. It stands still while the camera pans. */
    private readonly bow: readonly (readonly number[])[];
    private readonly funnelX: number;
    constructor(private readonly world: World, private readonly noise: Noise) {
        const { random, stage } = world;
        this.bow = this.placeRainbow(stage.width * random.range(0.3, 0.7));
        this.funnelX = stage.width * random.range(0.25, 0.75);
    }
    /** Every strength 0..1. */
    draw(rainbow: number, aurora: number, tornado: number): void {
        if (rainbow > 0.03) {
            this.drawRainbow(rainbow);
        }
        if (aurora > 0.03) {
            this.drawAurora(aurora);
        }
        if (tornado > 0.1) {
            this.drawTornado(tornado);
        }
    }
    /** Only the sky takes on the colour, everything in front of it stays as it is. */
    private tint(at: number, table: Uint8Array, strength: number): void {
        const { pixels } = this.world.frame;
        const level = Math.min(LEVELS - 1, Math.round(strength * LEVELS));
        if (level > 0 && pixels[at] < COLOR_COUNT) {
            pixels[at] = table[level * COLOR_COUNT + pixels[at]];
        }
    }
    private placeRainbow(middle: number): number[][] {
        const { width, height, horizon } = this.world.stage;
        const bands: number[][] = BOW.map(() => []);
        for (let y = 0; y < horizon; y++) {
            for (let x = 0; x < width; x++) {
                const band = Math.floor((height * 0.58 - Math.hypot(x - middle, y - horizon - height * 0.12)) / BAND);
                bands[band]?.push(y * width + x);
            }
        }
        return bands;
    }
    private drawRainbow(strength: number): void {
        this.bow.forEach((pixels, band) => {
            const share = strength * (band === 0 || band === BOW.length - 1 ? 0.3 : 0.44);
            for (const at of pixels) {
                this.tint(at, this.bowTables[band], share);
            }
        });
    }
    private drawAurora(strength: number): void {
        const { noise } = this;
        const { stage, time } = this.world;
        const breath = strength * (0.8 + 0.2 * Math.sin(time * 0.6));
        for (let x = 0; x < stage.width; x++) {
            const u = x / stage.width;
            for (let curtain = 0; curtain < 2; curtain++) {
                const fold = noise.fbm(u * 3.2 + curtain * 17 + time * 0.012, time * 0.02 + curtain * 5, 2);
                const foot = stage.horizon * (0.42 + curtain * 0.26 + (fold - 0.5) * 0.7);
                const length = stage.horizon * (0.34 + noise.at(u * 9 + curtain * 31, 7 + time * 0.03) * 0.3);
                const rays = 0.2 + noise.at(u * 60 + fold * 9, 13 + time * 0.09) * 1.1;
                for (let y = Math.max(0, Math.ceil(foot - length)); y < foot + 3 && y < stage.horizon; y++) {
                    const rise = (foot - y) / length;
                    const light = rise < 0 ? 0.4 : (1 - rise) ** 1.4;
                    this.tint(y * stage.width + x, this.auroraTables[rise > 0.45 ? 1 : 0], breath * rays * light * (rise > 0.45 ? 1 : 0.62));
                }
            }
        }
    }
    /** Behind the city, in the colours of the sky it hangs from. */
    private drawTornado(strength: number): void {
        const { stage, time } = this.world;
        const base = this.funnelX + Math.sin(time * 0.05) * 26;
        const length = stage.horizon * Math.min(1, strength * 1.6);
        for (let y = 0; y < length; y++) {
            const height = 1 - y / stage.horizon;
            const middle = base + Math.sin(height * 3.4 + time * 0.5) * 6 * height + height * 22;
            const half = 2.5 + (height ** 2 * 26 + height ** 7 * 60) * strength;
            const cover = Math.min(1, (y / stage.horizon) * 3.2);
            for (let x = Math.max(0, Math.floor(middle - half)); x <= Math.min(stage.width - 1, middle + half); x++) {
                const across = Math.max(-1, Math.min(1, (x - middle) / half));
                const turn = this.noise.at(Math.asin(across) * 2.2 - time * 5 + 40, y * 0.11 + height * 5) - 0.5;
                const tone = 0.42 + across * 0.45 + turn * 0.9;
                this.tint(y * stage.width + x, tone > 0.2 ? this.shade : this.shine, cover * (tone > 0.2 ? Math.min(0.85, tone + 0.2) : 0.5 - tone * 0.5));
            }
        }
    }
}
