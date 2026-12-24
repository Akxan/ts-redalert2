import { VOXEL } from "../units";
import { clearPicture, drawSolid, finishPicture, isUpright } from "./drawSolid";
import type { Piece } from "./Piece";
import { DOWN, NEAR, project, readAxes, RIGHT, UP } from "./view";
const axes = new Float32Array(12);
/**
 * Draws a piece as it is now.
 * @param target Picture that gets it, with `stride` pixels in a row and the first pixel at `start`
 */
export function drawPiece(piece: Piece, width: number, height: number, target: Uint8Array, start: number, stride: number): void {
    const { members, wear, height: melted, floor, sunk, body: { rotation, y: middle } } = piece;
    let isLined = false;
    clearPicture(width, height);
    for (const { solid, turn, x: front, y: left, z } of members) {
        // Whatever melts keeps standing on its lowest voxels.
        const up = z * melted - solid.half[2] * (1 - melted) * 0.9;
        const placement = {
            width, height, right: width / 2 + project(rotation, RIGHT, front, left, up), down: height / 2 + project(rotation, DOWN, front, left, up),
            depth: project(rotation, NEAR, front, left, up),
            floor: floor === undefined ? -Infinity : (floor - middle + sunk) / VOXEL - project(rotation, UP, front, left, up),
        };
        readAxes(rotation, turn, axes);
        for (let axis = 2; melted < 1 && axis < 9; axis += 3) {
            axes[axis] *= melted;
        }
        isLined ||= piece.isLined ?? !isUpright(axes);
        drawSolid(solid, axes, placement, wear);
    }
    piece.lowest = finishPicture(width, height, target, start, stride, isLined);
}
