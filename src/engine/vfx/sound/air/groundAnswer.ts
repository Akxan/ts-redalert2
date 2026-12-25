import { Coords } from "@/game/Coords";
import { Surface } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import type { LoopName } from "../levels";
import { isTree } from "../Surroundings";
const TILE = Coords.LEPTONS_PER_TILE;
/** Depth of a puddle that is blown away in spray, and snow that is thick enough to swallow the rest. */
const PUDDLE = 2;
const DEEP_SNOW = 0.3;
/** What the ground answers when air rushes over it. */
export type Rush = Extract<LoopName, "rushGrass" | "rushWater" | "rushSnow" | "rushGrit" | "rushSand" | "rushRoof" | "rushTrees">;
export const RUSHES: readonly Rush[] = ["rushGrass", "rushWater", "rushSnow", "rushGrit", "rushSand", "rushRoof", "rushTrees"];
/** World units per place that is remembered, how many of them, and for how many seconds. */
const CELL = 128;
const CELLS = 1024;
const MEMORY = 6;
/** Knows what lies at a place. It asks the map once and remembers, a rotor that hovers stays above the same places. */
export class GroundAnswers {
    private readonly keys = new Int32Array(CELLS).fill(-1);
    private readonly until = new Float32Array(CELLS);
    /** Number in `RUSHES`, -1 outside of the map. */
    private readonly answers = new Int8Array(CELLS);
    private clock = 0;
    constructor(private ctx: VfxContext) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        this.clock += seconds;
    }
    /** Number in `RUSHES`, -1 outside of the map. */
    at(x: number, z: number): number {
        const column = Math.floor(x / CELL), row = Math.floor(z / CELL);
        const key = (row & 0x7fff) * 0x8000 + (column & 0x7fff), slot = ((row * 37) ^ column) & (CELLS - 1);
        if (this.keys[slot] !== key || this.until[slot] < this.clock) {
            this.keys[slot] = key;
            this.until[slot] = this.clock + MEMORY;
            this.answers[slot] = RUSHES.indexOf(this.look(x, z)!);
        }
        return this.answers[slot];
    }
    private look(x: number, z: number): Rush | undefined {
        const { ground, terrain, source: { map } } = this.ctx;
        const tile = map.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
        if (!tile) {
            return undefined;
        }
        if (ground.hasRoof(x, z)) {
            return "rushRoof";
        }
        const isSnowy = terrain.snowAt(x, z) > DEEP_SNOW;
        if (map.tileOccupation.getObjectsOnTile(tile).some(isTree)) {
            return isSnowy ? "rushSnow" : "rushTrees";
        }
        if (ground.isWater(x, z) || (terrain.waterAt(x, z) > PUDDLE && terrain.iceAt(x, z) < 0.5)) {
            return "rushWater";
        }
        switch (ground.surfaceAt(x, z)) {
            case Surface.Hard:
            case Surface.Rock:
                return isSnowy ? "rushSnow" : "rushGrit";
            case Surface.Snow:
                return "rushSnow";
            case Surface.Sand:
            case Surface.Soil:
                return isSnowy ? "rushSnow" : "rushSand";
            default:
                return isSnowy ? "rushSnow" : "rushGrass";
        }
    }
}
