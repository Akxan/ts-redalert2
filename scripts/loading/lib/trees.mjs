// Trees for the foreground. The game's own ones are made for a camera far away, close up one would see their texels.
import { Shape, paint } from './meshes.mjs';
import { TAU, clamp, lerp, normalize, rng } from './math.mjs';

/**
 * A tree of `high` metres whose crown is made of small tufts, each a few pixels large, lit like the round heads they sit on.
 * `leaf` = paints from dark to light, `tuft` = metres of one tuft, `heads` = number of heads, `crown` = [height of the lowest, highest], `hang` pulls tufts down.
 */
export function leafTree({ seed = 1, high = 7, wide = 6, bark = paint('wood', 2.6), leaf, tuft = 0.24, heads = 12, crown = [0.42, 0.95], dense = 1, hang = 0, lean = 0 }) {
    const m = new Shape(`tree${seed}`), random = rng(seed), low = crown[0] * high, trunk = high * 0.035;
    const fork = [lean * 0.3, high * crown[0] * 0.72, 0], tops = [];
    let at = [0, -0.2, 0];
    for (let i = 1; i <= 7; i++) {
        const t = i / 7, thick = (k) => trunk * (0.95 + 0.75 * (1 - k) ** 3), next = [fork[0] * t * t + Math.sin(t * 5 + seed) * trunk * 0.5, fork[1] * t, Math.cos(t * 4 + seed) * trunk * 0.4];
        m.limb(at, next, thick((i - 1) / 7), thick(t), bark, 10);
        at = next;
    }
    for (let i = 0; i < heads; i++) {
        // Heads stand around an egg: the lower ones further out.
        const up = (i + 0.5) / heads, a = i * 2.399 + random() * 0.7, y = lerp(low, high * crown[1], up ** 0.9), out = (wide / 2) * (0.35 + 0.65 * Math.sin(clamp(0.22 + up * 0.8) * Math.PI)) * (0.55 + random() * 0.4) * (up > 0.85 ? 0.35 : 1);
        const c = [lean * up + Math.cos(a) * out, y, Math.sin(a) * out * 0.9], r = wide * lerp(0.2, 0.15, up) * (0.8 + random() * 0.45);
        tops.push([c, r]);
        const bend = [lerp(at[0], c[0], 0.5) + (random() - 0.5) * r, lerp(at[1], c[1], 0.62) - r * 0.3, lerp(at[2], c[2], 0.5)];
        m.limb(at, bend, trunk * 0.62, trunk * 0.36, bark, 6).limb(bend, c, trunk * 0.36, trunk * 0.14, bark, 5);
    }
    for (const [c, r] of tops) {
        // Closed inside, so that no light falls through the middle.
        m.lathe(c, [[0, -0.68 * r], [0.5 * r, -0.44 * r], [0.76 * r, 0], [0.5 * r, 0.44 * r], [0, 0.68 * r]], leaf[0], { sides: 10 });
        const n = Math.round((dense * 9 * r * r) / (tuft * tuft));
        for (let i = 0; i < n; i++) {
            const h = 1 - 2 * ((i + random()) / n), a = i * 2.399963, s = Math.sqrt(1 - h * h), d = [Math.cos(a) * s, h, Math.sin(a) * s], away = r * (0.8 + random() * 0.32), size = tuft * (0.6 + random() * 0.7);
            const p = [c[0] + d[0] * away, c[1] + d[1] * away * 0.86 - hang * random() * (1 - h) * r, c[2] + d[2] * away];
            // A small leaf-like diamond somewhere between facing outwards and lying as it wants
            const q = normalize([d[0] + (random() - 0.5) * 0.9, d[1] + (random() - 0.5) * 0.9, d[2] + (random() - 0.5) * 0.9]), side = normalize([q[2], 0.001, -q[0]]), down = [q[1] * side[2] - q[2] * side[1], q[2] * side[0] - q[0] * side[2], q[0] * side[1] - q[1] * side[0]], turn = random() * TAU, cs = Math.cos(turn) * size, sn = Math.sin(turn) * size;
            const corner = (x, y) => p.map((v, k) => v + side[k] * (x * cs - y * sn) + down[k] * (x * sn + y * cs));
            const own = leaf[clamp(Math.floor((0.42 + h * 0.34 + (random() - 0.5) * 0.4) * leaf.length), 0, leaf.length - 1)], n3 = { na: d, nb: d, nc: d }, [A, B, C, D] = [corner(-0.5, 0), corner(0, -0.46), corner(0.5, 0), corner(0, 0.46)];
            m.tri(A, B, C, own, n3);
            m.tri(A, C, D, own, n3);
        }
    }
    return m;
}
