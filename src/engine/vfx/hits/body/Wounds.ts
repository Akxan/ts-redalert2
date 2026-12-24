import * as THREE from "three";
import { PIXEL_IN_WORLD, PIXEL_RISE } from "../../core/SpriteBatch";
import { RAMPS } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import { MarkKind, Part, type HitMark } from "../HitState";
import { lightUp, type MarkLayer } from "../MarkLayer";
export const MOST_WOUNDS = 4;
/** World units above the ground between which somebody is hit, and from the middle of the body to its outside. */
const LOW = 62;
const HIGH = 116;
const GIRTH = 16;
/** Share of the height that is left of somebody who crouches. */
const CROUCHED = 0.72;
/** Pixels of a wet patch around its middle, the first ones belong to every wound, the last ones run down. */
const PATCH = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, 2], [-1, 1], [1, 2], [0, 3]] as const;
const PIXELS_PER_SIZE = 3.8;
/** Pixels in the middle that are brighter, and seconds until they have dried. */
const WET_PIXELS = 3;
export const DRYING_SECONDS = 9;
/** Pixels towards the viewer: the picture of a soldier stands upright. */
const NEARER = 10;
const spot = new THREE.Vector3();
/** A wound on the side that a shot came from, in the space of `SurfacePoint`. */
export function createWound(dx: number, dz: number, direction: number, force: number, random: VfxRandom): Omit<HitMark, "born"> {
    const heading = (direction * Math.PI) / 180;
    const spread = random.spread(0.7);
    const front = dx * Math.sin(heading) + dz * Math.cos(heading) + spread;
    const right = -(dx * Math.cos(heading) - dz * Math.sin(heading)) + random.spread(0.7);
    const length = Math.hypot(front, right) || 1;
    const [nx, nz] = [front / length, right / length];
    return {
        kind: force > 0.5 ? MarkKind.Pit : MarkKind.Graze, part: Part.Body, x: nx * GIRTH, y: random.range(LOW, HIGH), z: nz * GIRTH, nx, ny: 0, nz,
        size: 0.5 + force, turn: 0, heat: 0, seed: random.int(1, 1e6),
    };
}
/** The same on the model that shows somebody. @param piece Number of the arm, the leg or the head that was hit, left out for his body, @param isLow In the belly, @param isBurn His clothes are burnt there */
export function createModelWound(dx: number, dz: number, direction: number, force: number, piece: number | undefined, isLow: boolean, isBurn: boolean, random: VfxRandom): Omit<HitMark, "born"> {
    const wound = createWound(dx, dz, direction, force, random);
    return { ...wound, kind: isBurn ? MarkKind.Scorch : wound.kind, piece, y: isLow ? LOW : HIGH };
}
/**
 * Dark patches on the uniform of somebody who stands or walks.
 * @param figure From the space around his feet to where he is drawn
 * @param direction Degrees that he is shown to face
 * @param light Tint of the map at his place
 */
export function drawWounds(layer: MarkLayer, marks: readonly HitMark[], now: number, figure: THREE.Matrix4, direction: number, isCrouched: boolean,
    light: number): void {
    const heading = (direction * Math.PI) / 180;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    for (const { x: front, y, z: right, nx, nz, size, born } of marks) {
        // The viewer stands at +x, +z.
        const outX = nz * cos - nx * sin;
        const outZ = -nz * sin - nx * cos;
        if (outX + outZ < 0.1) {
            continue;
        }
        spot.set(right * cos - front * sin, y * (isCrouched ? CROUCHED : 1), -right * sin - front * cos).applyMatrix4(figure);
        const count = Math.min(PATCH.length, 1 + Math.round(size * PIXELS_PER_SIZE));
        const tone = now - born < DRYING_SECONDS ? 1 : 0;
        for (let i = 0; i < count; i++) {
            const [across, down] = PATCH[i];
            layer.addDot(spot.x + across * PIXEL_IN_WORLD * Math.SQRT1_2, spot.y - down * PIXEL_RISE, spot.z - across * PIXEL_IN_WORLD * Math.SQRT1_2,
                lightUp(RAMPS.red[i < WET_PIXELS ? tone + 1 : tone], light), NEARER);
        }
    }
}
