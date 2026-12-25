import type { Figure } from "@/engine/view3d/model/Figure";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import type { ModelPlaces } from "../../core/ModelPlaces";
import { isLoose, type HitMark } from "../HitState";
import type { ModelMarks } from "./ModelMarks";
/** World units between a mark and the box around a piece that still carries it: the burnt hull of a tank has other walls. */
const NEAR = 12;
/** Traces on one piece, the worst ones, and pieces that get theirs in one frame. */
const MOST = 14;
const PIECES_PER_FRAME = 1;
/** The hits that destroyed something stay on what is left of it: holes, scratches and soot are where they were on the vehicle that still drove. */
export class WreckScars {
    /** The marks of each piece. Every piece has its own copies: a mark on the edge lies on two of them. */
    private readonly own = new WeakMap<Figure, readonly HitMark[]>();
    constructor(private readonly models: ModelPlaces, private readonly coats: ModelMarks) { }
    /** Call it once per frame. */
    update(now: number): void {
        const { models: { scarred }, own, coats } = this;
        let left = PIECES_PER_FRAME;
        for (const [figure, all] of scarred) {
            let marks = own.get(figure);
            if (!marks && left-- > 0) {
                own.set(figure, (marks = pickMarks(figure, all)));
            }
            if (marks?.length) {
                coats.paint(figure, figure, marks, "hull", now);
            }
        }
    }
}
function pickMarks({ model: { source: { attributes: { position: { array } }, index }, range }, state }: Figure, all: readonly HitMark[]): HitMark[] {
    const [first, count] = range(state, "detail"), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = first; i < first + count; i++) {
        const at = index.array[i] * 4;
        for (let axis = 0; axis < 3; axis++) {
            const value = array[at + axis] * POSITION_STEP;
            min[axis] = Math.min(min[axis], value);
            max[axis] = Math.max(max[axis], value);
        }
    }
    const isNear = ({ x, y, z }: HitMark) => [x, y, z].every((value, axis) => value > min[axis] - NEAR && value < max[axis] + NEAR);
    // Its heat went with the fire. What hung on it was torn off.
    return all.filter((mark) => mark.piece !== undefined && !isLoose(mark) && isNear(mark)).sort((a, b) => b.kind - a.kind).slice(0, MOST).sort((a, b) => a.born - b.born).map((mark) => ({ ...mark, piece: 0, heat: 0 }));
}
