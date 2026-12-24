import { createHollows, layers, NOISE_SEED, NOISE_SIZE, spread } from "@/game/weather/hollows";
import { VfxRandom } from "../core/VfxRandom";
export { NOISE_SIZE, NOISE_TEXEL } from "@/game/weather/hollows";
/** The channel for hollows as the shader sees it, 0 (deepest) to 1. The rules know them too: current runs through puddles. */
export { getHollow as hollowNoise } from "@/game/weather/hollows";
let noise: Uint8Array | undefined;
/**
 * Tiling noise for the ground, four channels from 0 to 255: broad hollows (where puddles
 * form), patches of snow and grass, snow drifts lit from the top left, single grains.
 */
export function getTerrainNoise(): Uint8Array {
    return (noise ??= createTerrainNoise());
}
function createTerrainNoise(): Uint8Array {
    const random = new VfxRandom(NOISE_SEED);
    const hollows = createHollows(random);
    const patches = spread(layers(random, [[16, 1], [32, 0.7], [64, 0.5], [128, 0.3]]));
    const drifts = layers(random, [[16, 1], [32, 0.5], [64, 0.25]]);
    const lit = new Float32Array(drifts.length);
    for (let y = 0; y < NOISE_SIZE; y++) {
        for (let x = 0; x < NOISE_SIZE; x++) {
            // Light comes from the side of smaller x: ground that rises away from it is bright.
            lit[x + y * NOISE_SIZE] = drifts[((x + 2) & 255) + y * NOISE_SIZE] - drifts[((x - 2) & 255) + y * NOISE_SIZE];
        }
    }
    const shades = spread(lit);
    const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
    for (let i = 0; i < shades.length; i++) {
        data[i * 4] = hollows[i];
        data[i * 4 + 1] = patches[i] * 255;
        data[i * 4 + 2] = shades[i] * 255;
        data[i * 4 + 3] = random.next() * 255;
    }
    return data;
}
