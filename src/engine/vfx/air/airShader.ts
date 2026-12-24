import * as THREE from "three";
import { BLAST_SHADER, FRONT_SHADER } from "./front";
import { OUTFLOW_SHADER, WASH_SHADER } from "./rotor";
import { WHIRL_SHADER } from "./streams";
import { landAir, MOST_RUSHES } from "../terrain/paint/LandAir";
import { MOST_HEIGHT, WIND_CELLS, WIND_ITEMS, type WindGrid } from "./WindGrid";
/** Numbers per place in the picture of the grid: the first four of `WIND_ITEMS`. */
const BYTES = 4;
const MIDDLE = 128;
/** The wind at a place is never stronger than this times the steady wind. */
const STRONGEST = 3;
/** The tornado as shaders get it. */
interface Whirl {
    x: number;
    z: number;
    radius: number;
    strength: number;
}
/** Tells shaders of things that float or fall what the air does around them. It costs nothing as long as nobody has asked for its uniforms. */
class AirShade {
    private readonly texture = new THREE.DataTexture(new Uint8Array(WIND_CELLS * WIND_CELLS * BYTES).fill(MIDDLE), WIND_CELLS, WIND_CELLS, THREE.RGBAFormat, THREE.UnsignedByteType);
    private readonly own = {
        /** Wind of the weather at each tile, near the ground (R, G) and ten metres up (B, A). It repeats itself every 64 tiles. */
        uAirMap: { value: this.texture },
        /** World units per second that one step of it means. 0 = there is no wind. */
        uAirStep: { value: 0 },
        /** The tornado: middle, reach, strength. Strength 0 = there is none. */
        uWhirl: { value: new THREE.Vector4(0, 0, 1, 0) },
        /** Speed around it and upwards, radius of its wall as a share of the reach, top. */
        uWhirlForces: { value: new THREE.Vector4(0, 0, 1, 1) },
        /** Height of the ground below it. */
        uWhirlFoot: { value: 0 },
    };
    private isUsed = false;
    constructor() {
        const { texture } = this;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.magFilter = texture.minFilter = THREE.LinearFilter;
        texture.colorSpace = THREE.NoColorSpace;
        texture.needsUpdate = true;
    }
    /** Everything that `AIR_SHADER` needs. The values belong to all who use them. */
    use() {
        this.isUsed = true;
        const { uRushes, uRushOrigins, uRushForces, uRushCount } = landAir.uniforms;
        return { uRushes, uRushOrigins, uRushForces, uRushCount, ...this.own };
    }
    /** @param speed Of the steady wind in world units per second, @param forces Speed around the tornado, upwards, its wall and its top */
    update(grid: WindGrid | undefined, speed: number, whirl: Readonly<Whirl> | undefined, foot: number, forces: readonly [number, number, number, number]): void {
        if (!this.isUsed) {
            return;
        }
        const { uAirStep, uWhirl, uWhirlForces, uWhirlFoot } = this.own;
        uWhirl.value.set(whirl?.x ?? 0, whirl?.z ?? 0, whirl?.radius || 1, whirl?.strength ?? 0);
        uWhirlForces.value.set(...forces);
        uWhirlFoot.value = foot;
        if (!grid?.isBlowing) {
            uAirStep.value = 0;
            return;
        }
        const { winds } = grid, bytes = this.texture.image.data as unknown as Uint8Array, step = (uAirStep.value = (speed * STRONGEST) / 127);
        for (let at = 0, from = 0, to = 0; at < WIND_CELLS * WIND_CELLS; at++, from += WIND_ITEMS, to += BYTES) {
            for (let item = 0; item < BYTES; item++) {
                bytes[to + item] = MIDDLE + Math.max(-127, Math.min(127, winds[from + item] / step));
            }
        }
        this.texture.needsUpdate = true;
    }
}
export const airShade = new AirShade();
/** The functions alone, for shaders that contain `LAND_AIR` already. */
export const AIR_AROUND = `
uniform vec4 uRushOrigins[${MOST_RUSHES}];
uniform sampler2D uAirMap;
uniform float uAirStep;
uniform vec4 uWhirl;
uniform vec4 uWhirlForces;
uniform float uWhirlFoot;${WASH_SHADER}${BLAST_SHADER}${WHIRL_SHADER}
vec2 windOver(vec2 p, float high) {
    vec4 wind = (textureLod(uAirMap, p / ${WIND_CELLS * 256}.0, 0.0) * 255.0 - ${MIDDLE}.0) * uAirStep;
    float root = sqrt(max(0.0, high) / 512.0), up = min(${MOST_HEIGHT}, 0.5 * (root + sqrt(root)));
    return wind.xy * (1.0 - up) + wind.zw * up;
}
vec3 airAround(vec3 p) {
    vec3 air = uWhirl.w > 0.0 ? whirlAround(p, max(0.0, p.y - uWhirlFoot), uWhirl, uWhirlForces) : vec3(0.0);
    for (int i = 0; i < uRushCount && i < ${MOST_RUSHES}; i++) {
        air += uRushes[i].w < 0.0 ? blastAround(p, uRushes[i].z, uRushOrigins[i], uRushForces[i]) : washAround(p, uRushes[i].xy, uRushOrigins[i], uRushForces[i]);
    }
    return air;
}`;
/**
 * GLSL for everything that floats or falls, all in world units and world units per second:
 * `airAround(p)`, the air that rotors, explosions and the tornado move at a place, x, y (up), z, and
 * `windOver(p, high)`, the wind of the weather over the ground there with its gusts, in the lee of houses, between them, in woods, x and z.
 * Pass `...airShade.use()` as uniforms. One texture.
 */
export const AIR_SHADER = `
uniform vec4 uRushes[${MOST_RUSHES}];
uniform vec4 uRushForces[${MOST_RUSHES}];
uniform int uRushCount;${OUTFLOW_SHADER}${FRONT_SHADER}${AIR_AROUND}`;
