// Ore, gems and drills. The state is the density of the overlay: '0' to '10', normal = 11, the fullest one.
import { GEMS, STAGES, drill, gems, ore } from '../nature/ore.mjs';

/** One pack for all of it, see build.mjs. */
export const together = true;

const LAYOUTS = 5, states = Array.from({ length: STAGES - 1 }, (_, i) => String(i)), two = (i) => String(i).padStart(2, '0');
const grown = (draw, o) => ({ kind: 'overlay', states, build(m) { draw(m, { ...o, stage: m.state === 'normal' ? STAGES - 1 : Number(m.state) }); } });
const list = (count, make) => Object.fromEntries(Array.from({ length: count }, (_, i) => make(i + 1)));
const kinds = Object.keys(GEMS), pair = (i) => [kinds[(i - 1) % 4], kinds[(i + ((i - 1) >> 2)) % 4]];

export const models = {
    ...list(LAYOUTS, (i) => [`TIB${two(i)}`, grown(ore, { seed: i })]),
    ...list(12, (i) => [`GEM${two(i)}`, grown(gems, { seed: i + 20, colours: pair(i) })]),
    ...list(3, (i) => [`TIBTRE${two(i)}`, { kind: 'overlay', build(m) { m.push().rotZ((i - 1) * 0.5); drill(m, { seed: i }); m.pop(); } }]),
    ...list(20 - LAYOUTS, (i) => [`TIB${two(i + LAYOUTS)}`, { same: `TIB${two(((i - 1) % LAYOUTS) + 1)}` }]),
    ...Object.assign({}, ...['TIB2_', 'TIB3_'].map((name) => list(20, (i) => [name + two(i), { same: `TIB${two(((i - 1) % LAYOUTS) + 1)}` }]))),
};
