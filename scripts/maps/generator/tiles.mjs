// The pictures of the ground: painted by the lab, kept once for all maps of a theatre, and packed into tile files.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deserialize, serialize } from 'node:v8';
import { HARNESS, TMP, WORK } from './paths.mjs';

const { CellPainter } = await import(HARNESS + '/assets/game/_cells.mjs');
const { iso } = await import(HARNESS + '/assets/game/_palettes.mjs');
const { theaterIni } = await import(HARNESS + '/assets/game/_gamedata.mjs');
const { writeTmp } = await import(HARNESS + '/lib/tmp.mjs');
const { readMix } = await import(HARNESS + '/lib/mix.mjs');

export const RES = WORK + '/public/cdn/game-res/v2/';
export const THEATERS = {
    temperate: { ext: '.tem', old: 'isotemp.mix', mix: 'tem.mix', ini: 'TEMPERATE', light: { Ambient: 1, Red: 1, Green: 1, Blue: 1, Ground: 0, Level: 0.032 } },
    snow: { ext: '.sno', old: 'isosnow.mix', mix: 'sno.mix', ini: 'SNOW', light: { Ambient: 0.98, Red: 0.98, Green: 1, Blue: 1.04, Ground: 0, Level: 0.03 } },
    urban: { ext: '.urb', old: 'isourb.mix', mix: 'urb.mix', ini: 'URBAN', light: { Ambient: 0.98, Red: 1.02, Green: 1, Blue: 0.98, Ground: 0, Level: 0.03 } },
};
/** Tile sets that take the pictures, by number. The app puts no edges of its own on any of them. */
const SETS = {
    temperate: { ramp: 9, cliff: 10, shore: 12, wcliff: 15, road: 20, water: 21, ground: 35, pave: 38, sand: 74, dirt: 16 },
    urban: { ramp: 9, cliff: 10, shore: 12, wcliff: 15, road: 20, water: 21, ground: 35, pave: 38 },
    snow: { ramp: 9, cliff: 10, shore: 12, wcliff: 15, road: 20, water: 21, ground: 40, pave: 69 },
};
const LARGEST = 256;

/** The painter of the lab with one rule more: the sea may touch a cliff, but never covers what is above it. */
class SeaPainter extends CellPainter {
    describe(world, rx, ry) {
        const c = super.describe(world, rx, ry);
        if (c.hasWater && (world.isHigh(rx, ry) || world.fixed.has(ry * 512 + rx))) { c.water = [-2, -2, -2, -2]; c.hasWater = false; }
        return c;
    }
}
const mark = (t) => createHash('md5').update(t.diamond).update(t.extra ? t.extra.data : '').update(`${t.extra?.y}:${t.ramp}:${t.terrain}`).digest('base64');

/** Reads a tile file: its pictures the way the painter makes them. */
function readTmp(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), w = v.getInt32(0, true), h = v.getInt32(4, true), out = [];
    for (let i = 0; i < w * h; i++) {
        const p = v.getInt32(16 + i * 4, true);
        const y = v.getInt32(p + 4, true), extraY = v.getInt32(p + 24, true), extraW = v.getInt32(p + 28, true), extraH = v.getInt32(p + 32, true), flags = v.getUint32(p + 36, true);
        const data = p + 52, diamond = bytes.slice(data, data + 900);
        out.push({ diamond, terrain: bytes[p + 41], ramp: bytes[p + 42], extra: flags & 1 ? { x: 0, y: extraY - y, w: extraW, h: extraH, data: bytes.slice(data + 900, data + 900 + extraW * extraH) } : null, first: v.getInt32(16, true) === p && i > 0 });
    }
    return out.filter((t, i) => i === 0 || !t.first);
}

export class TileStore {
    constructor(theater) {
        this.theater = theater;
        this.painter = new SeaPainter(theater, iso[theater]);
        this.cacheFile = `${TMP}/pictures-${theater}.bin`;
        if (existsSync(this.cacheFile)) this.painter.cache = deserialize(readFileSync(this.cacheFile));
        this.known = this.painter.cache.size;
        this.sets = [];
        for (let i = 0, first = 0; ; i++) {
            const s = theaterIni[theater].get('TileSet' + String(i).padStart(4, '0'));
            if (!s) break;
            const count = Number(s.get('TilesInSet') ?? 0);
            this.sets.push({ file: s.get('FileName'), count, first });
            first += count;
        }
        // What the three maps of the lab already brought.
        this.seen = new Map();
        this.fresh = {};
        this.next = {};
        const T = THEATERS[theater], old = readMix(new Uint8Array(readFileSync(RES + T.old)));
        for (const [kind, number] of Object.entries({ plain: 0, ...SETS[theater] })) {
            const set = this.sets[number];
            let file = 1;
            for (; ; file++) {
                const bytes = old.get(set.file + String(file).padStart(2, '0') + T.ext);
                if (!bytes) break;
                readTmp(bytes).forEach((t, sub) => this.seen.set(mark(t), { tile: set.first + file - 1, sub }));
            }
            this.next[kind] = file;
        }
        this.oldPictures = this.seen.size;
    }
    /** Tile number and part for a cell. */
    place(world, rx, ry) {
        const t = this.painter.paint(world, rx, ry), plain = (t.hash ??= mark(t));
        // The set of the plain ground is called grass, and the app goes by the name: a map that is all sand would turn into a meadow.
        const own = world.base === 'sand' && this.seen.get(plain)?.tile === 0 ? world.mat(rx, ry) : '', isBare = (own === 'sand' || own === 'dirt') && [1, 2, 3].every((i) => world.mat(rx + (i & 1), ry + (i >> 1)) === own), hash = isBare ? plain + own : plain;
        let e = this.seen.get(hash);
        if (!e) {
            const kind = isBare ? own : SETS[this.theater][t.kind] === undefined ? 'ground' : t.kind, list = (this.fresh[kind] ??= []), file = this.next[kind] + Math.floor(list.length / LARGEST), set = this.sets[SETS[this.theater][kind]];
            if (file > set.count) throw new Error(`${this.theater}: too many pictures of kind ${kind}, the set ${set.file} has room for ${set.count} files`);
            e = { tile: set.first + file - 1, sub: list.length % LARGEST };
            list.push(t);
            this.seen.set(hash, e);
        }
        return { ...e, terrain: t.terrain, kind: t.kind, ramp: t.ramp };
    }
    /** The new tile files. */
    files() {
        const out = {}, T = THEATERS[this.theater];
        for (const [kind, list] of Object.entries(this.fresh)) {
            const set = this.sets[SETS[this.theater][kind]];
            for (let i = 0; i < list.length; i += LARGEST) {
                const part = list.slice(i, i + LARGEST);
                out[set.file + String(this.next[kind] + i / LARGEST).padStart(2, '0') + T.ext] = writeTmp({
                    w: Math.min(16, part.length), h: Math.ceil(part.length / 16),
                    tiles: part.map((t) => ({ diamond: t.diamond, extra: t.extra ?? undefined, terrain: t.terrain, ramp: t.ramp, height: 0, radarLeft: t.radarLeft, radarRight: t.radarRight })),
                });
            }
        }
        return out;
    }
    count() { return Object.fromEntries(Object.entries(this.fresh).map(([k, l]) => [k, l.length])); }
    save() { if (this.painter.cache.size !== this.known) { mkdirSync(TMP, { recursive: true }); writeFileSync(this.cacheFile, serialize(this.painter.cache)); this.known = this.painter.cache.size; } }
}
