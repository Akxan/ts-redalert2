import * as THREE from "three";
import { PACE } from "@/engine/view3d/things/proportions";
import { LoosePiece } from "../../core/pieces/LoosePiece";
import type { ObjectLook } from "../art/ArtSource";
import { takeApart } from "../skin/takeApart";
import type { WreckTools } from "../WreckTools";
/** Something that has fewer parts is one thing and breaks like one. */
const LEAST_PARTS = 5;
/** Radians per second for each world unit per second that the end of a board has more than its middle. */
const SPIN = 0.7;
const middle = new THREE.Vector3();
/**
 * What was nailed together flies apart into its own boards, from where each of them was: fences, pallets, stacks of boxes.
 * @param speed World units per second of what was hit hardest, before `PACE`
 * @returns False in the classic view and for things that are of one piece
 */
export function throwBoards({ ctx: { bodies, models, random }, debris }: WreckTools, look: ObjectLook | undefined, dirX: number, dirZ: number, speed: number, up: number): boolean {
    const figure = look?.figure, parted = figure && models.isShown ? takeApart(figure.model) : undefined;
    if (!figure || !parted || parted.parts.length < LEAST_PARTS) {
        return false;
    }
    const { place, turn, scale, soot } = figure, height = Math.max(1, figure.model.def.bounds[4]);
    for (const { state, x, y, z, reach } of parted.parts) {
        const piece = LoosePiece.create(models, { model: parted.model, state, size: scale, rust: 0, soot, isExact: true, cover: figure }, random);
        if (!piece) {
            return false;
        }
        middle.set(x, y, z).multiplyScalar(scale).applyQuaternion(turn);
        // The middle gets most of the blow, and what is nailed on higher up has less hold.
        const share = PACE * random.range(0.35, 1.15) * (0.35 + 0.65 * Math.min(1, y / height)) / (1 + Math.hypot(middle.x, middle.z) / 110);
        const vx = (dirX * speed + random.spread(speed * 0.45)) * share, vy = up * share * random.range(0.5, 1.2), vz = (dirZ * speed + random.spread(speed * 0.45)) * share;
        const spin = SPIN * Math.hypot(vx, vy, vz) / Math.max(14, reach * scale);
        piece.tumbler.turn.copy(turn);
        piece.tumbler.spin.set(dirZ * spin + random.spread(spin), random.spread(spin), -dirX * spin + random.spread(spin));
        bodies.spawn(debris.plank, place.x + middle.x, place.y + middle.y, place.z + middle.z, vx, vy, vz, -1, -1, piece);
    }
    return true;
}
