// The 256 colours all models and ground pictures are painted with (section 4 of the design).
//
//   color('cream:5')     ramp and tone, 0 = darkest .. 7 = lightest, fractions allowed
//   color('#8c7a55')     the nearest ramp and tone, also as [140, 122, 85]
//   indexOf(ramp, tone)  palette index of a tone
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const rgbOf = (hex) => {
    const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
export const hexOf = (rgb) => '#' + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
const linear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const gamma = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
// OKLab: equal steps look equally large, so ramps between a few chosen colours stay even.
const toLab = (rgb) => {
    const [r, g, b] = rgb.map(linear);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromLab = ([L, a, b]) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => clamp(gamma(clamp(v)), 0, 255));
};
// Colours of `count` tones through anchors that lie at the given places (0..7).
const between = (anchors, places, count) => {
    const labs = anchors.map((h) => toLab(rgbOf(h)));
    return Array.from({ length: count }, (_, i) => {
        const at = (i / (count - 1)) * 7;
        let k = 1;
        while (k < places.length - 1 && at > places[k]) k++;
        const f = (at - places[k - 1]) / (places[k] - places[k - 1]);
        return fromLab(labs[k].map((v, c) => labs[k - 1][c] + (v - labs[k - 1][c]) * f));
    });
};

// Three colours stand for tone 0, 4 and 7, eight are taken as they are. Dark tones lean to blue-violet, light ones to yellow.
const RAMPS = {
    steel: { colors: ['#23283f', '#8d97a5', '#e6ece6'], gloss: 0.3 },
    stone: { colors: ['#2e2a3b', '#9c968b', '#ece5cf'] },
    cream: { colors: ['#3a3549', '#b5ae9d', '#f8f1d8'], gloss: 0.08 },
    white: { colors: ['#4a5072', '#c5cbd1', '#fffdee'], gloss: 0.12 },
    gun: { colors: ['#10121f', '#4a5264', '#a4b0b7'], gloss: 0.4 },
    asphalt: { colors: ['#191827', '#504e57', '#959188'] },
    olive: { colors: ['#22242f', '#747649', '#d0cc8b'] },
    field: { colors: ['#27413e', '#355439', '#466233', '#59783e', '#718e47', '#8caa4a', '#9eb54f', '#b5c865'] },
    leaf: { colors: ['#10243b', '#3b7d3c', '#b6de62'] },
    conifer: { colors: ['#0d1b31', '#245a50', '#80be86'] },
    teal: { colors: ['#0f2a4c', '#114064', '#174668', '#1f5a6d', '#326b7d', '#497e8b', '#749fa5', '#b4d3cb'], gloss: 0.6 },
    glass: { colors: ['#121a38', '#3f75a6', '#d4f1fb'], gloss: 0.9, snow: false },
    cloth: { colors: ['#1b2039', '#5f6f8a', '#bdc9d0'] },
    wood: { colors: ['#211927', '#7a573b', '#cba874'] },
    timber: { colors: ['#3b2b39', '#b78f5c', '#f5e0a6'] },
    sand: { colors: ['#46394b', '#bfa573', '#f7eab8'] },
    skin: { colors: ['#2d1a27', '#b5764f', '#ffddb4'], snow: false },
    brick: { colors: ['#2a1629', '#96493a', '#dda17e'] },
    terracotta: { colors: ['#3b1a2f', '#c2643c', '#f8c193'] },
    copper: { colors: ['#241931', '#97613b', '#f0bc84'], gloss: 0.25 },
    red: { colors: ['#310f2d', '#cc332a', '#ffa17c'], gloss: 0.2 },
    orange: { colors: ['#471b2c', '#e6802a', '#ffe094'], gloss: 0.15 },
    gold: { colors: ['#47292c', '#d9a62e', '#fff4a8'], gloss: 0.3 },
    violet: { colors: ['#1e1541', '#7655b0', '#e0c8ff'] },
    blossom: { colors: ['#4a1e49', '#e5789f', '#ffe5e2'] },
    snow: { colors: ['#46568b', '#b2c6e6', '#ffffff'] },
};
// 1 is the outline of the renderer; 1..8 grow from blue-black to slate, 9..15 are warm: soot, burnt insides, wet earth.
const INK = ['#141724', '#0b0d17', '#1a1d2c', '#212536', '#292e41', '#32384c', '#3b4258', '#464e65'];
const SOOT = ['#17131b', '#211a20', '#2c2226', '#382b2b', '#453532', '#54413a', '#645045'];
const LAMPS = { window: '#f3c064', warm: '#ffe39a', white: '#fff6dc', cool: '#a6dbf6', red: '#ff4a38', green: '#6cf08c', amber: '#ffae36', blue: '#6cb6ff' };
const GLOWS = { fire: '#ff8427', flame: '#ffcf47', hot: '#fff5cb', tesla: '#9adbff', plasma: '#d6b5ff', acid: '#a8ff4c', tail: '#ff3b30', head: '#fff1bd' };
const RED_TEAM = '#dc2a1e';

// 16 tones of a player's colour, brightest first, like the remap colours of the game's palettes.
export function teamRamp(hex) {
    const [L, a, b] = toLab(rgbOf(hex)), chroma = Math.hypot(a, b);
    const light = [clamp(L + 0.24, 0.78, 0.95), a * 0.62 + 0.004, b * 0.62 + 0.055 * (0.4 + chroma * 2)], dark = [0.215 + L * 0.06, a * 0.36 + 0.022, b * 0.2 - 0.045];
    return Array.from({ length: 16 }, (_, i) => {
        const t = i / 15, k = 0.36;
        const [p, q, f] = t < k ? [light, [L, a, b], t / k] : [[L, a, b], dark, (t - k) / (1 - k)];
        const smooth = t < k ? f : f ** 0.92;
        return fromLab(p.map((v, c) => v + (q[c] - v) * smooth));
    });
}
export const TEAMS = { red: RED_TEAM, blue: '#2c62d6', green: '#37a233', gold: '#e6b422', orange: '#ee7a1e', sky: '#38aede', violet: '#8a48c6', pink: '#ec74b0' };

export const COLORS = new Uint8Array(256 * 3);
// Own light, gloss, team colour, snow may lie on it. Each 0..255.
export const PROPERTIES = new Uint8Array(256 * 4);
export const ramps = {};
const put = (index, rgb, { light = 0, gloss = 0, team = false, snow = true } = {}) => {
    COLORS.set(rgb.map(Math.round), index * 3);
    PROPERTIES.set([light * 255, gloss * 255, team ? 255 : 0, snow ? 255 : 0].map(Math.round), index * 4);
};
const add = (name, colors, first, step, props) => {
    ramps[name] = { name, first, step, count: colors.length, labs: colors.map((c) => toLab(typeof c === 'string' ? rgbOf(c) : c)) };
    colors.forEach((c, i) => put(first + i * step, typeof c === 'string' ? rgbOf(c) : c, props));
};
add('ink', INK, 1, 1, { gloss: 0.1 });
add('soot', SOOT, 9, 1);
teamRamp(RED_TEAM).forEach((c, i) => put(16 + i, c, { gloss: 0.22, team: true }));
ramps.team = { name: 'team', first: 31, step: -1, count: 16 };
Object.entries(RAMPS).forEach(([name, r], i) => {
    const colors = r.colors.length === 3 ? between(r.colors, [0, 4, 7], 8) : r.colors;
    add(name, colors, 32 + i * 8, 1, { gloss: r.gloss ?? 0, snow: r.snow ?? true });
});
const single = (list, first, light) => Object.fromEntries(Object.entries(list).map(([name, c], i) => { put(first + i, rgbOf(c), { light, snow: false }); return [name, first + i]; }));
export const LAMP = single(LAMPS, 240, 0.85);
export const GLOW = single(GLOWS, 248, 1);
export const OUTLINE = 1;

export const indexOf = (ramp, tone) => {
    // The team has 16 tones; every second one keeps surfaces as calm as those of the other ramps.
    if (ramp.count === 16) return 31 - (Math.round(clamp(tone, 0, 7)) * 2 + 1);
    return ramp.first + Math.round((clamp(tone, 0, 7) / 7) * (ramp.count - 1)) * ramp.step;
};
const parsed = new Map();
export function color(spec) {
    if (Array.isArray(spec)) return color(hexOf(spec));
    if (typeof spec !== 'string') return spec;
    let c = parsed.get(spec);
    if (!c) parsed.set(spec, (c = spec[0] === '#' ? nearest(spec) : named(spec)));
    return c;
}
function named(spec) {
    const [name, tone = '5'] = spec.split(':');
    if (!ramps[name]) throw new Error(`unknown colour "${spec}", ramps are ${Object.keys(ramps).join(', ')}`);
    return { ramp: ramps[name], tone: Number(tone) };
}
function nearest(hex) {
    const p = toLab(rgbOf(hex));
    let best = { d: 1e9 };
    for (const name of Object.keys(RAMPS)) {
        const { labs } = ramps[name];
        for (let i = 1; i < labs.length; i++) {
            const a = labs[i - 1], ab = labs[i].map((v, c) => v - a[c]);
            const f = clamp(ab.reduce((s, v, c) => s + v * (p[c] - a[c]), 0) / ab.reduce((s, v) => s + v * v, 0));
            const d = Math.hypot(...ab.map((v, c) => a[c] + v * f - p[c]));
            if (d < best.d) best = { d, ramp: ramps[name], tone: i - 1 + f };
        }
    }
    return { ramp: best.ramp, tone: best.tone };
}

// Source of src/engine/view3d/model/MasterPalette.ts.
export function paletteSource() {
    const rows = (list, per) => Array.from({ length: Math.ceil(list.length / per) }, (_, i) => '    ' + list.slice(i * per, i * per + per).join(', ') + ',').join('\n');
    const hex = (bytes) => '0x' + bytes.map((v) => v.toString(16).padStart(2, '0')).join('');
    const at = (list, n) => Array.from({ length: 256 }, (_, i) => hex([...list.subarray(i * n, i * n + n)]));
    const table = (list) => Object.entries(list).map(([k, v]) => `    ${k}: ${v},`).join('\n');
    return `// Written by \`node scripts/models/build.mjs --palette\` from scripts/models/lib/palette.mjs. Change that file, not this one.

/** 0xRRGGBB per index. 16 to 31 hold a red player, brightest first; the renderer puts the colours of the owner there. */
export const MASTER_COLORS: readonly number[] = [
${rows(at(COLORS, 3), 8)}
];

/** 0xLLGGTTSS per index: own light, gloss, 0xff = colour of the player, 0xff = snow stays on it. */
export const MASTER_PROPERTIES: readonly number[] = [
${rows(at(PROPERTIES, 4), 8)}
];

/** First index of every ramp of eight tones, dark to light. */
export const RAMP_START = {
${table(Object.fromEntries(Object.keys(RAMPS).map((n) => [n, ramps[n].first])))}
} as const;
export type RampName = keyof typeof RAMP_START;

/** Lamps and lit windows: go dark when the owner has no power. */
export const LAMP_INDEX = {
${table(LAMP)}
} as const;

/** Glow that needs no power. */
export const GLOW_INDEX = {
${table(GLOW)}
} as const;

export const HOLE_INDEX = 0;
export const OUTLINE_INDEX = ${OUTLINE};
export const TEAM_START = 16;
export const TEAM_TONES = 16;

/** The two rows of the palette texture as RGBA bytes: 256 colours, then 256 properties. */
export function buildMasterPalette(): Uint8Array {
    const rows = new Uint8Array(256 * 4 * 2);
    for (let i = 0; i < 256; i++) {
        const color = MASTER_COLORS[i], props = MASTER_PROPERTIES[i];
        rows.set([color >>> 16, (color >>> 8) & 255, color & 255, 255], i * 4);
        rows.set([props >>> 24, (props >>> 16) & 255, (props >>> 8) & 255, props & 255], (256 + i) * 4);
    }
    return rows;
}
`;
}
