// The painting in few colours: chooses the palette, cleans up lone pixels, writes indexed PNG files.
import { crc32, deflateSync } from 'node:zlib';
import { labOf, lightOfLab, rng, toLinear, toScreen } from './math.mjs';

const weightOf = (count) => count ** 0.62;

/** Finds `count` colours for lab numbers (3 per pixel). `keep` = colours that must be among them, as lab. */
export function choosePalette(lab, count, { keep = [], mask } = {}) {
    const cells = new Map();
    for (let i = 0; i < lab.length; i += 3) {
        if (mask && !mask[i / 3]) {
            continue;
        }
        const id = Math.round(lab[i] * 110) * 1048576 + (Math.round(lab[i + 1] * 130) + 128) * 1024 + Math.round(lab[i + 2] * 130) + 128;
        const cell = cells.get(id);
        if (cell) {
            cell[3]++;
        }
        else {
            cells.set(id, [lab[i], lab[i + 1], lab[i + 2], 1]);
        }
    }
    const points = [...cells.values()].map(([l, a, b, n]) => [l, a, b, weightOf(n)]), random = rng(5), far = points.map(() => Infinity), centers = keep.map((c) => [...c]);
    const update = (c) => points.forEach((p, i) => { far[i] = Math.min(far[i], distance(p, c)); });
    centers.forEach(update);
    while (centers.length < Math.min(count, points.length)) {
        // Next to the colours that are still served worst.
        let sum = 0;
        points.forEach((p, i) => { sum += far[i] * p[3]; });
        let at = random() * sum, i = 0;
        while (i < points.length - 1 && (at -= far[i] * points[i][3]) > 0) {
            i++;
        }
        centers.push(points[i].slice(0, 3));
        update(points[i]);
    }
    for (let round = 0; round < 14; round++) {
        const sums = centers.map(() => [0, 0, 0, 0]);
        for (const p of points) {
            const s = sums[nearest(centers, p)];
            s[0] += p[0] * p[3];
            s[1] += p[1] * p[3];
            s[2] += p[2] * p[3];
            s[3] += p[3];
        }
        sums.forEach((s, i) => {
            if (s[3] && i >= keep.length) {
                centers[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
            }
        });
    }
    return centers.sort((a, b) => a[0] - b[0]);
}
const distance = (p, c) => (p[0] - c[0]) ** 2 * 1.4 + (p[1] - c[1]) ** 2 * 1.7 + (p[2] - c[2]) ** 2 * 1.5;
function nearest(centers, p) {
    let best = 0, d = Infinity;
    for (let i = 0; i < centers.length; i++) {
        const e = distance(p, centers[i]);
        if (e < d) {
            d = e;
            best = i;
        }
    }
    return best;
}

export function toIndices(lab, palette, solid) {
    const out = new Uint8Array(lab.length / 3), known = new Map();
    for (let i = 0; i < out.length; i++) {
        if (solid && !solid[i]) {
            continue;
        }
        const p = [lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]], id = Math.round(p[0] * 400) * 1e8 + Math.round(p[1] * 400 + 400) * 1e4 + Math.round(p[2] * 400 + 400);
        let k = known.get(id);
        if (k === undefined) {
            known.set(id, k = nearest(palette, p));
        }
        out[i] = k;
    }
    return out;
}

/** Lone pixels join their neighbours; corners and lines of two pixels stay. `solid` = which pixels belong to the picture. */
export function clean(indices, width, height, palette, { rounds = 2, solid } = {}) {
    for (let r = 0; r < rounds; r++) {
        const from = Uint8Array.from(indices);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * width + x, me = from[i];
                if (solid && !solid[i]) {
                    continue;
                }
                let same = 0;
                const votes = new Map();
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) {
                            continue;
                        }
                        const j = i + dy * width + dx, o = from[j];
                        if (solid && !solid[j]) {
                            continue;
                        }
                        if (o === me) {
                            same += dx && dy ? 0.5 : 1;
                        }
                        else if (!dx || !dy) {
                            votes.set(o, (votes.get(o) ?? 0) + 1);
                        }
                    }
                }
                if (same < 1) {
                    let best = me, score = -1;
                    for (const [o, k] of votes) {
                        const s = k - distance(palette[o], palette[me]) * 14;
                        if (s > score) {
                            score = s;
                            best = o;
                        }
                    }
                    if (distance(palette[best], palette[me]) < 0.02) {
                        indices[i] = best;
                    }
                }
            }
        }
    }
    return indices;
}

const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
};
/** palette = [r, g, b(, a)] per index, 0..255. */
export function encodeIndexed(width, height, indices, palette) {
    const head = Buffer.alloc(13), raw = Buffer.alloc((width + 1) * height);
    head.writeUInt32BE(width, 0);
    head.writeUInt32BE(height, 4);
    head.set([8, 3, 0, 0, 0], 8);
    for (let y = 0; y < height; y++) {
        raw.set(indices.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
    }
    const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(palette.flatMap((c) => c.slice(0, 3).map(Math.round))))];
    if (palette.some((c) => c.length > 3 && c[3] < 255)) {
        const alpha = palette.map((c) => c[3] ?? 255);
        parts.push(chunk('tRNS', Buffer.from(alpha.slice(0, alpha.findLastIndex((a) => a < 255) + 1))));
    }
    return Buffer.concat([...parts, chunk('IDAT', deflateSync(raw, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
export const screenOf = (lab) => lightOfLab(lab).map((v) => Math.round(toScreen(v)));
export const labOfScreen = (rgb) => labOf(rgb.map((v) => toLinear(v)));
