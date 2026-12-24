// Flags, beacons, mines, ice, craters, burnt ground, tracks and fences of rails.
import * as G from '../nature/goods.mjs';
import { burn, crater } from '../nature/ground.mjs';
import * as P from '../nature/street.mjs';
import * as W from '../nature/ways.mjs';

/** One pack for all of it, see build.mjs. */
export const together = true;

const RIGHT = Math.PI / 2;
const prop = (kind, o, turn = 0) => ({ kind: 'prop', build(m) { m.push().rotZ(turn); kind(m, o); m.pop(); } });
const cell = (draw) => ({ kind: 'overlay', build: draw });
const mark = (draw, o, more) => ({ kind: 'overlay', ...more, build(m) { draw(m, o); } }), WET = { states: ['wet'] }, BIG = { foundation: [2, 2] };

const lines = ['x', 'y', 'down', 'across', 'x-11', 'x-1-1', 'x11', 'x1-1', 'y-11', 'y-1-1', 'y11', 'y1-1', 'turn11', 'turn-11', 'turn-1-1', 'turn1-1'];
// More numbers of the game that show the six pictures of `of` again.
const alike = (name, from, count, of, digits = 2) => Object.fromEntries(Array.from({ length: count }, (_, i) => [name + String(from + i).padStart(digits, '0'), { same: `${of}0${((from + i - 1) % 6) + 1}` }]));
const numbered = (name, list, make) => Object.fromEntries(list.map((q, i) => [`${name}${String(i + 1).padStart(2, '0')}`, make(q, i)]));

export const models = {
    BEACON: prop(P.beacon, {}), FLAG: prop(P.flag, {}), MINE_SEA: prop(P.seamine, {}), MINE_LAND: prop(P.landmine, {}),

    ICE01: { kind: 'prop', foundation: [2, 2], build(m) { G.floe(m, 40, 40, 78, 76, 1); } }, ICE02: { kind: 'prop', foundation: [1, 2], build(m) { G.floe(m, 20, 40, 38, 78, 2); } }, ICE03: { kind: 'prop', foundation: [2, 1], build(m) { G.floe(m, 40, 20, 78, 38, 3); } },
    ICE04: prop((m) => G.floe(m, 0, 0, 36, 34, 4)), ICE05: prop((m) => { G.floe(m, -6, -4, 24, 28, 5); G.floe(m, 12, 9, 12, 14, 6, 1.6); }),

    ...numbered('CRATER', [11.5, 10.5, 12, 9.5, 11, 12.4], (r, i) => mark(crater, { r, seed: i + 1 }, WET)),
    CRATER11: mark(crater, { r: 22, high: 5, n: 20, clods: 16, seed: 11, at: [40, 40] }, { ...BIG, ...WET }), CRATER12: mark(crater, { r: 21.5, high: 5.6, n: 20, clods: 16, seed: 12, at: [40, 40] }, { ...BIG, ...WET }),
    ...numbered('BURN', [14, 12, 15, 13, 14.5, 11], (r, i) => mark(burn, { r, seed: i + 1 })),
    BURNT07: mark(burn, { seed: 7, at: [40, 20], stretch: [1.9, 1] }, { foundation: [2, 1] }), BURNT08: mark(burn, { seed: 8, at: [40, 20], stretch: [1.9, 1] }, { foundation: [2, 1] }),
    BURNT09: mark(burn, { seed: 9, at: [20, 40], stretch: [1, 1.9] }, { foundation: [1, 2] }), BURNT10: mark(burn, { seed: 10, at: [20, 40], stretch: [1, 1.9] }, { foundation: [1, 2] }),
    BURNT11: mark(burn, { r: 25, seed: 11, at: [40, 40] }, BIG), BURNT12: mark(burn, { r: 26, seed: 12, at: [40, 40] }, BIG),
    ...alike('CRATER', 7, 4, 'CRATER'), ...alike('CR', 1, 6, 'CRATER', 1), ...alike('BURN', 7, 10, 'BURN'), ...alike('BURNT', 1, 6, 'BURN'),

    ...numbered('TRACKS', lines, (q) => cell((m) => W.track(m, W.LINES[q]))),
    TRACKS_END: cell((m) => W.track(m, W.LINES.x, { stop: true })),
    ...numbered('TRTUNN', [0, RIGHT, Math.PI, -RIGHT], (a) => cell((m) => { m.push().rotZ(a); W.portal(m); m.pop(); })),
    FENCE_RAIL_1: cell((m) => W.fence(m, ['+x', '-x'])), FENCE_RAIL_2: cell((m) => W.fence(m, ['+x', '+y'])),
};
