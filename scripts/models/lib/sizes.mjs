// Sizes in life and budgets of the models, section 2 and 3 of REAL.md as numbers.

// Length of the hull, width, height without aerials in metres; how far the gun reaches beyond the hull.
const list = (text) => text.trim().split(/\s+/).map(Number);
const row = (text, gun) => ({ size: list(text), ...(gun && { gun }) });
const CAR = row('4.5 1.8 1.45'), LONG = { SUV: row('4.8 1.95 1.85'), PICK: row('5.4 1.95 1.85') };
export const SIZES = {
    GTNK: row('6.3 3.3 2.4', 1.9), SREF: row('6.3 3.3 3.1'), RTNK: row('6 3.2 2.3'), TNKD: row('6.4 3.3 2.2'), HWTZ: row('6.2 3.1 3'), ROBO: row('4.2 2.9 2'), BFRT: row('8.5 5.2 4'),
    FV: row('5.4 2.6 2.3'), CMIN: row('7 3.6 3.3'), CMON: row('7.9 3.6 3.9'), MCV: row('8.5 4.2 3.8'), LCRF: row('14 7 5'),
    HTNK: row('6.2 3.4 2.4', 1.9), MTNK: row('7.4 4.4 3', 1.6), LTNK: row('5.6 3.1 2.3'), YTNK: row('5.6 3.1 3'), TTNK: row('6 3.3 2.9'), TELE: row('6 3.2 3.8'), MIND: row('6.5 3.8 3.4'), CAOS: row('2.2 1.6 1.2'),
    HTK: row('6 2.4 2.6'), V3: row('7.8 3.1 3'), V3WO: row('7.8 3.1 3'), DTRUCK: row('6.6 2.5 2.7'), HARV: row('7.4 3.7 3.4'), HORV: row('7.4 3.7 3.4'), SMCV: row('8.6 4.2 3.8'), PCV: row('8.6 4.2 3.8'),
    SMIN: row('8 4.4 3.8'), DRON: row('1.6 1.6 0.9'), V3ROCKET: row('7.5'),
    CAR, TAXI: CAR, YCAB: CAR, BCAB: CAR, COP: CAR, EUROC: CAR, STANG: CAR, SUVB: LONG.SUV, SUVW: LONG.SUV, LIMO: row('7.5'), PICK: LONG.PICK, PTRUCK: LONG.PICK,
    BUS: row('9.5 2.5 3'), DDBX: row('9.5 2.5 4.4'), TRUCKA: row('7 2.5 2.8'), TRUCKB: row('7 2.5 2.8'), TRACTOR: row('4 2 2.6'),
    FALC: row('14 9.3'), BEAG: row('14 10'), HORNET: row('13 9'), ASW: row('17 14'), SCHP: row('17'), SCHD: row('17'), HIND: row('17'), ZEP: row('67'), PDPLANE: row('30'), CARGOPLANE: row('30'),
    DEST: row('45'), CARRIER: row('60'), DRED: row('50'), SUB: row('30'), HYD: row('13'),
};
// How far a model may be off: the long ones are only approximated.
export const slack = (kind, axis) => (kind === 'ship' ? 0.2 : kind === 'aircraft' ? 0.12 : axis === 2 ? 0.12 : 0.08);

const SMALL = new Set('CAR TAXI YCAB BCAB COP EUROC STANG SUVB SUVW LIMO PICK PTRUCK JEEP BUS DDBX WINI TRUCKA TRUCKB PROPA AMBU FTRK TRACTOR CONA FV HTK DTRUCK CAOS DRON ROBO V3 V3WO'.split(' '));
// Triangles: core at most, detail at least and at most, fine at most.
const BUDGETS = {
    tank: [1500, 4000, 8000, 22000], car: [900, 2500, 4500, 12000], aircraft: [1200, 3000, 6000, 16000], ship: [2500, 8000, 14000, 35000], house: [2000, 4000, 9000, 20000], works: [3500, 8000, 14000, 45000], person: [700, 1200, 1600, 3500],
    tree: [400, 600, 3000, 8000], prop: [400, 60, 1500, 4000], projectile: [300, 40, 1500, 4000], bridge: [2500, 1000, 8000, 20000],
};
/** Who digs in brings sandbags or a shield along. */
const DUG_IN = 1.6;
// A definition may say itself what it is: { budget: 'works' }.
export function budgetOf(name, { kind, budget, foundation: [w, h] = [1, 1] }, state) {
    const what = budget ?? { vehicle: SMALL.has(name) ? 'car' : 'tank', building: w * h > 6 ? 'works' : 'house', animal: 'person', wall: 'prop', overlay: 'prop' }[kind] ?? kind;
    if (!BUDGETS[what]) throw new Error(`${name}: unknown budget "${what}": ${Object.keys(BUDGETS).join(', ')}`);
    return kind === 'person' && state !== 'normal' ? BUDGETS[what].map((n) => n * DUG_IN) : BUDGETS[what];
}
