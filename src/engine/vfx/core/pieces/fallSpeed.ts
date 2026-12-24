import { METER } from "@/engine/view3d/things/proportions";
import { weigh } from "../../exposure/loose/matter";
import type { BodyType } from "../BodyPool";
import type { LoosePiece } from "./LoosePiece";
/** Kilograms in a cubic metre of air, metres per second gained in a second, and how badly the air gets around something with edges. */
const DENSITY = 1.225;
const PULL = 9.81;
const DRAG = 1.1;
/** World units per second, for what is in no table. */
const RANGE = [60, 5000] as const;
/** The same without a model, in the classic view: a lump of metal of 60 cm, and the size from which on it no longer gets faster. */
const LUMP = 48 * METER;
const LARGE = 30;
/**
 * World units per second at which a thing falls evenly through still air, so that the air holds it with just its weight: a leaf 1.5 m/s,
 * a sheet of metal 17, a plank 19, a helmet 25, a forearm 28, a brick 45, a wheel 35. Wind pushes with the square of its speed: one as
 * fast as that pushes with the weight of the thing, half as fast with a quarter of it.
 */
export function getFallSpeed(type: BodyType, piece?: LoosePiece): number {
    let speed: number;
    if (piece) {
        const { mass, fill } = weigh(type, piece), { shape: { half: { x, y, z } }, scale } = piece.tumbler;
        // Tumbling it shows the air a quarter of its surface, in the mean of all directions.
        const area = (fill * 2 * (x * y + y * z + z * x) * scale * scale) / (METER * METER);
        speed = METER * Math.sqrt((2 * PULL * mass) / (DENSITY * DRAG * Math.max(area, 1e-4)));
    }
    else {
        speed = LUMP * Math.sqrt(type.weight * Math.min(1, type.radius / LARGE));
    }
    return speed > 0 ? Math.min(RANGE[1], Math.max(RANGE[0], speed)) : LUMP;
}
