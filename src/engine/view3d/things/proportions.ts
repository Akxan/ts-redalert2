import { Coords } from '@/game/Coords';
/**
 * World units per metre. A cell of the map is five metres wide, and everything is measured by that: people, doors,
 * vehicles, and how fast things fall.
 */
export const METER = Coords.LEPTONS_PER_TILE / 5;
/** World units per second and second. */
export const GRAVITY = 9.81 * METER;
/** Many effects were found with this pull, about three times the real one. */
export const OLD_PULL = 1500;
/** With this share of its speed a thing rises as high and flies as far as it did then, it only takes its time. */
export const PACE = Math.sqrt(GRAVITY / OLD_PULL);
/** Seconds something needs to fall that far. @param hold Share of its weight that still carries it, such as crushed floors below it */
export function fallSeconds(height: number, hold = 0): number {
    return Math.sqrt((2 * height) / (GRAVITY * (1 - hold)));
}
/**
 * Seconds in which something upright falls over its foot.
 * @param haste The harder it is pushed in the beginning the smaller, 3 to 4: `cosh` grows by that much on the way
 */
export function toppleSeconds(height: number, haste: number): number {
    return haste / Math.sqrt((1.5 * GRAVITY) / Math.max(1, height));
}
/** Models that were built to the scale of life say so. All others need one of the factors below. */
interface Sized {
    readonly name: string;
    readonly def: { readonly real?: boolean };
}
/** A soldier with helmet and boots stands 1.88 metres tall, the models are 114 units high. */
const PERSON = 1.88 * METER / 114;
/** Dogs are a little larger than in life, or nobody would see them. */
const ANIMALS: Record<string, number> = {
    DOG: 0.72, ADOG: 0.72, ZDOG: 0.8, COW: 0.76, CAML: 0.84, ALL: 0.88, POLARB: 0.8, JOSH: 0.62, DLPH: 0.8, SQD: 1,
};
/**
 * How much larger than its model a vehicle is drawn, so that it has the size of its example in life.
 * Those that stand cell by cell stop where they would run into each other: a cell is shorter than a tank.
 */
const VEHICLES: Record<string, number> = {
    GTNK: 1.17, SREF: 1.22, RTNK: 1.22, TNKD: 1.1, HWTZ: 1.12, ROBO: 1, BFRT: 1.12, FV: 1.24, CMIN: 1.14, CMON: 1.1, MCV: 1.24, LCRF: 1.25,
    HTNK: 1.02, MTNK: 1.1, LTNK: 1.12, YTNK: 1.1, TTNK: 1.14, TELE: 1.12, MIND: 1.08, CAOS: 0.8, HTK: 1.1, V3: 1.2, V3WO: 1.2, DTRUCK: 1.24,
    HARV: 1.08, HORV: 1.08, SMCV: 1.16, PCV: 1.14, SMIN: 1.08, DRON: 0.86,
    CAR: 1.2, TAXI: 1.2, YCAB: 1.2, BCAB: 1.2, COP: 1.2, EUROC: 1.3, LIMO: 1.25, STANG: 1.2, SUVB: 1.22, SUVW: 1.22, PICK: 1.22, PTRUCK: 1.22, JEEP: 1.15,
    BUS: 1.45, DDBX: 1.5, WINI: 1.4, TRUCKA: 1.35, TRUCKB: 1.35, PROPA: 1.25, AMBU: 1.32, FTRK: 1.35, TRACTOR: 1.05, CONA: 1.3,
    DEST: 1.2, CDEST: 1.2, AEGIS: 1.2, CARRIER: 1.25, DRED: 1.22, VLAD: 1.2, SUB: 1.18, BSUB: 1.18, HYD: 1.2, TRS: 1.2, YHVR: 1.2, CRUISE: 1.4, TUG: 1.35,
};
/** On the ground they have to fit on their pads. In the air they are closer to the eye and as large as they should be. */
const AIRCRAFT: Record<string, readonly [grounded: number, flying: number]> = {
    FALC: [1.05, 1.5], BEAG: [1.05, 1.5], HORNET: [1, 1.5], ASW: [1, 1.5], ZEP: [1.35, 1.5], SHAD: [1.1, 1.4], HIND: [1.1, 1.4],
    SCHP: [1.05, 1.4], SCHD: [1.05, 1.4], PDPLANE: [1.7, 1.7], V3ROCKET: [1.2, 1.4], DMISL: [1.22, 1.4], CARGOPLANE: [1.7, 1.7], SPYP: [1.7, 1.7], BPLN: [1, 1.5], DISK: [1.2, 1.4],
};
/** Height in world units at which an aircraft has its full size. */
const CRUISE = 700;
export function findPersonScale({ name, def }: Sized): number {
    return def.real ? 1 : ANIMALS[name] ?? PERSON;
}
export function findVehicleScale({ name, def }: Sized): number {
    return def.real ? 1 : VEHICLES[name] ?? 1.1;
}
/** @param height Above the ground in world units */
export function findAircraftScale({ name, def }: Sized, height: number): number {
    const [grounded, flying] = AIRCRAFT[name] ?? [1.05, 1.4], share = Math.min(1, Math.max(0, height / CRUISE));
    return (grounded + (flying - grounded) * share * share * (3 - 2 * share)) / (def.real ? flying : 1);
}
/** Trees are as tall as real ones of middle age. */
export const TREE_SCALE = 1.12;
export function findTreeScale({ def }: Pick<Sized, 'def'>): number {
    return def.real ? 1 : TREE_SCALE;
}
