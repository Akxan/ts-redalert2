import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three";
import { TextureParts } from "@/engine/gfx/TextureParts";
import type { BreachCause } from "@/game/breach/groundTypes";
import { getBreachSeconds, getMovedShare, LOOSENING_SECONDS } from "../breach/breachTiming";
const TILE = 256;
/** Corners in the order of `GroundModel.corners`: near (x, z+1), back (x, z), right (x+1, z), front (x+1, z+1). */
const CORNERS = 4;
/** Share of the seconds in which it moves after which ground has made half of its way. */
const HALFWAY = 0.57;
interface MovingCell {
    readonly cause: BreachCause;
    /** World units from the new place of its corners to where they were shown when this began. */
    readonly way: readonly number[];
    /** World units by which its corners have risen in the last step. */
    readonly step: number[];
    /** Seconds of the match since then. */
    age: number;
    /** Seconds until it is halfway, Infinity if it has been there. */
    turnsIn: number;
}
/** Seconds from an event until the old surface of the ground is gone. */
function getTurnSeconds(cause: BreachCause): number {
    return LOOSENING_SECONDS + HALFWAY * (getBreachSeconds(cause) - LOOSENING_SECONDS);
}
/** Height at a place within a cell. The cell is folded from its back corner to its front one. */
export function findRise(near: number, back: number, right: number, front: number, fx: number, fz: number): number {
    return fz >= fx ? back + fz * (near - back) + fx * (front - near) : back + fx * (right - back) + fz * (front - right);
}
/**
 * For vertex shaders of things that go down with the ground. `lagAt` gives the world units by which a place is still higher than the
 * match has it. The cell is that on which the thing stands: both sides of a wall go their own ways.
 */
export const LAG_SHADER = `
/** Near, back, right and front corner of every cell. */
uniform highp sampler2D uLag;
/** Whether any ground moves at all. */
uniform float uLagging;
float lagAt(vec2 cell, vec2 place) {
    if (uLagging < 0.5 || min(cell.x, cell.y) < 0.0) {
        return 0.0;
    }
    ivec2 at = ivec2(cell + 0.5);
    if (any(greaterThanEqual(at, textureSize(uLag, 0)))) {
        return 0.0;
    }
    vec4 lag = texelFetch(uLag, at, 0);
    vec2 inside = clamp(place / ${TILE}.0 - cell, 0.0, 1.0);
    return inside.y >= inside.x ? lag.y + inside.y * (lag.x - lag.y) + inside.x * (lag.w - lag.x)
        : lag.y + inside.x * (lag.z - lag.y) + inside.y * (lag.w - lag.z);
}
`;
/**
 * The match moves its ground within one tick, the eye has to see it go down. This knows how far each corner of a cell still is from
 * where the match has it. Everything on the screen that belongs to the ground adds that, and most of the time it is nothing.
 */
export class GroundMotion {
    /** For `LAG_SHADER`. */
    readonly uniforms = { uLag: { value: null as DataTexture | null }, uLagging: { value: 0 } };
    /** Cells that the last step has moved, together with those that have come to rest in it. */
    readonly touched: number[] = [];
    /**
     * Cells that have come halfway in the last step. Until then one sees the old ground there, from now on what the match has.
     * Whoever paints the ground or has something flat lying on it changes that now, while it falls and the dust is thickest.
     */
    readonly turned: number[] = [];
    /** Goes up when cells begin to move or come to rest. */
    version = 0;
    private readonly cells = new Map<number, MovingCell>();
    /** Those that have come to rest in the last step. */
    private readonly arrived = new Map<number, MovingCell>();
    /** Cells that have changed without any motion. */
    private readonly jumped: number[] = [];
    /** Four numbers per cell. Made when the first ground moves: most matches on flat maps never need them. */
    private lags = new Float32Array(0);
    private parts?: TextureParts;
    /** First and last cell of every row that has changed. */
    private readonly from: Int16Array;
    private readonly to: Int16Array;
    /** @param width Of the map in cells */
    constructor(private readonly width: number, private readonly height: number) {
        this.from = new Int16Array(height).fill(width);
        this.to = new Int16Array(height).fill(-1);
    }
    get isMoving(): boolean {
        return this.cells.size > 0;
    }
    /** The cells that move right now. */
    get moving(): IterableIterator<number> {
        return this.cells.keys();
    }
    isMovingAt(index: number): boolean {
        return this.cells.has(index);
    }
    /**
     * The match has given a cell a new height. It starts from where it is shown, also if it was still on its way.
     * @param before Heights of the corners until now, `after` those it has from now on, both in world units and without what was left to go
     */
    start(index: number, cause: BreachCause, before: readonly number[], after: readonly number[]): void {
        this.open();
        const { lags, cells } = this, at = index * CORNERS, present = cells.get(index);
        // Blow after blow must not put the new surface off for ever.
        const turnsIn = Math.min(present?.turnsIn ?? Infinity, getTurnSeconds(cause));
        if (present && after.every((height, corner) => height === before[corner])) {
            present.turnsIn = turnsIn;
            return;
        }
        const way = before.slice(0, CORNERS).map((height, corner) => height - after[corner] + lags[at + corner]);
        way.forEach((units, corner) => (lags[at + corner] = units));
        cells.set(index, { cause, way, step: [0, 0, 0, 0], age: 0, turnsIn });
        this.version++;
        this.uniforms.uLagging.value = 1;
        this.mark(index);
        this.send();
    }
    /** The match has given a cell another shape or surface that shows at once. */
    jump(index: number): void {
        this.jumped.push(index);
    }
    /** @param dt Seconds of the match since the last frame */
    advance(dt: number): void {
        const { touched, turned, arrived, jumped, cells, lags } = this;
        touched.length = turned.length = 0;
        arrived.clear();
        while (jumped.length) {
            turned.push(jumped.pop()!);
        }
        if (!cells.size || !dt) {
            return;
        }
        for (const [index, cell] of cells) {
            const { cause, way, step } = cell, at = index * CORNERS;
            cell.age += dt;
            const isOver = cell.age >= getBreachSeconds(cause), left = isOver ? 0 : 1 - getMovedShare(cause, cell.age);
            for (let corner = 0; corner < CORNERS; corner++) {
                const lag = way[corner] * left;
                step[corner] = lag - lags[at + corner];
                lags[at + corner] = lag;
            }
            touched.push(index);
            this.mark(index);
            cell.turnsIn = isOver && cell.turnsIn < Infinity ? 0 : cell.turnsIn - dt;
            if (cell.turnsIn <= 0) {
                turned.push(index);
                cell.turnsIn = Infinity;
            }
            if (isOver) {
                cells.delete(index);
                arrived.set(index, cell);
                this.version++;
            }
        }
        this.uniforms.uLagging.value = cells.size ? 1 : 0;
        this.send();
    }
    /** World units by which a place is still higher than the match has it, less than 0 where the ground rises. */
    lagAt(x: number, z: number): number {
        if (!this.cells.size) {
            return 0;
        }
        const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE);
        return rx < 0 || ry < 0 || rx >= this.width || ry >= this.height ? 0 : this.lagOf(rx + ry * this.width, x / TILE - rx, z / TILE - ry);
    }
    /**
     * World units by which the last step has raised the shown ground at a place, less than 0 where it went down. For what lies there and
     * keeps its own height. It moves as long as `touched` has cells.
     */
    stepAt(x: number, z: number): number {
        if (!this.touched.length) {
            return 0;
        }
        const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE), index = rx + ry * this.width;
        const cell = rx < 0 || rx >= this.width ? undefined : this.cells.get(index) ?? this.arrived.get(index);
        return cell ? findRise(cell.step[0], cell.step[1], cell.step[2], cell.step[3], x / TILE - rx, z / TILE - ry) : 0;
    }
    /** The same for a place within a cell, 0..1 along both axes. */
    lagOf(index: number, fx: number, fz: number): number {
        const { lags } = this, at = index * CORNERS;
        return this.cells.size ? findRise(lags[at], lags[at + 1], lags[at + 2], lags[at + 3], fx, fz) : 0;
    }
    /** Adds the rise per world unit along x and z that this makes at a place within a cell. */
    lean(index: number, fx: number, fz: number, target: { x: number; y: number }): void {
        const { lags } = this, near = index * CORNERS, back = near + 1, right = near + 2, front = near + 3, isUpper = fz >= fx;
        target.x += (isUpper ? lags[front] - lags[near] : lags[right] - lags[back]) / TILE;
        target.y += (isUpper ? lags[near] - lags[back] : lags[front] - lags[right]) / TILE;
    }
    /** The same for a corner of a cell. */
    lagOfCorner(index: number, corner: number): number {
        return this.cells.size ? this.lags[index * CORNERS + corner] : 0;
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.parts?.sendAll();
    }
    dispose(): void {
        this.cells.clear();
        this.uniforms.uLagging.value = 0;
        this.uniforms.uLag.value?.dispose();
        this.uniforms.uLag.value = null;
    }
    private open(): void {
        if (this.lags.length) {
            return;
        }
        this.lags = new Float32Array(this.width * this.height * CORNERS);
        const texture = new DataTexture(this.lags, this.width, this.height, RGBAFormat, FloatType);
        texture.magFilter = texture.minFilter = NearestFilter;
        this.parts = new TextureParts(texture);
        this.uniforms.uLag.value = texture;
    }
    private mark(index: number): void {
        const { from, to } = this, row = Math.floor(index / this.width), column = index - row * this.width;
        from[row] = Math.min(from[row], column);
        to[row] = Math.max(to[row], column);
    }
    /** Hands the changed rows to the graphics card. */
    private send(): void {
        const { from, to, width } = this;
        for (let row = 0; row < from.length; row++) {
            if (to[row] >= 0) {
                this.parts!.add((row * width + from[row]) * CORNERS, (to[row] - from[row] + 1) * CORNERS);
                from[row] = width;
                to[row] = -1;
            }
        }
    }
}
