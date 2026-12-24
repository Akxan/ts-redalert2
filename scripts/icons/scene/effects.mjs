import { hex, rng } from '../models/colors.mjs';
import { noise3 } from '../models/Model.mjs';
import { TAU, clamp } from '../render/math.mjs';

const ramp = (colors) => {
    const list = colors.map(hex);
    return (v) => list[clamp(Math.floor(v * list.length), 0, list.length - 1)];
};
const SMOKE = {
    grey: ramp(['#4c4a50', '#6e6c70', '#94918e', '#bab6ac', '#dcd8ca']),
    dark: ramp(['#1c1a20', '#2c2a30', '#423e42', '#5e5856', '#7e766e']),
    white: ramp(['#8ea0b4', '#b4c2cc', '#d6dedd', '#eef0e8', '#ffffff']),
    dust: ramp(['#7a5c3c', '#9a7a50', '#ba9a68', '#d6bc88', '#ecdcae']),
};
const FIRE = ramp(['#5a1408', '#b0300a', '#ee6a10', '#ffa822', '#ffe05c', '#fffbd8']);

/** Lump of smoke: a ball with dents, painted in a few tones. */
const lump = (m, x, y, z, r, material, seed) => {
    const first = m.pos.length;
    m.ball(x, y, z, r, material, { n: 16, rows: 11 });
    for (let i = first; i < m.pos.length; i += 3) {
        const p = m.pos;
        const nx = (p[i] - x) / r, ny = (p[i + 1] - y) / r, nz = (p[i + 2] - z) / r;
        const k = 0.78 + noise3(nx * 1.7 + seed * 3.1, ny * 1.7 + seed, nz * 1.7) * 0.52;
        p[i] = x + nx * r * k;
        p[i + 1] = y + ny * r * k;
        p[i + 2] = z + nz * r * k;
    }
};

/**
 * Cloud of solid lumps along a path of [x, y, z, radius].
 * `heat` 0..1 = how far the fire reaches from the start of the path.
 */
export function smoke(m, path, { kind = 'grey', heat = 0, seed = 1, density = 1, wild = 0.5 } = {}) {
    const tones = SMOKE[kind], random = rng(seed);
    const steps = [];
    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const n = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / Math.max(0.5, (a[3] + b[3]) / 2)) * 1.7 * density));
        for (let k = 0; k < n; k++) {
            const t = k / n;
            steps.push([...a.map((v, c) => v + (b[c] - v) * t), (i - 1 + t) / (path.length - 1)]);
        }
    }
    steps.forEach(([x, y, z, r, age], i) => {
        for (let k = 0; k < 3; k++) {
            const a = random() * TAU, d = r * wild * Math.sqrt(random()) * (k ? 1 : 0.3), s = r * (k ? 0.45 + random() * 0.35 : 0.9);
            const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, pz = z + (random() - 0.5) * r * wild * 1.2;
            const hot = clamp((heat - age) * 2.4 + 0.1);
            lump(m, px, py, pz, s, { clean: true, shade(o, u, v, w, h, X, Y, Z) {
                const n = noise3(X * 2.2 / s + i, Y * 2.2 / s, Z * 2.2 / s + k);
                const up = clamp(0.5 + ((Z - pz) / s) * 0.4);
                if (heat > age && n + (1 - up) * 0.25 < hot * 1.05) {
                    const c = FIRE(clamp(hot * 0.75 + (0.62 - n) * 0.9));
                    [o.r, o.g, o.b] = c;
                    o.emit = 0.8;
                }
                else {
                    [o.r, o.g, o.b] = tones(clamp(up * 0.75 + n * 0.45 - 0.08));
                }
            } }, seed * 17 + i * 3 + k);
        }
    });
}

/** Flame at a muzzle or nozzle: rays of light in the direction `d` with a white core. */
export function flash(scene, at, d, size, { color = '#ffd24a', core = '#fff8dc', rays = 6, long = 2.2, seed = 1, lamp = 1, glare = true } = {}) {
    const m = scene.effects, random = rng(seed);
    const glow = (c, k) => ({ clean: true, noShadow: true, shade(o) { [o.r, o.g, o.b] = hex(c); o.emit = k; } });
    const outer = glow(color, 1), inner = glow(core, 1), deep = glow('#ff7a18', 1);
    const l = Math.hypot(...d), u = d.map((v) => v / l);
    const side = Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [u[1], -u[0], 0].map((v) => v / Math.hypot(u[0], u[1])), up = [side[1] * u[2] - side[2] * u[1], side[2] * u[0] - side[0] * u[2], side[0] * u[1] - side[1] * u[0]].map((v) => -v);
    const spike = (dir, reach, r, material) => {
        const e = at.map((v, i) => v + dir[i] * reach);
        m.rod(at, e, r, material, { r1: 0.02, n: 6, open: true });
    };
    spike(u, size * long, size * 0.34, outer);
    spike(u, size * long * 0.66, size * 0.4, inner);
    for (let i = 0; i < rays; i++) {
        const a = (i / rays) * TAU + 0.5 + random() * 0.4, f = 0.25 + random() * 0.55;
        const dir = u.map((v, k) => v * f + (side[k] * Math.cos(a) + up[k] * Math.sin(a)));
        const n = Math.hypot(...dir);
        spike(dir.map((v) => v / n), size * (0.75 + random() * 0.6), size * 0.2, i & 1 ? deep : outer);
    }
    m.ball(at[0] + u[0] * size * 0.2, at[1] + u[1] * size * 0.2, at[2] + u[2] * size * 0.2, size * 0.4, inner, { n: 10, rows: 7 });
    const rgb = hex(color).map((v) => (v / 255) ** 2.2);
    scene.lamps.push({ at: at.map((v, i) => v + u[i] * size), reach: size * 14, radius: size, color: rgb.map((v) => v * 6 * lamp) });
    if (glare) {
        scene.glares.push({ at: at.map((v, i) => v + u[i] * size * 0.4), size: size * 5, color: rgb.map((v) => v * 0.55) });
    }
}

const shining = (color, emit = 1) => {
    const c = hex(color);
    return { clean: true, noShadow: true, shade(o) {
        [o.r, o.g, o.b] = c;
        o.emit = emit;
    } };
};
/** Ray of light: white where one looks straight onto it, coloured towards its rims. */
const ray = (scene, color, core, wide = 0.72) => {
    const outer = hex(color), inner = hex(core);
    return { clean: true, noShadow: true, shade(o, s, t, w, h, x, y, z) {
        const d = scene.camera.eye.map((v, i) => v - [x, y, z][i]), l = Math.hypot(...d);
        const facing = Math.abs(d[0] * o.nx + d[1] * o.ny + d[2] * o.nz) / l;
        [o.r, o.g, o.b] = facing > wide ? inner : outer;
        o.emit = 0.95;
    } };
};
const lightOf = (color, k) => hex(color).map((v) => (v / 255) ** 2.2 * k);

/** Straight ray of light: white core in a coloured mantle, `side` = colours along its edges. */
export function beam(scene, a, b, r, { color = '#7ce4ff', core = '#ffffff', side, lamp = 1 } = {}) {
    const m = scene.effects;
    m.rod(a, b, r, ray(scene, color, core), { n: 16, open: true });
    side?.forEach((c, i) => {
        const o = (i - (side.length - 1) / 2) * r * 1.5;
        m.rod(a, [b[0], b[1], b[2] + o * 2.4], r * 0.4, shining(c, 0.9), { n: 6, open: true });
    });
    scene.glares.push({ at: a, size: r * 9, color: lightOf(color, 0.8) }, { at: a, size: r * 13, color: lightOf(core, 0.7), rays: 6, thin: 40 });
    scene.lamps.push({ at: a, reach: r * 60, radius: r * 2, color: lightOf(color, 5 * lamp) });
}

/** Electric arc with forks. */
export function arc(scene, a, b, { color = '#6cc4ff', core = '#f4fcff', r = 0.6, amp = 0.16, steps = 9, forks = 3, seed = 1, lamp = 1 } = {}) {
    const m = scene.effects, random = rng(seed * 57 + 3);
    const material = ray(scene, color, core);
    const length = Math.hypot(...a.map((v, i) => b[i] - v));
    const run = (from, to, size, n, fork) => {
        const l = Math.hypot(...from.map((v, i) => to[i] - v));
        let p = from;
        for (let i = 1; i <= n; i++) {
            const t = i / n, k = l * amp * Math.sin(Math.PI * Math.min(1, t * 1.05));
            const q = i === n ? to : from.map((v, c) => v + (to[c] - v) * t + (random() - 0.5) * 2 * k);
            m.rod(p, q, size * 1.9 * (fork ? 1 - t * 0.7 : 1), material, { n: 10, open: true });
            if (!fork && forks && random() < forks / n) {
                const d = to.map((v, c) => (v - from[c]) / l + (random() - 0.5) * 1.8), e = Math.hypot(...d);
                run(q, q.map((v, c) => v + (d[c] / e) * length * (0.18 + random() * 0.2)), size * 0.6, 4, true);
            }
            p = q;
        }
    };
    run(a, b, r, steps, false);
    scene.lamps.push({ at: a.map((v, i) => (v + b[i]) / 2), reach: Math.max(length * 1.6, r * 40), radius: r * 3, color: lightOf(color, 4 * lamp) });
    for (const at of [a, b]) {
        scene.glares.push({ at, size: r * 13, color: lightOf(color, 0.6) });
    }
}

/** Burning jet: flame shapes one inside the other, along the direction `d`. */
export function jet(scene, at, d, r, long, { colors = ['#ff6a18', '#ffb42c', '#fff4c0'], lamp = 1, seed = 1 } = {}) {
    const m = scene.effects, l = Math.hypot(...d), u = d.map((v) => v / l), random = rng(seed);
    colors.forEach((color, i) => {
        const k = 1 - i * 0.27, material = shining(color, 1);
        const p = (t) => at.map((v, c) => v + u[c] * long * t * k);
        m.rod(p(0), p(0.18), r * 0.8 * k, material, { r1: r * 1.15 * k, n: 12, open: true });
        m.rod(p(0.18), p(0.5), r * 1.15 * k, material, { r1: r * 0.72 * k, n: 12, open: true });
        m.rod(p(0.5), p(1), r * 0.72 * k, material, { r1: 0.02, n: 12, open: true });
        if (i === 0) {
            for (let s = 0; s < 5; s++) {
                const a = random() * TAU, o = [Math.cos(a), Math.sin(a), Math.sin(a * 2) * 0.6].map((v) => v * r * 0.7);
                m.rod(p(0.3).map((v, c) => v + o[c]), p(0.62 + random() * 0.3).map((v, c) => v + o[c] * 1.7), r * 0.42, material, { r1: 0.02, n: 7, open: true });
            }
        }
    });
    scene.glares.push({ at, size: r * 9, color: lightOf(colors[1], 0.6) });
    scene.lamps.push({ at: at.map((v, c) => v + u[c] * long * 0.4), reach: long * 5, radius: r * 2, color: lightOf(colors[1], 5 * lamp) });
}

/** Chunky ball of fire with a white heart, star of light and dark lumps of smoke. */
export function blast(scene, at, r, { seed = 1, lamp = 1, dark = 0.5, star = true, target = scene.effects } = {}) {
    const random = rng(seed * 91);
    const heart = shining('#fffbe0', 1);
    lump(target, ...at, r * 0.62, heart, seed);
    for (let i = 0; i < 15; i++) {
        const a = random() * TAU, up = random() * 1.5 - 0.35, q = Math.sqrt(Math.max(0, 1 - Math.min(1, up * up)));
        const d = r * (0.5 + random() * 0.42), s = r * (0.3 + random() * 0.26);
        const p = [at[0] + Math.cos(a) * q * d, at[1] + Math.sin(a) * q * d, at[2] + up * d];
        const smoky = random() < dark && i > 5;
        lump(target, ...p, s * (smoky ? 1.15 : 1), { clean: true, shade(o, x, y, w, h, X, Y, Z) {
            const n = noise3(X * 2.4 / s + i, Y * 2.4 / s, Z * 2.4 / s), low = clamp(0.5 - ((Z - p[2]) / s) * 0.5);
            if (smoky && n + low * 0.3 < 0.62) {
                [o.r, o.g, o.b] = SMOKE.dark(clamp(1 - low + n * 0.4 - 0.3));
                return;
            }
            const heat = clamp(1.25 - Math.hypot(X - at[0], Y - at[1], Z - at[2]) / (r * 1.3) + (n - 0.5) * 0.7);
            [o.r, o.g, o.b] = FIRE(heat);
            o.emit = 0.85;
        } }, seed * 7 + i);
    }
    for (let i = 0; i < 12; i++) {
        const a = random() * TAU, up = random() * 1.2 - 0.2, l = r * (1.1 + random() * 0.9);
        const d = [Math.cos(a) * Math.sqrt(Math.max(0, 1 - up * up * 0.6)), Math.sin(a) * Math.sqrt(Math.max(0, 1 - up * up * 0.6)), up];
        target.rod(at.map((v, c) => v + d[c] * r * 0.7), at.map((v, c) => v + d[c] * l), r * 0.05, shining(i & 1 ? '#ffd24a' : '#ff8a20', 1), { r1: 0.02, n: 5, open: true });
    }
    scene.lamps.push({ at, reach: r * 12, radius: r * 1.3, color: lightOf('#ffb040', 7 * lamp) });
    scene.glares.push({ at, size: r * 4.4, color: lightOf('#ff9a30', 0.7) });
    if (star) {
        scene.glares.push({ at, size: r * 4, color: lightOf('#fff0b0', 1), rays: 4, turn: 0.4, thin: 34 });
    }
}

export function sparks(scene, at, r, { count = 14, color = '#ffd24a', seed = 1, size = 0.06, up = 0.5 } = {}) {
    const random = rng(seed * 41), material = shining(color, 1);
    for (let i = 0; i < count; i++) {
        const a = random() * TAU, d = [Math.cos(a), Math.sin(a), up + random() * 1.2 - 0.6], l = Math.hypot(...d), k = r * (0.4 + random() * 0.8);
        const p = at.map((v, c) => v + (d[c] / l) * k), q = p.map((v, c) => v + (d[c] / l) * r * 0.22);
        scene.effects.rod(p, q, r * size, material, { r1: 0.02, n: 5, open: true });
    }
}
export { lightOf, shining };

/** Loop of light with its middle at `at`, standing upright across the direction `normal`. */
export function hoop(scene, at, r, color, { normal = [1, 0, 0], thick = 0.2, emit = 0.9, n = 56, target = scene.effects } = {}) {
    const material = shining(color, emit), l = Math.hypot(...normal), z = normal.map((v) => v / l);
    const a = Math.abs(z[2]) < 0.9 ? [-z[1], z[0], 0] : [1, 0, 0], m = Math.hypot(...a), x = a.map((v) => v / m);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const p = (i) => at.map((v, c) => v + (x[c] * Math.cos((i / n) * TAU) + y[c] * Math.sin((i / n) * TAU)) * r);
    for (let i = 0; i < n; i++) {
        target.rod(p(i), p(i + 1), thick, material, { n: 6, open: true });
    }
}

/** Half ball of force drawn as a net of lines. */
export function field(scene, at, r, color, { thick = 0.5, meridians = 10, rows = 4, high = 1, emit = 0.8 } = {}) {
    const material = shining(color, emit), n = 14;
    const p = (a, b) => [at[0] + Math.cos(a) * Math.cos(b) * r, at[1] + Math.sin(a) * Math.cos(b) * r, at[2] + Math.sin(b) * r * high];
    for (let i = 0; i < meridians; i++) {
        const a = (i / meridians) * TAU;
        for (let k = 0; k < n; k++) {
            scene.effects.rod(p(a, (k / n) * (Math.PI / 2)), p(a, ((k + 1) / n) * (Math.PI / 2)), thick, material, { n: 5, open: true });
        }
    }
    for (let k = 1; k <= rows; k++) {
        const b = ((k - 0.5) / rows) * (Math.PI / 2), q = 60;
        for (let i = 0; i < q; i++) {
            scene.effects.rod(p((i / q) * TAU, b), p(((i + 1) / q) * TAU, b), thick, material, { n: 5, open: true });
        }
    }
}
