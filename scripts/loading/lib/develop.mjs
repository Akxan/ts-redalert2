// Turns the film into a painting: every surface keeps the ramp it was modelled with, the light picks the tone.
import { COLORS } from '../../models/lib/palette.mjs';
import { ramps, teamRamp } from '../../models/lib/palette.mjs';
import { RAMP_ID, RAMP_NAMES } from './meshes.mjs';
import { clamp, labOf, labOfHex, lerp, light, lightOfLab, mix3, noise2, smooth, toLinear } from './math.mjs';
import { F, LAYERS, STRIDE } from './tracer.mjs';

const rampLight = RAMP_NAMES.map((name) => (name ? Array.from({ length: 8 }, (_, t) => {
    const r = ramps[name], i = r.first + Math.round((t / 7) * (r.count - 1)) * r.step;
    return [0, 1, 2].map((c) => toLinear(COLORS[i * 3 + c]));
}) : null));
const teams = new Map();
const teamLight = (hex) => {
    let r = teams.get(hex);
    if (!r) {
        const all = teamRamp(hex).map((c) => c.map((v) => toLinear(Math.round(v)))).reverse();
        teams.set(hex, r = Array.from({ length: 8 }, (_, t) => all[Math.round((t / 7) * 15)]));
    }
    return r;
};
const between = (list, tone) => {
    const t = clamp(tone, 0, 7), i = Math.min(6, Math.floor(t));
    return mix3(list[i], list[i + 1], t - i);
};

/** Too much light turns a colour pale. Cutting its channels off would turn orange into yellow. */
function exposed(color) {
    const most = Math.max(...color);
    if (most <= 1) {
        return color;
    }
    const pale = Math.min(0.62, (1 - 1 / most) * 0.72);
    return color.map((v) => v / most + (1 - v / most) * pale);
}

/** Smooths measured light among pixels of the same surface, so that few rays are enough and tones stay whole. */
function relax(film, width, height, looks, layer = 0) {
    const fields = [F.key, F.sky, F.lamp, F.lamp + 1, F.lamp + 2, F.lamp + 3], step = STRIDE * LAYERS, n = width * height;
    for (const gap of [1, 2]) {
        const out = new Float32Array(n * 6);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * width + x, a = i * step + layer * STRIDE;
                if (!film[a]) {
                    continue;
                }
                const sum = [0, 0, 0, 0, 0, 0], flat = looks[film[a] - 1].detail === 0 ? 2 : 1;
                let total = 0;
                for (let dy = -2; dy <= 2; dy++) {
                    for (let dx = -2; dx <= 2; dx++) {
                        const p = x + dx * gap, q = y + dy * gap;
                        if (p < 0 || q < 0 || p >= width || q >= height) {
                            continue;
                        }
                        const b = (q * width + p) * step + layer * STRIDE;
                        if (film[b] !== film[a]) {
                            continue;
                        }
                        const dot = film[a + F.nx] * film[b + F.nx] + film[a + F.ny] * film[b + F.ny] + film[a + F.nz] * film[b + F.nz];
                        const near = 1 - Math.min(1, Math.abs(film[a + F.depth] - film[b + F.depth]) / (film[a + F.depth] * 0.02 + 0.05));
                        const w = (dot > 0.9 ? 1 : dot > 0.75 ? 0.25 : 0) * near * (dx || dy ? 0.8 / Math.hypot(dx, dy) ** 0.7 : flat);
                        for (let k = 0; k < 6; k++) {
                            sum[k] += film[b + fields[k]] * w;
                        }
                        total += w;
                    }
                }
                for (let k = 0; k < 6; k++) {
                    out[i * 6 + k] = total ? sum[k] / total : film[a + fields[k]];
                }
            }
        }
        for (let i = 0; i < n; i++) {
            for (let k = 0; k < 6; k++) {
                film[i * step + layer * STRIDE + fields[k]] = out[i * 6 + k];
            }
        }
    }
}

/**
 * mood.key = colour and strength of the sun, mood.zenith / mood.side / mood.ground = open sky by direction,
 * mood.lamps = colours of the four lamp channels, mood.haze(distance, y) -> [0..1, lab], mood.steps = tones between black and white.
 * `lights` = how strong each lamp channel burns. Returns { lab, solid }: solid tells which pixels the plane fills.
 * Looks of a thing: haze (0..1 instead of the distance), detail (0 flat .. 1 as painted), gain, team, rim, line, lamps (light of its windows), soft (thin lines melt into what is behind), snow (how much of it lies on top, 0..1).
 */
export function develop({ film, world, sky, mood, lights = [1, 1, 1, 1] }) {
    const { width, height, looks, camera } = world, step = STRIDE * LAYERS, n = width * height;
    if (!film.calm) {
        relax(film, width, height, looks);
        relax(film, width, height, looks, 2);
        film.calm = true;
    }
    const key = light(mood.key[0], mood.key[1]), zenith = light(...mood.zenith), side = light(...mood.side), ground = light(...mood.ground), lampLight = (mood.lamps ?? []).map(([hex, k], i) => light(hex, k * (lights[i] ?? 1))), windowLight = light(...(mood.windows ?? ['#ffc469', 1.15]));
    const back = mood.back ? light(...mood.back) : null, sunTo = world.sun.to, steps = mood.steps ?? 26;
    const skyAt = (x, y) => {
        const i = (clamp(Math.round(y), 0, sky.rows - 1) * width + clamp(Math.round(x), 0, width - 1)) * 3;
        return [sky.lab[i], sky.lab[i + 1], sky.lab[i + 2]];
    };

    // Continuous colour of one record in OKLab.
    const shade = (a, calm = 1) => {
        const look = looks[film[a] - 1], surface = film[a + F.surface], distance = film[a + F.depth], nx = film[a + F.nx], ny = film[a + F.ny], nz = film[a + F.nz];
        const K = film[a + F.key], open = film[a + F.sky], paint = look.paints?.[surface];
        let own = 0, base, tone = film[a + F.tone];
        if (paint) {
            tone = paint.tone + (paint.pattern?.(film[a + F.u], film[a + F.v], film[a + F.x], film[a + F.y], distance, [nx, ny, nz]) ?? 0);
            base = paint.color ? paint.color.map((v) => v * 2 ** ((tone - paint.tone) * 0.4)) : between(paint.ramp === RAMP_ID.team && look.team ? teamLight(look.team) : rampLight[paint.ramp], tone);
            own = paint.glow ?? 0;
            const lamp = paint.light?.(film[a + F.u], film[a + F.v], film[a + F.x], film[a + F.y], distance);
            if (lamp) {
                [base, own] = lamp;
                own *= calm < 1 ? 0.55 : 1;
            }
        }
        else if (surface >= 1000) {
            const index = surface - 1000, lit = look.lamps ?? 1;
            base = [0, 1, 2].map((c) => toLinear(COLORS[index * 3 + c]));
            own = index >= 248 ? 1.3 * (look.glow ?? 1) : lit;
            if (index === 240 || index === 241) {
                base = windowLight;
            }
            if (calm < 1) {
                // Far windows mirrored in water would become a pattern of dots.
                base = mix3(base, between(rampLight[RAMP_ID.stone], look.level ?? 4.4), 1 - calm);
                own *= calm;
            }
        }
        else {
            const detail = look.detail ?? clamp(1.12 - distance / (look.far ?? 420), 0.35, 1);
            tone = lerp(look.level ?? 4.4, tone, detail * calm) + (look.lift ?? 0);
            base = between(surface === RAMP_ID.team && look.team ? teamLight(look.team) : rampLight[surface], tone);
        }
        if (look.snow && own < 0.5 && ny > 1.05 - look.snow * 0.62 - noise2(film[a + F.x] * 1.7 + 31, film[a + F.y] * 1.3 + distance * 1.7, 23) * 0.42) {
            base = between(rampLight[RAMP_ID.snow], 6.2);
            own = 0;
        }
        const up = ny * 0.5 + 0.5, gain = look.gain ?? 1, o = open ** (mood.crease ?? 1.25);
        const color = [0, 1, 2].map((c) => {
            let l = key[c] * K + lerp(side[c], zenith[c], clamp(ny * 0.9 + 0.1)) * o * (ny > 0 ? 1 : 1 + ny * 0.4) + ground[c] * (1 - up) * o;
            if (back) {
                // Bright horizon behind the scene: grazes everything that turns towards it.
                l += back[c] * Math.max(0, nx * sunTo[0] * 0.8 + nz * sunTo[2] * 0.55 + ny * 0.25) * o;
            }
            if (paint?.thin) {
                // Light shines through cloth from behind.
                l += key[c] * paint.thin * Math.max(0, -nx * sunTo[0] - ny * sunTo[1] - nz * sunTo[2]) * (0.35 + 0.65 * open);
            }
            for (let k = 0; k < lampLight.length; k++) {
                l += lampLight[k][c] * film[a + F.lamp + k];
            }
            return base[c] * l * gain * (1 - Math.min(1, own)) + base[c] * own;
        });
        const lab = labOf(exposed(color.map((v) => v / (1 + v * 0.18))));
        return fog(lab, look, distance, film[a + F.y], film[a + F.x]);
    };
    const fog = (lab, look, distance, y, x) => {
        const [k, color] = mood.haze(distance, y, x), h = look.haze ?? k;
        return h > 0 ? mix3(lab, look.hazeColor ? labOfHex(look.hazeColor) : color, Math.min(1, h)) : lab;
    };
    const water = (a) => {
        const paint = looks[film[a] - 1].paints[film[a + F.surface]], m = a + STRIDE * 2, { mirror } = paint, distance = film[a + F.depth];
        const seen = film[m] ? shade(m, distance > 100 ? 0.4 : 1) : skyAt(film[m + F.skyX], film[m + F.skyY]), cos = clamp((camera.eye - film[a + F.y]) / Math.hypot(distance, camera.eye));
        const least = mirror.least ?? 0.12, wet = paint.wet?.(film[a + F.x], distance) ?? 1, fresnel = clamp(least + (1 - least) * (1 - cos) ** 4) * (mirror.shine ?? 0.92) * wet, deep = mirror.deep ? labOfHex(mirror.deep) : shade(a);
        return fog(mix3(deep, [seen[0] * 0.97, seen[1], seen[2]], fresnel), looks[film[a] - 1], distance * 0.7, film[a + F.y], film[a + F.x]);
    };
    const colorOf = (a, x, y) => (film[a] ? (looks[film[a] - 1].paints?.[film[a + F.surface]]?.mirror && a % step === 0 ? water(a) : shade(a)) : skyAt(x, y));

    const lab = new Float32Array(n * 3), solid = new Uint8Array(n);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x, a = i * step;
            const b = a + STRIDE, first = film[a] ? looks[film[a] - 1] : null, second = film[b + F.cover] ? (film[b] ? looks[film[b] - 1] : {}) : null;
            solid[i] = first || second?.soft ? 1 : 0;
            if (!solid[i]) {
                continue;
            }
            let c = colorOf(a, x, y);
            if (second && (first?.soft || second.soft)) {
                const share = film[a + F.cover] / (film[a + F.cover] + film[b + F.cover]);
                c = mix3(colorOf(b, x, y), c, Math.round(share * 5) / 5);
            }
            lab.set(c, i * 3);
        }
    }
    calmWater({ film, world, lab });
    edges({ film, world, mood, lab });
    // Even tones: lightness moves in whole steps, the hue follows it.
    for (let i = 0; i < n; i++) {
        if (film[i * step]) {
            const L = lab[i * 3], q = (Math.round(L * steps) / steps), k = L > 0.02 ? q / L : 1;
            lab[i * 3] = q;
            lab[i * 3 + 1] *= lerp(1, k, 0.5);
            lab[i * 3 + 2] *= lerp(1, k, 0.5);
        }
    }
    return { lab, solid };
}

/** Reflections in level strokes: a speck of one or two pixels takes the tone in the middle of its row. */
function calmWater({ film, world: { width, height, looks }, lab }) {
    const step = STRIDE * LAYERS, from = Float32Array.from(lab), wet = (i) => film[i * step] && looks[film[i * step] - 1].paints?.[film[i * step + F.surface]]?.mirror;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            if (!wet(i)) {
                continue;
            }
            const row = [];
            for (let p = Math.max(0, x - 2); p <= Math.min(width - 1, x + 2); p++) {
                if (wet(y * width + p)) {
                    row.push(y * width + p);
                }
            }
            row.sort((a, b) => from[a * 3] - from[b * 3]);
            const k = row[row.length >> 1] * 3;
            lab.set([from[k], from[k + 1], from[k + 2]], i * 3);
        }
    }
}

/** Light along the edges that face the sun, a dark line along the others, folds and corners inside a thing. */
function edges({ film, world, mood, lab }) {
    const { width, height, looks } = world, step = STRIDE * LAYERS, rimLab = labOfHex(mood.rim ?? '#ffe2a6'), lineLab = labOfHex(mood.line ?? '#141724'), from = Float32Array.from(lab);
    const sun = world.sun.to, depthOf = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? -1 : film[(y * width + x) * step + F.depth]);
    const lights = new Float32Array(width * height), darks = new Uint8Array(width * height), jumpOf = (look, d) => Math.max(0.6 * look.scale ** 0.5, d * 0.03);
    const plain = (look, a) => look.paints?.[film[a + F.surface]]?.mirror || look.soft;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x, a = i * step;
            if (!film[a] || plain(looks[film[a] - 1], a)) {
                continue;
            }
            const d = film[a + F.depth], jump = jumpOf(looks[film[a] - 1], d);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const e = depthOf(x + dx, y + dy);
                if (e < 0 || e < d + jump) {
                    continue;
                }
                const toward = dx * sun[0] - dy * sun[1];
                if (toward > 0.05) {
                    lights[i] = Math.max(lights[i], Math.min(1, toward * 0.75 + 0.42));
                }
                else {
                    darks[i] = 1;
                }
            }
        }
    }
    // Single bright pixels are no edge but dirt.
    const lined = (x, y) => {
        let n = 0;
        for (let q = Math.max(0, y - 1); q <= Math.min(height - 1, y + 1); q++) {
            for (let p = Math.max(0, x - 1); p <= Math.min(width - 1, x + 1); p++) {
                n += lights[q * width + p] ? 1 : 0;
            }
        }
        return n > 2;
    };
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x, a = i * step;
            if (!film[a] || plain(looks[film[a] - 1], a)) {
                continue;
            }
            const look = looks[film[a] - 1], d = film[a + F.depth], jump = jumpOf(look, d), rim = look.rim ?? 0, line = look.line ?? 0, lit = lights[i] && lined(x, y) ? lights[i] : 0, dark = darks[i];
            let c = [from[i * 3], from[i * 3 + 1], from[i * 3 + 2]];
            const [haze] = mood.haze(d, film[a + F.y], film[a + F.x]), h = look.haze ?? haze;
            if (lit && rim) {
                c = mix3(c, rimLab, Math.min(0.92, lit * rim) * (1 - h * 0.7));
            }
            else if (dark && line) {
                c = mix3(c, lineLab, line * (1 - h));
            }
            else if (!lit) {
                // Corner inside the thing: the side that turns to the light is lighter, the other one darker.
                for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
                    const p = x + dx, q = y + dy;
                    if (p < 0 || q < 0 || p >= width || q >= height) {
                        continue;
                    }
                    const b = (q * width + p) * step;
                    if (film[b] !== film[a] || Math.abs(film[b + F.depth] - d) > jump) {
                        continue;
                    }
                    const dot = film[a + F.nx] * film[b + F.nx] + film[a + F.ny] * film[b + F.ny] + film[a + F.nz] * film[b + F.nz];
                    if (dot < 0.82) {
                        const mine = film[a + F.nx] * sun[0] + film[a + F.ny] * (sun[1] + 0.4) + film[a + F.nz] * sun[2], other = film[b + F.nx] * sun[0] + film[b + F.ny] * (sun[1] + 0.4) + film[b + F.nz] * sun[2];
                        c[0] += mine > other ? 0.032 * (1 - h) * (0.5 + c[0]) : -0.02 * (1 - h);
                        break;
                    }
                }
            }
            lab.set(c, i * 3);
        }
    }
}

export { lightOfLab, smooth };
