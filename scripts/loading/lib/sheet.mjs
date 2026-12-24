// All planes of a picture on one indexed PNG. Where they lie on it and where they belong stands in sheets.json, which
// becomes a part of the program and names the file together with a mark of its content.
import { createHash } from 'node:crypto';
import { encodeIndexed, screenOf } from './picture.mjs';

/** Puts rectangles onto shelves, the high ones first. Sets `sx`, `sy` and returns the size of the sheet. */
function pack(planes, width) {
    let x = 0, y = 0, shelf = 0;
    for (const p of [...planes].sort((a, b) => b.height - a.height)) {
        if (x + p.width > width) {
            x = 0;
            y += shelf;
            shelf = 0;
        }
        p.sx = x;
        p.sy = y;
        x += p.width;
        shelf = Math.max(shelf, p.height);
    }
    return [width, y + shelf];
}

/** Returns the file and what the program has to know about it. */
export function encodeSheet(name, { width, height, planes, palette, points }) {
    const full = planes.filter((p) => p.width), [w, h] = pack(full, Math.max(width, ...full.map((p) => p.width))), indices = new Uint8Array(w * h);
    for (const p of full) {
        for (let y = 0; y < p.height; y++) {
            indices.set(p.indices.subarray(y * p.width, (y + 1) * p.width), (p.sy + y) * w + p.sx);
        }
    }
    const colors = [[0, 0, 0, 0], ...palette.map(screenOf)];
    while (colors.length < 256) {
        colors.push([0, 0, 0]);
    }
    const png = encodeIndexed(w, h, indices, colors), mark = createHash('sha256').update(png).digest('hex').slice(0, 8);
    return { png, info: { file: `${name}.png?${mark}`, size: [width, height], planes: Object.fromEntries(full.map((p) => [p.name, [p.x, p.y, p.width, p.height, p.sx, p.sy]])), points } };
}
