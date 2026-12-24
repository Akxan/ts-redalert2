import { Bank } from "./Palette";
/** A strip of ground at one distance: how fast it slides past the camera, where feet stand, what may cover it. */
export interface Lane {
    readonly factor: number;
    readonly ground: number;
    readonly bank: Bank;
}
export enum LaneId {
    City = 0,
    Ruins = 1,
    Back = 2,
    Front = 3,
    /** Right in front of the viewer. */
    Close = 4
}
/** How far away a lane is, by LaneId: 0 right in front of the viewer .. 1 horizon. */
export const DISTANCES: readonly number[] = [1, 0.65, 0.45, 0.2, 0];
/** Where things are. Rows are screen rows, columns are world columns that match the screen while the camera is centred. */
export class Stage {
    /** How far the camera slides to either side, in pixels of the front lane. */
    readonly cameraRange = 24;
    readonly horizon: number;
    /** Tiny figures between the ruins and the front. */
    readonly back: Lane;
    /** The main fight. */
    readonly front: Lane;
    /** Row where the ruins stand. */
    readonly ruins: Lane;
    readonly city: Lane;
    readonly close: Lane;
    /** All lanes, indexed by LaneId. */
    readonly lanes: readonly Lane[];
    /** Edge of the water or of the trench at the bottom of the picture. */
    readonly shore: number;
    constructor(readonly width: number, readonly height: number) {
        this.horizon = Math.round(height * 0.6);
        const unit = height / 285;
        const lane = (row: number, bank: Bank): Lane => ({ factor: this.factorAt(row), ground: row, bank });
        this.city = { factor: 0.2, ground: this.horizon + 4, bank: Bank.Far };
        this.ruins = lane(this.horizon + Math.round(15 * unit), Bank.Mid);
        this.back = lane(this.horizon + Math.round(27 * unit), Bank.Mid);
        this.front = lane(this.horizon + Math.round(55 * unit), Bank.Near);
        this.close = { factor: 1.62, ground: height, bank: Bank.Near };
        this.lanes = [this.city, this.ruins, this.back, this.front, this.close];
        this.shore = this.horizon + Math.round(74 * unit);
    }
    /** The ground is a plane: rows nearer to the viewer slide faster. */
    factorAt(row: number): number {
        return 0.42 + ((row - this.height * 0.6) / this.height) * 3;
    }
    /** Extra columns a layer needs on each side. */
    margin(factor: number): number {
        return Math.ceil(this.cameraRange * factor) + 2;
    }
}
