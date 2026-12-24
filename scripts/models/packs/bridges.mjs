// Bridges. LOBRDG (wood) and LOBRDB (concrete) lie low over the water, one model per number of the overlay.
// BRIDGE, BRIDGB and RAILBRDG are high: the deck lies four levels above the ground. _X runs along rx, _Y along ry; the state is
// the number of the overlay counted from the start of its direction: normal = 0, '1' to '8'. 'start' and 'end' are the pieces
// that rest on the land: start = the end with the smaller rx or ry.
import { railBridge, roadBridge, woodBridge } from '../nature/bridges.mjs';

/** One pack for all of it, see build.mjs. */
export const together = true;

const HIGH = 65.33, HEADS = { _X: { start: 20, end: 18 }, _Y: { start: 22, end: 24 } }, STATES = ['1', '2', '3', '4', '5', '6', '7', '8'];
const low = (name, draw) => Object.fromEntries(Array.from({ length: 26 }, (_, v) => [`${name}${String(v + 1).padStart(2, '0')}`, { kind: 'bridge', foundation: (v >= 9 && v < 18) || v >= 22 ? [3, 1] : [1, 3], build(m) { draw(m, v); } }]));
const high = (name, draw, heads) => Object.fromEntries([['_X', 0, [1, 3]], ['_Y', 9, [3, 1]]].map(([axis, from, foundation]) => [name + axis, {
    kind: 'bridge', foundation, states: heads ? [...STATES, 'start', 'end'] : STATES,
    build(m) { draw(m, HEADS[axis][m.state] ?? from + (m.state === 'normal' ? 0 : Number(m.state)), { high: HIGH }); },
}]));

export const models = { ...low('LOBRDG', woodBridge), ...low('LOBRDB', roadBridge), ...high('BRIDGE', roadBridge, true), ...high('BRIDGB', woodBridge, true), ...high('RAILBRDG', railBridge) };
