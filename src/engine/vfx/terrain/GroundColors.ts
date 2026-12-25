import { Surface } from "../core/GroundModel";
export const KINDS = 7;
/** A picture of ground as the sorter sees it. */
export interface ColorSample {
    /** How often each palette colour occurs in it, 256 values. */
    counts: Float64Array;
    /** Those that do, in rising order and without 0, where nothing is. */
    colors: readonly number[];
    /** What the map says about the tile: how likely each `Surface` is in it. */
    expected: Float64Array;
}
interface Colors {
    getColor(index: number): { r: number; g: number; b: number };
}
/** Typical colour of a kind of ground: lightness, hue in degrees, strength of the colour, and how far they spread. */
interface Anchor {
    light: number;
    hue: number;
    chroma: number;
    spread: number;
    lightSpread: number;
}
const ANCHORS: [Surface, Anchor][] = [
    [Surface.Soil, { light: 0.42, hue: 68, chroma: 0.1, spread: 0.032, lightSpread: 0.17 }],
    [Surface.Grass, { light: 0.45, hue: 125, chroma: 0.16, spread: 0.048, lightSpread: 0.3 }],
    [Surface.Hard, { light: 0.5, hue: 88, chroma: 0.012, spread: 0.018, lightSpread: 0.3 }],
    [Surface.Rock, { light: 0.5, hue: 72, chroma: 0.04, spread: 0.02, lightSpread: 0.25 }],
    [Surface.Sand, { light: 0.74, hue: 81, chroma: 0.075, spread: 0.035, lightSpread: 0.14 }],
    [Surface.Snow, { light: 0.9, hue: 250, chroma: 0.02, spread: 0.028, lightSpread: 0.14 }],
    // Shadows on snow.
    [Surface.Snow, { light: 0.62, hue: 258, chroma: 0.065, spread: 0.025, lightSpread: 0.14 }],
    // From the green of a river to the blue of the sea.
    [Surface.Water, { light: 0.4, hue: 215, chroma: 0.12, spread: 0.05, lightSpread: 0.24 }],
    [Surface.Water, { light: 0.35, hue: 255, chroma: 0.22, spread: 0.07, lightSpread: 0.24 }],
];
/** No colour rules a kind out completely. */
const DOUBT = 0.004;
/** Passes over the pictures, and how much a typical colour counts against what they show. */
const ROUNDS = 4;
const ANCHOR_WEIGHT = 0.25;
const TILE_WEIGHT = 0.5;
/** Samples of a colour, about a third of a picture. */
const RARE = 300;
/**
 * Tells what a palette colour means on this map. Hues give a first idea that fits every palette;
 * then the pictures themselves say which colours belong together: a dark brown that only turns up in
 * meadows is a shadow in the grass, the same brown among other browns is earth.
 */
export class GroundColors {
    /** How much oftener a kind uses a colour than others do, `KINDS` values per colour. */
    private fits: Float64Array;
    private readonly typical: Float64Array;
    private readonly judged = new Float64Array(256 * KINDS);
    private readonly own = new Float64Array(KINDS);
    private readonly found = new Float64Array(KINDS);
    constructor(palette: Colors, samples: readonly ColorSample[]) {
        this.typical = createTypicalFits(palette);
        this.fits = this.typical;
        for (let round = 0; round < ROUNDS; round++) {
            this.learn(samples);
        }
    }
    /**
     * Likelihood of every kind for every colour in this picture, `KINDS` values per colour that add up to 1.
     * The array is good until the next call, and only for the colours of the picture.
     */
    judge({ counts, colors, expected }: ColorSample): Float64Array {
        const { judged, own, found, fits } = this;
        own.set(expected);
        // What most of the picture shows makes the rest of it clearer.
        for (let round = 0; round < 2; round++) {
            found.fill(0);
            let total = 0;
            for (const color of colors) {
                const at = color * KINDS, count = counts[color];
                let sum = 0;
                for (let kind = 0; kind < KINDS; kind++) {
                    sum += judged[at + kind] = fits[at + kind] * own[kind];
                }
                for (let kind = 0; kind < KINDS; kind++) {
                    judged[at + kind] /= sum;
                    found[kind] += judged[at + kind] * count;
                }
                total += count;
            }
            for (let kind = 0; kind < KINDS; kind++) {
                own[kind] = expected[kind] * TILE_WEIGHT + (found[kind] / Math.max(1, total)) * (expected[kind] ? 1 - TILE_WEIGHT : 0);
            }
        }
        return judged;
    }
    private learn(samples: readonly ColorSample[]): void {
        const uses = new Float64Array(256 * KINDS);
        const totals = new Float64Array(KINDS);
        for (const sample of samples) {
            const judged = this.judge(sample);
            for (const color of sample.colors) {
                for (let kind = 0; kind < KINDS; kind++) {
                    const use = judged[color * KINDS + kind] * sample.counts[color];
                    uses[color * KINDS + kind] += use;
                    totals[kind] += use;
                }
            }
        }
        const all = totals.reduce((sum, value) => sum + value, 0);
        this.fits = this.typical.map((typical, index) => {
            const kind = index % KINDS;
            const use = uses.subarray(index - kind, index - kind + KINDS).reduce((sum, value) => sum + value, 0);
            // Little can be learned from a kind that the map hardly has.
            const fit = use ? (uses[index] / use) * (all / (totals[kind] + RARE)) : typical;
            return typical * ANCHOR_WEIGHT + fit * (1 - ANCHOR_WEIGHT);
        });
    }
}
function createTypicalFits(palette: Colors): Float64Array {
    const fits = new Float64Array(256 * KINDS);
    for (let color = 0; color < 256; color++) {
        const [light, x, y] = toTint(palette.getColor(color));
        // Hardly anything can be told from the hue of a very dark colour.
        const trust = light / (light + 0.1);
        const at = color * KINDS;
        fits.fill(DOUBT, at, at + KINDS);
        for (const [kind, { hue, chroma, spread, light: usual, lightSpread }] of ANCHORS) {
            const angle = (hue * Math.PI) / 180;
            const way = ((x - Math.cos(angle) * chroma) ** 2 + (y - Math.sin(angle) * chroma) ** 2) / spread ** 2;
            fits[at + kind] = Math.max(fits[at + kind], Math.exp(-0.5 * trust * (way + ((light - usual) / lightSpread) ** 2)));
        }
        const sum = fits.subarray(at, at + KINDS).reduce((all, fit) => all + fit, 0);
        for (let kind = 0; kind < KINDS; kind++) {
            fits[at + kind] *= KINDS / sum;
        }
    }
    return fits;
}
/** Lightness, and the colour compared with it, in OKLab. Light and shade change the second part little. */
function toTint({ r, g, b }: { r: number; g: number; b: number }): [number, number, number] {
    const [red, green, blue] = [r, g, b].map((part) => (part <= 10 ? part / 3294.6 : ((part / 255 + 0.055) / 1.055) ** 2.4));
    const l = Math.cbrt(0.4122 * red + 0.5363 * green + 0.0514 * blue);
    const m = Math.cbrt(0.2119 * red + 0.6807 * green + 0.1074 * blue);
    const s = Math.cbrt(0.0883 * red + 0.2817 * green + 0.63 * blue);
    const light = 0.2105 * l + 0.7936 * m - 0.0041 * s;
    return [light, (1.978 * l - 2.4286 * m + 0.4506 * s) / (light + 0.08), (0.0259 * l + 0.7828 * m - 0.8087 * s) / (light + 0.08)];
}
