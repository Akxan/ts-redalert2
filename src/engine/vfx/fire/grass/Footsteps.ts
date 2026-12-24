import type { VfxWorld } from "../../core/VfxContext";
import type { GrassField } from "./GrassField";
/** Seconds between two looks at the units on the screen. */
const SECONDS = 0.25;
/** Cells around a unit where no grass burns. */
const REACH = { soldier: 1, vehicle: 2 };
interface Unit {
    isSpawned: boolean;
    position: { worldPosition: { x: number; z: number } };
}
/** Ground with somebody on it. Soldiers and vehicles stamp the flames out, so that nobody stands in a fire that does not hurt. */
export class Footsteps {
    /** The turn in which somebody was last seen on a cell. */
    private seen: Uint16Array;
    private turn = 1;
    private clock = 0;
    constructor(private field: GrassField, private scan: VfxWorld["scan"]) {
        this.seen = new Uint16Array(field.width * field.height);
    }
    /** @returns True when it has looked again */
    update(dt: number): boolean {
        this.clock += dt;
        if (this.clock < SECONDS) {
            return false;
        }
        this.clock = 0;
        this.turn = (this.turn % 0xffff) + 1;
        this.mark(this.scan.infantry, REACH.soldier);
        this.mark(this.scan.vehicles, REACH.vehicle);
        return true;
    }
    has(cell: number): boolean {
        return this.seen[cell] === this.turn;
    }
    private mark(units: readonly Unit[], reach: number): void {
        const { field: { cellSize, width, height }, seen, turn } = this;
        for (const { isSpawned, position: { worldPosition: { x, z } } } of units) {
            const column = Math.floor(x / cellSize);
            const row = Math.floor(z / cellSize);
            if (!isSpawned || column < reach || row < reach || column >= width - reach || row >= height - reach) {
                continue;
            }
            for (let dy = -reach; dy <= reach; dy++) {
                seen.fill(turn, column - reach + (row + dy) * width, column + reach + 1 + (row + dy) * width);
            }
        }
    }
}
