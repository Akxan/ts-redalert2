import * as THREE from "three";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { Mover } from "../traffic/Mover";
import { airLens } from "./AirLens";
/** World units that one sees the gas of a turbine, half the width of its pipe, its strength in pixels, and its speed: the wash of the rotor drives it down along the tail. */
const WAY = 170;
const RADIUS = 10;
const POWER = 1.25;
const SPEED = 560;
/** Its direction: back, down, and a little to the side. */
const BACK = 0.8;
const DOWN = -0.42;
const ASIDE = 0.42;
const mouth = new THREE.Vector3();
/** Each of the two has a name of its own. */
const names = new WeakMap<Mover, readonly [object, object]>();
/** Hot gas from both turbines of a helicopter. */
export function warmTurbines(mover: Mover, models: ModelPlaces): void {
    const { x, z, dirX, dirZ, unit: { thing } } = mover, model = airLens.isFine && thing ? models.find(thing) : undefined, count = model?.count("exhaust") ?? 0;
    if (!count) {
        return;
    }
    let pipes = names.get(mover);
    if (!pipes) {
        names.set(mover, (pipes = [{}, {}]));
    }
    for (let i = 0; i < Math.min(2, count); i++) {
        if (model!.locate("exhaust", mouth, i ? count - 1 : 0)) {
            // Which side of the hull it is on.
            const side = Math.sign((mouth.x - x) * -dirZ + (mouth.z - z) * dirX) * ASIDE;
            airLens.blow(pipes[i], mouth.x, mouth.y, mouth.z, -dirX * BACK - dirZ * side, DOWN, -dirZ * BACK + dirX * side, WAY, RADIUS, POWER, SPEED);
        }
    }
}
