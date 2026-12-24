import type { Frame } from "./Frame";
import type { Ground } from "./Ground";
import { BANK_SHIFT, BAYER8, Bank, BLUE, SNOW, SMOKE } from "./Palette";
import type { Stage } from "./Stage";
const RIPPLE_STEPS = 32;
const RIPPLE = Int8Array.from({ length: RIPPLE_STEPS }, (_, i) => Math.round(Math.sin((i / RIPPLE_STEPS) * Math.PI * 2) * 1.6));
/**
 * River and puddles. They mirror the finished picture, so flashes, fires and lightning show up in them
 * without any extra drawing.
 */
export class Water {
    constructor(private readonly stage: Stage, private readonly ground: Ground) {
    }
    /**
     * @param base the picture without moving things: whatever differs from it stands on the ground and gets its own reflection
     * @param wetness 0 dry .. 1 downpour, decides which puddles exist
     * @param glint 0..1 how strongly the surface sparkles
     */
    draw(frame: Frame, base: Uint8Array, camera: number, time: number, wetness: number, glint: number): void {
        const { stage, ground } = this;
        const { width, height, lit, pixels, waterTable } = frame;
        const { depth, bitmap } = ground;
        const level = Math.round(wetness * 254) + 1;
        // Far things mirror at the foot of the ruins, units of the front lane at their tracks.
        const farAxis = stage.ruins.ground * 2 + 1;
        const nearAxis = stage.front.ground * 2 + 5;
        const flow = time * 9;
        for (let y = stage.ruins.ground + 5; y < height; y++) {
            const offset = ground.offset(y, camera);
            const river = y >= stage.shore - 6;
            const wave = river
                ? RIPPLE[(Math.floor(flow + y * 5.3) & (RIPPLE_STEPS - 1))] + (y & 1 ? RIPPLE[(Math.floor(flow * 0.6 + y * 11) & (RIPPLE_STEPS - 1))] : 0)
                : 0;
            const farRow = farAxis - y;
            const nearRow = nearAxis - y;
            for (let x = 0; x < width; x++) {
                const wet = depth[offset + x];
                if (wet === 0 || wet > level) {
                    continue;
                }
                const at = y * width + x;
                // Something stands in front of the water.
                if ((pixels[at] & 63) !== bitmap.data[offset + x] || pixels[at] >> BANK_SHIFT === Bank.Air) {
                    continue;
                }
                if (wet !== 1 && wet > level - 14) {
                    lit[at] = waterTable[lit[at]];
                    continue;
                }
                const sx = Math.min(width - 1, Math.max(0, x + wave));
                const near = nearRow * width + sx;
                const source = nearRow > stage.ruins.ground && pixels[near] !== base[near] ? near : farRow * width + sx;
                lit[at] = waterTable[lit[source]];
            }
            if (river && glint > 0) {
                this.sparkle(lit, pixels, y, offset, time, glint);
            }
        }
    }
    /** Short horizontal glints that travel with the current. */
    private sparkle(lit: Uint8Array, pixels: Uint8Array, y: number, offset: number, time: number, glint: number): void {
        const { width } = this.stage;
        const { depth, bitmap } = this.ground;
        const row = y * 7919;
        const step = Math.floor(time * 5 + (row % 97) / 97);
        const count = 1 + Math.round(glint * 2);
        for (let i = 0; i < count; i++) {
            let hash = Math.imul(row + i * 131 + Math.floor(step / 3) * 57, 0x9e3779b1) >>> 0;
            hash ^= hash >>> 15;
            if ((hash & 255) > glint * 200) {
                continue;
            }
            const x = (hash >>> 8) % (width - 6);
            const length = 1 + ((hash >>> 20) & 3) + (step % 3);
            for (let j = 0; j < length; j++) {
                const at = y * width + x + j;
                if (depth[offset + x + j] === 1 && (pixels[at] & 63) === bitmap.data[offset + x + j] && BAYER8[((y & 7) << 3) | ((x + j) & 7)] < 46) {
                    lit[at] = lit[at] >= SMOKE + 4 || lit[at] < 4 ? SNOW : lit[at] >= BLUE && lit[at] < BLUE + 5 ? lit[at] + 1 : SNOW + 1;
                }
            }
        }
    }
}
