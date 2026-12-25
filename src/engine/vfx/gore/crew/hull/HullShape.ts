import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
/** World units of the model between two places that are measured. */
const STEP = 7;
/** What sticks out of a vehicle and carries nobody. */
const THIN = /barrel|gun|antenna|aerial|rotor|blade|propeller|mast|flag|whip|shield/i;
const TURRET = /^turret/;
const NOTHING = -1e6;
const shapes = new WeakMap<object, HullShape>();
/** How high a vehicle is at every place as seen from above, everything at rest. Measured once for each model. */
export class HullShape {
    private readonly minX: number;
    private readonly minZ: number;
    private readonly width: number;
    private readonly depth: number;
    /** With its turret, and without. */
    private readonly tops: Float32Array;
    private readonly bare: Float32Array;
    static of(model: LoadedModel): HullShape {
        let shape = shapes.get(model.def);
        if (!shape) {
            shapes.set(model.def, shape = new HullShape(model));
        }
        return shape;
    }
    private constructor(model: LoadedModel) {
        const { def: { bounds, parts }, source: { attributes: { position: { array: place }, aPart: { array: part } }, index: { array: index } } } = model;
        this.minX = bounds[0];
        this.minZ = bounds[2];
        this.width = Math.ceil((bounds[3] - bounds[0]) / STEP) + 1;
        this.depth = Math.ceil((bounds[5] - bounds[2]) / STEP) + 1;
        this.tops = new Float32Array(this.width * this.depth).fill(NOTHING);
        this.bare = this.tops.slice();
        const pivots = parts.map(({ pivot }) => [...pivot]), isOnTurret: boolean[] = [], isThin: boolean[] = [];
        parts.forEach(({ name, parent }, i) => {
            for (let axis = 0; axis < 3 && parent >= 0; axis++) {
                pivots[i][axis] += pivots[parent][axis];
            }
            isOnTurret.push(TURRET.test(name) || !!isOnTurret[parent]);
            isThin.push(THIN.test(name) || !!isThin[parent]);
        });
        const [first, count] = model.range("", "core"), x = [0, 0, 0], y = [0, 0, 0], z = [0, 0, 0];
        for (let i = first; i < first + count; i += 3) {
            const own = part[index[i] * 4];
            if (isThin[own]) {
                continue;
            }
            for (let k = 0; k < 3; k++) {
                const at = index[i + k] * 4;
                x[k] = (place[at] * POSITION_STEP + pivots[own][0] - this.minX) / STEP;
                y[k] = place[at + 1] * POSITION_STEP + pivots[own][1];
                z[k] = (place[at + 2] * POSITION_STEP + pivots[own][2] - this.minZ) / STEP;
            }
            this.cover(this.tops, x, y, z);
            if (!isOnTurret[own]) {
                this.cover(this.bare, x, y, z);
            }
        }
    }
    /**
     * @param ahead, right In units of the model from its origin
     * @param isBare Its turret is gone
     * @returns Height above its origin, far below everything where there is nothing of it
     */
    topAt(ahead: number, right: number, isBare = false): number {
        const x = Math.round((ahead - this.minX) / STEP), z = Math.round((right - this.minZ) / STEP);
        return x < 0 || z < 0 || x >= this.width || z >= this.depth ? NOTHING : (isBare ? this.bare : this.tops)[x + z * this.width];
    }
    /** Lifts all places below a triangle up to it. */
    private cover(tops: Float32Array, [ax, bx, cx]: number[], [ay, by, cy]: number[], [az, bz, cz]: number[]): void {
        const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        if (Math.abs(area) < 1e-4) {
            return;
        }
        for (let z = Math.max(0, Math.ceil(Math.min(az, bz, cz))); z <= Math.min(this.depth - 1, Math.max(az, bz, cz)); z++) {
            for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(this.width - 1, Math.max(ax, bx, cx)); x++) {
                const b = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / area, c = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / area, a = 1 - b - c;
                if (a >= 0 && b >= 0 && c >= 0) {
                    tops[x + z * this.width] = Math.max(tops[x + z * this.width], a * ay + b * by + c * cy);
                }
            }
        }
    }
}
