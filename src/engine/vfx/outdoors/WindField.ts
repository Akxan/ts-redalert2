import { calmSway, sway, SWAY_CELL, SWAY_CELLS, SWAY_RANGE } from "@/engine/gfx/sway/sway";
import type { Flow } from "../air/AirField";
import type { VfxContext } from "../core/VfxContext";
import { toPlace, type Place } from "../weather/places";
import { toGale, type LocalAir } from "./LocalAir";
/** Wind that bends a tree half as far as the strongest could, so that a gust still makes a difference in a gale. */
const BENDING = 720;
const STRONGEST = 1.3;
/** Wind that no leaf can stand still in. */
const FLUTTERING = 1500;
/** Swings per second of a tree that was bent, and how soon it comes to rest. */
const SWING = 0.62 * 2 * Math.PI;
const DAMPING = 0.24;
/** Seconds. In shorter frames the even and the odd rows of the field take turns. */
const SHORT_FRAME = 0.04;
/** Pixels around the view in which things already move. */
const MARGIN = 380;
const BYTES = 4;
/** Wind in which flags wave as fast as the game shows them, and how much slower and faster they get. */
const FRESH = 330;
const FLAGS = [0.35, 2.4] as const;
/** World units above the ground at which the wind gets hold of a tree, a sign or a flag: 5 m, half as high as they are. */
const CROWN = 256;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Lets trees, signs and fences lean, swing back and shake. One spring for every place of the map in the view, see `sway`. */
export class WindField {
    private readonly right = new Float32Array(SWAY_CELLS * SWAY_CELLS);
    private readonly down = new Float32Array(SWAY_CELLS * SWAY_CELLS);
    private readonly rightSpeed = new Float32Array(SWAY_CELLS * SWAY_CELLS);
    private readonly downSpeed = new Float32Array(SWAY_CELLS * SWAY_CELLS);
    private readonly center: Place = { x: 0, z: 0 };
    /** Seconds since the even and the odd rows had their turn */
    private readonly waited = [0, 0];
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir,
        /** Share of the motion that is left for players who want less of it. */
        private readonly motion: number) { }
    update(dt: number): void {
        const { center, waited, ctx: { view, weather } } = this;
        const { value: state } = sway.state;
        state.x += dt;
        state.y = weather.ice;
        toPlace(view.centerX, view.centerY, center);
        const wind = this.windAt(center.x, center.z);
        sway.breeze = Math.min(FLAGS[1], Math.max(FLAGS[0], Math.hypot(wind.x, wind.z) / FRESH));
        waited[0] += dt;
        waited[1] += dt;
        const half = waited[1] > waited[0] ? 1 : 0;
        this.updateRows(half);
        if (dt > SHORT_FRAME) {
            this.updateRows(1 - half);
        }
        sway.field.value.needsUpdate = true;
    }
    dispose(): void {
        calmSway();
    }
    private windAt(x: number, z: number): Readonly<Flow> {
        const { air, ground } = this.ctx;
        return air.at(x, ground.groundY(x, z) + CROWN, z, flow);
    }
    /** @param half 0 for the even rows, 1 for the odd ones */
    private updateRows(half: number): void {
        const { center, waited, ctx: { view } } = this;
        const reach = Math.min(SWAY_CELLS / 2 - 1, Math.ceil(((view.halfWidth / 2 + view.halfHeight + MARGIN) * 256) / 30 / SWAY_CELL));
        const middleX = Math.round(center.x / SWAY_CELL), middleZ = Math.round(center.z / SWAY_CELL);
        const data = sway.field.value.image.data as Uint8Array;
        const first = middleZ - reach;
        for (let cellZ = (first & 1) === half ? first : first + 1; cellZ <= middleZ + reach; cellZ += 2) {
            for (let cellX = middleX - reach; cellX <= middleX + reach; cellX++) {
                const x = (cellX + 0.5) * SWAY_CELL, z = (cellZ + 0.5) * SWAY_CELL;
                if (view.contains(x, 0, z, MARGIN)) {
                    this.swing((cellX & (SWAY_CELLS - 1)) + (cellZ & (SWAY_CELLS - 1)) * SWAY_CELLS, x, z, waited[half], data);
                }
            }
        }
        waited[half] = 0;
    }
    private swing(cell: number, x: number, z: number, dt: number, data: Uint8Array): void {
        const { right, down, rightSpeed, downSpeed, motion, ctx: { view } } = this;
        const wind = this.windAt(x, z);
        const speed = Math.hypot(wind.x, wind.z);
        // The pressure grows with the square of the speed, but the further it bends the less a tree holds against it.
        const pressure = (speed / BENDING) ** 2;
        const bend = Math.min(SWAY_RANGE, (STRONGEST * pressure) / (1 + pressure)) * Math.sqrt(motion);
        const rightWay = view.toScreenX(wind.x, wind.z), downWay = view.toScreenY(wind.x, 0, wind.z);
        const share = bend / (Math.hypot(rightWay, downWay) || 1);
        const keep = Math.exp(-2 * DAMPING * SWING * dt), pull = SWING * SWING * dt;
        rightSpeed[cell] = (rightSpeed[cell] + (rightWay * share - right[cell]) * pull) * keep;
        downSpeed[cell] = (downSpeed[cell] + (downWay * share - down[cell]) * pull) * keep;
        right[cell] += rightSpeed[cell] * dt;
        down[cell] += downSpeed[cell] * dt;
        const flutter = Math.min(1, (speed / FLUTTERING) ** 0.75);
        const at = cell * BYTES;
        data[at] = toByte(right[cell]);
        data[at + 1] = toByte(down[cell]);
        data[at + 2] = 255 * flutter * motion;
        data[at + 3] = 255 * Math.max(toGale(speed), this.air.pullAt(x, z)) * motion;
    }
}
function toByte(lean: number): number {
    return Math.min(255, Math.max(0, Math.round(128 + (lean / SWAY_RANGE) * 127.5)));
}
