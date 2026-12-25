// Turns a finished plan into a .map file with its preview, and measures how fair it is.
import { HARNESS } from './paths.mjs';
import { THEATERS } from './tiles.mjs';

const { writeMap } = await import(HARNESS + '/lib/map.mjs');
const { compose, shrink } = await import(HARNESS + '/assets/game/_compose.mjs');
const { hex } = await import(HARNESS + '/lib/draw.mjs');

const TREE_DOT = { temperate: '#22380f', snow: '#4a5a40', urban: '#22380f' };
export const localOf = (world) => ({ x: 2, y: 5, w: world.W - 4, h: world.H - 11 });

/** The map from above. `width` in pixels, about. */
export function picture(world, store, width) {
    const local = localOf(world), k = Math.max(2, Math.round((local.w * 60) / width));
    const small = shrink(compose(world, store.painter, { u0: local.x, v0: local.y, u1: local.x + local.w, v1: local.y + local.h }), k);
    const dot = (rx, ry, color, r = 0) => {
        const z = world.cell(rx, ry)?.z ?? 0, x = Math.floor((((rx - ry + world.W - 1) / 2 + 0.5 - local.x) * 60) / k), y = Math.floor((((rx + ry - world.W - 1) / 2 + 0.5 - local.y) * 30 - z * 15) / k);
        for (let j = -r; j <= r; j++) for (let i = -r - (k > 14 ? 1 : Math.round(20 / k)); i <= r; i++) small.set(x + i, y + j, hex(color));
    };
    for (const o of world.overlays.values()) dot(o.rx, o.ry, (o.id >= 205 && o.id <= 230) || (o.id >= 74 && o.id <= 99) ? '#8a8478' : o.id >= 102 && o.id <= 121 ? '#d8a428' : o.id >= 27 && o.id <= 38 ? '#a060d0' : '#6a6258', k > 14 ? 0 : 1);
    for (const t of world.objects.terrain) if (/^TREE/.test(t.name)) dot(t.rx, t.ry, TREE_DOT[world.theater], k > 14 ? 0 : 1);
    for (const s of world.objects.structures) dot(s.rx + 1, s.ry + 1, s.name === 'CAOILD' ? '#c03a20' : '#b8a890', k > 14 ? 1 : Math.round(24 / k));
    return small;
}
export function mapText(world, store, { name, players, modes }) {
    const T = THEATERS[world.theater], tiles = [];
    for (const [key, cell] of world.cells) { const rx = key % 512, ry = (key - rx) / 512, { tile, sub } = store.place(world, rx, ry); tiles.push({ rx, ry, z: cell.z, tile, sub }); }
    const small = picture(world, store, 240), rgb = new Uint8Array(small.w * small.h * 3);
    for (let i = 0; i < small.w * small.h; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = small.rgba[i * 4 + c];
    return {
        small,
        text: writeMap({
            size: { w: world.W, h: world.H }, local: localOf(world), theater: T.ini, waypoints: world.starts, preview: { w: small.w, h: small.h, rgb }, tiles, overlays: [...world.overlays.values()],
            sections: {
                Basic: { Name: name, Author: 'Map generator', Official: 'yes', GameMode: modes, NewINIFormat: 4, MultiplayerOnly: 1, MinPlayer: 2, MaxPlayer: players },
                Lighting: Object.fromEntries(Object.entries({ ...T.light, ...world.light }).map(([k, v]) => [k, v.toFixed(6)])),
                Terrain: Object.fromEntries(world.objects.terrain.map((t) => [t.ry * 1000 + t.rx, t.name])),
                Structures: Object.fromEntries(world.objects.structures.map((s, i) => [i, [s.owner, s.name, s.health, s.rx, s.ry, 64, 'None', 1, 0, 1, 0, 0, 'None', 'None', 'None', 1, 0].join(',')])),
            },
        }),
    };
}
