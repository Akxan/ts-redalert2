import * as THREE from "three";
import { Coords } from "@/game/Coords";
import type { GroundModel } from "../core/GroundModel";
import type { Uniforms } from "./layers/WeatherLayer";
/** Edges next to each other in the texture. */
export const RIM_COLUMNS = 256;
/** A tile behind that is this much lower lets the edge of the front one be seen against it. */
const STEP = Coords.tileHeightToWorld(1) / 2;
/**
 * Edges of tiles that stand out against lower ground behind them. The pictures of the tiles reach over
 * them by a row of pixels, which is ground too and gets wet or white like the rest.
 * `uRims`: x and y of the tile without and then with their high bits, and the edge, 0 towards smaller x, 1 towards smaller y.
 * `uRimRange`: the first one in the view and how many follow.
 */
export class HillRims {
    readonly uniforms: Uniforms;
    /** Ground has broken since they were looked for. They are looked for again when it lies still and somebody wants to see them. */
    isOld = false;
    private texture!: THREE.DataTexture;
    private range = new THREE.Vector2();
    /** How many edges there are above each row of tiles. */
    private rows: Uint32Array;
    constructor(ground: GroundModel) {
        this.rows = new Uint32Array(ground.width + ground.height + 1);
        this.uniforms = { uRims: { value: null }, uRimRange: { value: this.range } };
        this.build(ground);
    }
    /** Shows those of the tiles between two rows. */
    update(ground: GroundModel, top: number, bottom: number): void {
        const { rows, range } = this;
        if (this.isOld && bottom > top && !ground.motion.isMoving) {
            this.texture.dispose();
            this.build(ground);
        }
        const last = rows.length - 1;
        const first = rows[Math.max(0, Math.min(last, top))];
        range.set(first, rows[Math.max(0, Math.min(last, bottom))] - first);
    }
    dispose(): void {
        this.texture.dispose();
    }
    private build(ground: GroundModel): void {
        const rims = this.find(ground);
        const height = Math.max(1, Math.ceil(rims.length / 4 / RIM_COLUMNS));
        const data = new Uint8Array(RIM_COLUMNS * height * 4);
        data.set(rims);
        this.texture = this.uniforms.uRims.value = new THREE.DataTexture(data, RIM_COLUMNS, height, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.needsUpdate = true;
        this.isOld = false;
    }
    /** Goes from the back of the map to the front, so that those in the view lie next to each other. */
    private find(ground: GroundModel): number[] {
        const { width, height } = ground;
        const rims: number[] = [];
        const own = [0, 0, 0, 0];
        const other = [0, 0, 0, 0];
        for (let row = 0; row < width + height; row++) {
            this.rows[row] = rims.length / 4;
            for (let x = Math.max(0, row - height + 1); x <= Math.min(row, width - 1); x++) {
                const y = row - x;
                const index = x + y * width;
                if (!ground.contains(index)) {
                    continue;
                }
                ground.corners(index, own);
                const highBits = (x >> 8) | ((y >> 8) << 2);
                if (x > 0 && ground.contains(index - 1)) {
                    ground.corners(index - 1, other);
                    if (Math.max(own[1] - other[2], own[0] - other[3]) > STEP) {
                        rims.push(x, y, highBits, 0);
                    }
                }
                if (y > 0 && ground.contains(index - width)) {
                    ground.corners(index - width, other);
                    if (Math.max(own[1] - other[0], own[2] - other[3]) > STEP) {
                        rims.push(x, y, highBits, 1);
                    }
                }
            }
        }
        this.rows[width + height] = rims.length / 4;
        return rims;
    }
}
