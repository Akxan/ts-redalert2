// Blood of whatever dies. On water it spreads as a cloud, thins out and drifts apart; on land it stays a pool that dries.
// One flat sheet per stage (parts stage0, stage1 …); the renderer shows the one that fits the age, or plays the animation once.
import { M } from '../lib/kit.mjs';
import { clamp } from '../lib/math.mjs';
import { fbm3, hash } from '../lib/noise.mjs';

const { hypot, atan2, sin, cos } = Math;
// radius in units; strength 1 = thick, 0 = gone; torn = how ragged the rim is; tones from the middle to the rim
const stain = ({ radius, strength, torn, tones, seed = 3 }) => M.make((o) => {
    const { x, y } = o, a = atan2(y, x), r = hypot(x * 0.92, y * 1.08), rim = radius * (1 - torn * 0.5 + torn * fbm3(cos(a) * 1.5 + seed, sin(a) * 1.5, r * 0.05, 3));
    const thick = (1 - (r / rim) ** 2) * strength + (fbm3(x * 0.3 + seed, y * 0.3, radius * 0.12, 3) - 0.5) * torn * 1.5, speck = hash(Math.round(x * 2), Math.round(y * 2), seed) * 0.22 * torn;
    if (thick < 0.1 + speck) { o.index = 0; return; }
    M.set(o, tones[thick > 0.62 ? 0 : thick > 0.34 ? 1 : 2]);
}, { cut: true, kind: 'none', edge: 0, casts: false });
const sheets = (stages, seconds) => (m) => {
    m.texels(2, () => stages.forEach((stage, i) => {
        const r = Math.ceil(stage.radius * 1.35);
        m.part(`stage${i}`);
        m.oneSided(() => m.poly([[-r, -r, 0.15], [r, -r, 0.15], [r, r, 0.15], [-r, r, 0.15]], [0, 0, 1], stain(stage)));
    }));
    m.anim('spread', { kind: 'frames', parts: stages.map((_, i) => `stage${i}`), seconds });
};
const WATER = Array.from({ length: 8 }, (_, i) => { const t = i / 7; return { radius: 4 + 11.5 * Math.sqrt(t), strength: clamp(1.15 - t * 0.95), torn: 0.55 + 0.75 * t, tones: t < 0.5 ? ['red:1.4', 'red:2.1', 'red:3'] : ['red:2', 'red:2.8', 'brick:4.4'] }; });
const LAND = Array.from({ length: 5 }, (_, i) => { const t = i / 4; return { radius: 2.4 + 4.4 * Math.sqrt(t), strength: 1.3 - 0.45 * t, torn: 0.5 + 0.3 * t, seed: 11, tones: t < 0.7 ? ['red:1.3', 'red:1.8', 'red:2.4'] : ['brick:1.2', 'brick:1.5', 'brick:2'] }; });

export const models = { BLOODWATER: { kind: 'overlay', build: sheets(WATER, 8) }, BLOODLAND: { kind: 'overlay', build: sheets(LAND, 5) } };
