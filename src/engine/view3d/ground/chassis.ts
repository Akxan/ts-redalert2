import type { ModelDef } from '../model/ModelPack';
/** Where a vehicle touches the ground along its way: a belt, or wheels that run in the same rut. World units of the model. */
export interface Lane {
    /** To the right of the middle. */
    readonly side: number;
    /** From the last to the first point that touches the ground. */
    readonly rear: number;
    readonly front: number;
    readonly halfWidth: number;
}
export interface Chassis {
    readonly hasBelts: boolean;
    readonly lanes: readonly Lane[];
    /** Between the lanes: half its width, its last and its first point. */
    readonly inner: number;
    readonly rear: number;
    readonly front: number;
}
/** Wheels that hang higher than the lowest one by more than this carry a belt or steer nothing. */
const TOUCHING = 7;
/** Wheels this close to each other across the vehicle run in the same rut. */
const SAME_LANE = 9;
/** Half the width of belts and tyres, as a share of the way from their middle to the edge of the vehicle, and its limits. */
const BELT = { share: 0.72, least: 13, most: 24 }, TYRE = { share: 0.62, least: 6, most: 12 };
const known = new WeakMap<ModelDef, Chassis | undefined>();
/** Finds the belts or wheels of a model by the parts that turn with the way driven. @returns undefined for what floats or walks */
export function findChassis(def: ModelDef): Chassis | undefined {
    if (!known.has(def)) {
        known.set(def, readChassis(def));
    }
    return known.get(def);
}
function readChassis({ parts, anims = {}, bounds }: ModelDef): Chassis | undefined {
    const turning = Object.values(anims), wheels: { along: number; side: number; bottom: number }[] = [];
    for (const anim of turning) {
        if (anim.kind === 'wheel') {
            for (const index of anim.parts) {
                let along = 0, high = 0, side = 0;
                for (let i = index; i >= 0; i = parts[i].parent) {
                    const { pivot } = parts[i];
                    along += pivot[0];
                    high += pivot[1];
                    side += pivot[2];
                }
                wheels.push({ along, side, bottom: high - anim.radius });
            }
        }
    }
    const lowest = Math.min(...wheels.map(({ bottom }) => bottom)), hasBelts = turning.some(({ kind }) => kind === 'tread');
    const lanes: { side: number; rear: number; front: number; count: number }[] = [];
    for (const { along, side, bottom } of wheels) {
        if (bottom > lowest + TOUCHING) {
            continue;
        }
        const lane = lanes.find((other) => Math.abs(other.side - side) < SAME_LANE);
        if (lane) {
            lane.side = (lane.side * lane.count + side) / ++lane.count;
            lane.rear = Math.min(lane.rear, along);
            lane.front = Math.max(lane.front, along);
        }
        else {
            lanes.push({ side, rear: along, front: along, count: 1 });
        }
    }
    const { share, least, most } = hasBelts ? BELT : TYRE;
    if (!lanes.length) {
        return undefined;
    }
    const found = lanes.map(({ side, rear, front }) => {
        const edge = side < 0 ? -bounds[2] : bounds[5];
        return { side, rear, front, halfWidth: Math.min(most, Math.max(least, (edge - Math.abs(side)) * share)) };
    });
    return {
        hasBelts, lanes: found, inner: Math.min(...found.map(({ side, halfWidth }) => Math.abs(side) - halfWidth)),
        rear: Math.min(...found.map((lane) => lane.rear)), front: Math.max(...found.map((lane) => lane.front)),
    };
}
