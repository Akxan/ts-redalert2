// Surroundings for the icons. `unit` = scale: 1 for structures, about 1.8 for vehicles, 0.4 for people.
import { T, block, slab } from '../models/armor.mjs';
import { hex, rng } from '../models/colors.mjs';
import { hash, noise3 } from '../models/Model.mjs';
import { boulder } from '../models/nature.mjs';
import { ore } from '../models/heaps.mjs';
import { smoke } from './effects.mjs';
import { DRY, meadow, paving, road, sand, sea, snowfield } from './grounds.mjs';
import { plane, stones, tree, tufts } from './stage.mjs';

/** Gives everything drawn since `first` the colour of another player than the one of the scene. */
export function repaint(m, first, color) {
    const c = hex(color), changed = new Map();
    for (let i = first; i < m.mat.length; i++) {
        const material = m.mats[m.mat[i]];
        if (!changed.has(material)) {
            changed.set(material, { ...material, shade(o, ...at) {
                material.shade(o, ...at);
                if (o.house) {
                    const k = o.r / 205;
                    [o.r, o.g, o.b] = c.map((v) => v * k);
                    o.house = false;
                }
            } });
        }
        m.mat[i] = m.matId(changed.get(material));
    }
}

/** Half the length and width of the subject: nothing grows inside. */
const keepFree = (size) => (size ? (x, y) => Math.abs(x) < size[0] && Math.abs(y) < size[1] : undefined);

export function grassland(s, { unit = 1.8, seed = 1, free, trees = 6, flowers = 0.35, bare, dense = 1, tones, kinds = ['broad', 'pine', 'broad', 'birch'], side = 0, near = 90, spread = 150 } = {}) {
    const random = rng(seed * 31);
    plane(s.stage, meadow({ unit: unit * 0.8, flowers, bare, tones }));
    tufts(s.stage, { seed, near: 4 * unit, far: 130 * unit, count: Math.round(3200 * dense), size: unit * 0.85, free: keepFree(free) });
    for (let i = 0; i < trees; i++) {
        const left = side ? side < 0 : i % 2 === 0;
        const [x, y] = s.place((left ? -1 : 1) * unit * (30 + random() * spread * 0.55 + i * 4), unit * (near + random() * spread));
        tree(s.stage, kinds[Math.floor(random() * kinds.length)], x, y, unit * (0.75 + random() * 0.35), seed * 10 + i);
    }
    stones(s.stage, { seed, near: 40 * unit, far: 110 * unit, count: 8, size: 2.6 * unit, free: keepFree(free) });
}

export function forest(s, { unit = 1.8, seed = 2, free, count = 16 } = {}) {
    grassland(s, { unit, seed, free, trees: 0, flowers: 0.12, dense: 0.9 });
    const random = rng(seed * 7);
    for (let i = 0; i < count; i++) {
        const [x, y] = s.place(unit * (-105 + (210 * (i + random() * 0.6)) / count), unit * (48 + random() * 90));
        tree(s.stage, random.pick(['broad', 'broad', 'pine', 'tall']), x, y, unit * (0.8 + random() * 0.35), seed * 20 + i);
    }
    for (let i = 0; i < 7; i++) {
        const [x, y] = s.place(unit * (-80 + i * 27), unit * (34 + random() * 30));
        tree(s.stage, 'bush', x, y, unit * 0.9, seed + i);
    }
}

export function desert(s, { unit = 1.8, seed = 3, free, rocks = 12, tones } = {}) {
    plane(s.stage, sand({ unit, tones }));
    stones(s.stage, { seed, near: 30 * unit, far: 130 * unit, count: rocks, size: 4 * unit, color: '#b98a5c', free: keepFree(free) });
    const dry = DRY.map((c) => ({ clean: true, leaf: true, shade(o, a, t) { const k = 0.7 + t * 0.5; o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; } }));
    tufts(s.stage, { seed, near: 20 * unit, far: 110 * unit, count: 130, size: unit * 0.9, materials: dry, free: keepFree(free) });
}

export function snowland(s, { unit = 1.8, seed = 4, free, trees = 8, bare } = {}) {
    plane(s.stage, snowfield({ unit, bare }));
    stones(s.stage, { seed, near: 34 * unit, far: 120 * unit, count: 8, size: 3 * unit, color: '#9aa4b0', free: keepFree(free) });
    const random = rng(seed * 11);
    for (let i = 0; i < trees; i++) {
        const [x, y] = s.place((i % 2 ? 1 : -1) * unit * (26 + random() * 80 + i * 4), unit * (70 + random() * 130));
        snowyPine(s.stage, x, y, unit * (0.75 + random() * 0.4), seed + i);
    }
}
function snowyPine(m, x, y, k, seed) {
    const first = m.pos.length;
    tree(m, 'pine', x, y, k, seed, { color: 'spruce' });
    // Snow lies on whatever looks up.
    const white = { clean: true, shade(o, s, t, w, h, X, Y, Z) { const v = 0.86 + noise3(X * 0.3, Y * 0.3, Z * 0.3) * 0.18; o.r = 236 * v; o.g = 244 * v; o.b = 252 * v; } };
    const id = m.matId(white);
    for (let i = first / 9; i < m.mat.length; i++) {
        if ((m.nrm[i * 9 + 2] + m.nrm[i * 9 + 5] + m.nrm[i * 9 + 8]) / 3 > 0.5 && hash(i, seed, 1) < 0.8) {
            m.mat[i] = id;
        }
    }
}

/** Open sea. `foam(x, y)` as in `sea`, `z` = height of the water line on the hull. */
export function ocean(s, { unit = 1.8, z = 0, foam, tones, crest, swell, rocks = 0, seed = 5 } = {}) {
    const a = ((s.view.yaw ?? 35) * Math.PI) / 180;
    plane(s.stage, sea({ unit, foam, tones, crest, swell, right: [-Math.sin(a), Math.cos(a)] }), z);
    const random = rng(seed);
    for (let i = 0; i < rocks; i++) {
        const [x, y] = s.place((i % 2 ? 1 : -1) * unit * (30 + random() * 70), unit * (110 + random() * 140));
        const r = unit * (9 + random() * 12);
        boulder(s.stage, x, y, z + r * 0.4, r, seed + i, '#8a8f96');
        boulder(s.stage, x + r, y - r * 0.4, z + r * 0.2, r * 0.6, seed + i + 9, '#7d838c');
    }
}
/** White water around a hull with half length `l` and half width `w`, longer behind it. */
export const wake = (l, w, wide = 12) => (x, y) => {
    const behind = Math.max(0, -l * 0.7 - x), dx = Math.max(0, x - l * 0.85);
    const edge = w * Math.sqrt(Math.max(0, 1 - Math.max(0, (x - l * 0.2) / (l * 0.86)) ** 2)) + behind * 0.12;
    const d = Math.max(0, Math.abs(y) - edge) + dx * 1.5;
    return Math.max(0, 1 - d / (wide * (0.55 + Math.max(0, (l - x) / (2 * l)) * 0.7))) * (behind ? Math.max(0, 1 - behind / (l * 1.6)) : 1);
};

export function base(s, { unit = 1.8, color, lines = 3, slab: size = 26, seed = 6 } = {}) {
    plane(s.stage, paving({ unit, color, lines, slab: size }));
    const random = rng(seed);
    for (let i = 0; i < 7; i++) {
        const [x, y] = s.place((i % 2 ? 1 : -1) * unit * (34 + random() * 46), unit * (26 + random() * 60));
        crates(s.stage, x, y, unit, seed + i);
    }
}
function crates(m, x, y, unit, seed = 1) {
    const random = rng(seed * 13);
    m.push().move(x, y, 0).scale(unit, unit, unit).rotZ(random() * 1.4);
    if (random() < 0.45) {
        for (const [a, b] of [[0, 0], [5.4, 1], [2, 5.2]]) {
            m.lathe(a, b, [[2.4, 0], [2.4, 2.6], [2.6, 2.8], [2.6, 3.2], [2.4, 3.4], [2.4, 7], [0.02, 7.1]], random() < 0.5 ? T.teamClean : T.olivePlain, { n: 14, open: true });
        }
    }
    else {
        block(m, -4, -4, 0, 4, 4, 7, T.wood, { c: 0.3 });
        block(m, 5, -3, 0, 11, 3, 5.4, T.olivePlain, { c: 0.3 });
        block(m, -2.4, -3, 7, 3, 2.4, 11.6, T.wood, { c: 0.3 });
    }
    m.pop();
}

export function highway(s, { unit = 1.8, side = 'grass', middle = 0, width = 34, seed = 7, trees = 6 } = {}) {
    const land = side === 'sand' ? sand({ unit }) : side === 'snow' ? snowfield({ unit }) : meadow({ unit: unit * 0.8 });
    plane(s.stage, road(land, { unit, width: width * unit, middle }));
    const off = (x, y) => Math.abs(y - middle) < (width / 2 + 6) * unit;
    if (side === 'grass') {
        tufts(s.stage, { seed, near: 4 * unit, far: 130 * unit, count: 2600, size: unit * 0.85, free: off });
    }
    stones(s.stage, { seed, near: 20 * unit, far: 110 * unit, count: 9, size: 2.4 * unit, free: off, color: side === 'sand' ? '#b98a5c' : '#9a9486' });
    const random = rng(seed * 5);
    for (let i = 0; i < trees; i++) {
        const [x, y] = s.place((i % 2 ? 1 : -1) * unit * (30 + random() * 90), unit * (60 + random() * 150));
        if (!off(x, y)) {
            tree(s.stage, side === 'grass' ? random.pick(['broad', 'pine', 'birch']) : 'bare', x, y, unit * 0.9, seed + i);
        }
    }
}

/** Column of dark smoke with fire at its foot, far behind the subject. */
export function burning(s, right, back, unit = 1.8, { kind = 'dark', high = 90, seed = 1, drift = 16, r = 7 } = {}) {
    const [x, y] = s.place(right * unit, back * unit), [a, b] = s.place((right + drift) * unit, back * unit);
    smoke(s.stage, [[x, y, r * 0.6 * unit, r * unit], [x + (a - x) * 0.3, y + (b - y) * 0.3, high * 0.4 * unit, r * 1.5 * unit], [a, b, high * unit, r * 2.2 * unit]], { kind, heat: 0.3, seed, density: 0.75 });
    s.lamps.push({ at: [x, y, r * unit * 1.5], reach: 46 * unit, radius: r * 1.5 * unit, color: [3.4, 1.2, 0.3] });
}
/** Crossed beams that stop tanks. */
export function tankTrap(m, x, y, unit, turn = 0) {
    m.push().move(x, y, 7 * unit).scale(unit, unit, unit).rotZ(turn);
    for (const d of [[1, 1, 1], [1, -1, 1], [-1, 0.2, 1]]) {
        const l = Math.hypot(...d) / 11, e = d.map((v) => v / l);
        m.beam(e.map((v) => -v), e, 2.2, 2.2, T.rust);
    }
    m.pop();
}
export function oreField(s, { unit = 1.8, count = 26, seed = 8, free, gems = 0.12 } = {}) {
    const random = rng(seed);
    const blocked = keepFree(free);
    for (let i = 0; i < count; i++) {
        const [x, y] = s.place(unit * (random() * 170 - 85), unit * (random() * 150 - 28));
        if (!blocked?.(x, y)) {
            ore(s.stage, x, y, 0, (6 + random() * 5) * unit, (6 + random() * 5) * unit, { high: 3.4 * unit, count: 26, size: 1.5 * unit, seed: seed + i, gems });
        }
    }
}
/** Blocks of a town along the horizon. */
export function town(s, { unit = 1.8, seed = 9, count = 9, back = 170, lit = 0.2, tone = ['#b9a88e', '#9c8c7c', '#c8baa2'] } = {}) {
    const random = rng(seed);
    const walls = tone.map((color) => facade(color, lit));
    for (let i = 0; i < count; i++) {
        const [x, y] = s.place(unit * (-120 + (240 * (i + random() * 0.5)) / count), unit * (back + random() * 60));
        const w = unit * (10 + random() * 6), h = unit * (34 + random() * 60);
        s.stage.push().move(x, y, 0).rotZ(((s.view.yaw ?? 35) * Math.PI) / 180 + (random() - 0.5) * 0.5);
        const wall = random.pick(walls);
        s.stage.box(-w, -w, 0, w, w, h, wall, { top: T.dark });
        slab(s.stage, [[-w * 0.5, h], [w * 0.5, h], [w * 0.5, h + 5 * unit], [-w * 0.5, h + 5 * unit]], -w * 0.4, w * 0.4, T.warmPlain);
        s.stage.pop();
    }
}
function facade(color, lit) {
    const n = parseInt(color.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
    return { clean: true, shade(o, s, t, w, h, x, y, z, seed) {
        const u = (s % 9) / 9, v = (t % 11) / 11;
        let k = 0.95 + hash(Math.floor(s / 9), Math.floor(t / 11), seed) * 0.08;
        if (u > 0.24 && u < 0.76 && v > 0.28 && v < 0.78) {
            if (hash(Math.floor(s / 9), Math.floor(t / 11), seed + 3) < lit) {
                o.r = 255;
                o.g = 208;
                o.b = 110;
                o.emit = 0.5;
                return;
            }
            k = 0.36;
        }
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k * (k < 0.5 ? 1.3 : 1);
    } };
}
