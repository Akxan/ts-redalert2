/** Where somebody looks out of a vehicle. */
export interface HatchPlace {
    /** Number of the point `hatch` of the model. */
    readonly number: number;
    /** Radians from the front to the left: the side to which the lid falls back. Straight to the rear if left out. */
    readonly hinge?: number;
    /** Two wings that open to the left and to the right. */
    readonly isSplit?: boolean;
    /** Glass blocks around the ring. */
    readonly blocks?: number;
    /** World units that its ring is higher than what it hides, or lower. */
    readonly rise?: number;
    /** World units inside the ring. */
    readonly width?: number;
}
const REAR = Math.PI;
const LEFT = Math.PI / 2;
/** Hatches by image of the vehicle. Whatever is not in it has nobody who looks out. */
export const HATCHES: Readonly<Record<string, HatchPlace>> = {
    GTNK: { number: 0, blocks: 6 }, SREF: { number: 0, blocks: 5 }, RTNK: { number: 0, blocks: 5 }, TNKD: { number: 0, blocks: 6 }, HWTZ: { number: 0, blocks: 5 },
    BFRT: { number: 0, blocks: 8 }, FV: { number: 0 }, CMIN: { number: 0 }, CMON: { number: 0 }, MCV: { number: 0 },
    MTNK: { number: 0, hinge: 0, blocks: 5 }, LTNK: { number: 0, hinge: LEFT, blocks: 4 }, YTNK: { number: 0, isSplit: true }, TTNK: { number: 0, hinge: 0, blocks: 4 },
    TELE: { number: 0, isSplit: true }, V3: { number: 0 }, V3WO: { number: 0 }, DTRUCK: { number: 0 }, HARV: { number: 0, isSplit: true }, HORV: { number: 0, isSplit: true },
    SMCV: { number: 0 }, PCV: { number: 0, isSplit: true }, SMIN: { number: 0 }, HTK: { number: 0 },
};
export { REAR };
