import { encodeDirection } from "../solid/directions";
/** The sides of something that show in a picture of the game, and the ones behind them. */
export const LEFT_WALL = encodeDirection(-1, 0, 0);
export const RIGHT_WALL = encodeDirection(0, -1, 0);
export const ROOF = encodeDirection(0, 0, 1);
export const BACK_OF_LEFT = encodeDirection(1, 0, 0);
export const BACK_OF_RIGHT = encodeDirection(0, 1, 0);
export const BOTTOM = encodeDirection(0, 0, -1);
/** Voxels that are taken from the pixels of a picture one after the other. */
export class VoxelList {
    count = 0;
    /** Of the highest voxel. */
    height = 0;
    readonly places: Float32Array;
    readonly facings: Uint8Array;
    /** In the palette of the picture. */
    readonly colors: Uint8Array;
    readonly glow: Uint8Array;
    constructor(capacity: number) {
        this.places = new Float32Array(capacity * 3);
        this.facings = new Uint8Array(capacity);
        this.colors = new Uint8Array(capacity);
        this.glow = new Uint8Array(capacity);
    }
    add(front: number, left: number, up: number, facing: number, color: number, glow = 0): void {
        const { count, places } = this;
        places[count * 3] = front;
        places[count * 3 + 1] = left;
        places[count * 3 + 2] = up;
        this.facings[count] = facing;
        this.colors[count] = color;
        this.glow[count] = glow;
        this.height = Math.max(this.height, up);
        this.count++;
    }
}
