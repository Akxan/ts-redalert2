// Paints of the blue side: clean light grey, dark steel for what is bare. The kit paints in the cream of the other side unless it is told otherwise;
// `U` is the same kit with these paints as its default: U.hatch(m, x, y, z, r, { name }). All numbers before the options have to be given.
import { G, M, S } from './gear.mjs';

export const A = {
    armour: M.paint('steel:5'), armourDark: M.paint('steel:3.6'), cast: M.paint('steel:5.2', { surface: 'cast' }), castDark: M.paint('steel:3.8', { surface: 'cast' }),
    // Rolled sheet, a tone lighter than the armour: boxes, lids, covers
    sheet: M.paint('steel:5.6'), team: S.team, teamDark: S.teamDark,
    // Machines for work: hoods and cabs, decks with a raised pattern, rails to hold on to
    light: M.paint('steel:5.9'), deck: M.paint('steel:4.2', { surface: 'tread' }), rail: M.paint('gold:4.4'),
    rubber: M.paint('ink:5.8', { kind: 'none', surface: 'rubber' }), belt: M.cloth('olive:3', { fold: 0.05, pitch: 1.2, surface: 'canvas' }), duffel: M.cloth('olive:4', { fold: 0.12, pitch: 2, surface: 'canvas' }), blanket: M.cloth('stone:3.4', { fold: 0.1, pitch: 1.4, surface: 'cloth' }),
    copper: M.paint('copper:4.6', { kind: 'metal', surface: 'none' }), ceramic: M.paint('white:5.4', { kind: 'none', gloss: 0.9, surface: 'none' }), warning: M.paint('gold:5', { surface: 'plate' }),
    overall: M.cloth('cloth:3.2', { fold: 0.1, pitch: 1.4, surface: 'cloth' }), skin: M.paint('skin:4.2', { kind: 'none', surface: 'skin' }), jacket: M.cloth('orange:4.4', { fold: 0.1, pitch: 1.2, surface: 'cloth' }),
};
/** Colour of the discs of wheels. */
export const DISC = 'steel:4.7';
/** Disc of road wheels at the places `at` = [[x, z], …] with n dark openings of radius r at the distance q from the axle: painted, for they are too many to be cut. */
export const pierced = (at, q, r, n = 6, c = DISC) => M.make((o, s, t, w, h, X, Y, Z) => {
    const [x, z] = at.reduce((best, p) => (Math.hypot(X - p[0], Z - p[1]) < Math.hypot(X - best[0], Z - best[1]) ? p : best)), far = Math.hypot(X - x, Z - z), step = (Math.PI * 2) / n, turn = Math.atan2(Z - z, X - x) + x, a = M.mod(turn, step) - step / 2, u = far * Math.cos(a) - q, v = far * Math.sin(a), d = Math.hypot(u, v);
    M.set(o, d < r ? 'ink:3' : c, d < r ? 1 : d < r + 0.17 ? 1.2 : far < q * 0.42 ? 1.12 : far < q * 0.62 ? 0.86 : 1);
}, { surface: 'cast', place: true });

// count = arguments between the model and the options.
const painted = (name, count, paint) => (m, ...args) => G[name](m, ...args.slice(0, count), { ...paint, ...args[count] });
const grey = { mat: A.armour }, sheet = { mat: A.sheet };
export const U = {
    ...G,
    track: painted('track', 0, { disc: DISC }), wheels: painted('wheels', 1, { disc: DISC }), tyre: painted('tyre', 2, { disc: DISC }),
    fender: painted('fender', 0, grey), skirt: painted('skirt', 0, { mats: [S.team] }), hatch: painted('hatch', 4, grey), cupola: painted('cupola', 4, grey), sight: painted('sight', 3, grey),
    stowage: painted('stowage', 6, sheet), gunBarrel: painted('gunBarrel', 5, grey), mantlet: painted('mantlet', 3, { mat: A.cast }), door: painted('door', 6, grey),
};
