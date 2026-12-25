import type { Wind } from "../core/ParticlePool";
import { PIXEL_RISE } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
import { AirKind, airField, type Flow } from "./AirField";
/** Flames in the same square of the ground share one answer, world units. Squares that are kept in mind. */
const PATCH = 96;
const PATCHES = 512;
/** Seconds until a flame has given way to the air, and until torn off flames stand again. */
const LAG = 0.11;
const RETURN_SECONDS = 0.28;
/** So many frames pass until a square asks again how the air moves there, but in the front of an explosion it asks in every one. */
const ROUNDS = 3;
/** World units above the foot at which the air is asked for. */
const MIDDLE = 40;
/** Speed at which a flame rises, world units per second: in a wind as fast as that it leans by 45 degrees. */
const FLAME_RISE = 420;
/** Below this the air is still. */
const STILL = 22;
/** How much longer a storm draws them out over the ground. */
const DRAWN_OUT = 0.35;
const STORM = 1500;
/** Seconds after which a square is forgotten. */
const FORGOTTEN = 1;
interface Patch extends Flow {
    key: number;
    frame: number;
    time: number;
    /** What its flames give way to, and the frame in which it asked for that. */
    goalX: number;
    goalY: number;
    goalZ: number;
    asked: number;
    /** 0..1, how much of the flames the front of an explosion has torn off. */
    blown: number;
}
export interface FlamePose {
    /** From the middle of an upright flame to that of this one, world units. */
    x: number; y: number; z: number;
    /** On the screen, radians clockwise from upright, and length compared with an upright one in still air. */
    turn: number; length: number;
}
const flow: Flow = { x: 0, y: 0, z: 0 };
/** How flames lean in the air around them: with the wind and its gusts, away from a rotor and from a passing front, into a tornado. 3D view only. */
export class FlameWind {
    /** The wind of the weather in the open, the field knows what is left of it near the ground. */
    wind: Readonly<Wind> = { x: 0, z: 0 };
    private readonly patches: Patch[] = Array.from({ length: PATCHES }, () => ({ key: NaN, frame: -1, time: 0, goalX: 0, goalY: 0, goalZ: 0, asked: 0, x: 0, y: 0, z: 0, blown: 0 }));
    private readonly pose: FlamePose = { x: 0, y: 0, z: 0, turn: 0, length: 1 };
    private frame = 0;
    private time = 0;
    /** @param dt Seconds at match speed */
    update(dt: number): void {
        this.frame++;
        this.time += dt;
    }
    /** The air at the foot of a flame, a moment late. */
    at(x: number, y: number, z: number): Readonly<Patch> {
        const column = Math.floor(x / PATCH), row = Math.floor(z / PATCH), key = column * 65536 + row, { time, frame, wind } = this;
        const patch = this.patches[(column * 37 + row * 11) & (PATCHES - 1)];
        if (patch.key === key && patch.frame === frame) {
            return patch;
        }
        const past = time - patch.time, isNew = patch.key !== key || past > FORGOTTEN || past < 0, step = isNew ? 1 : 1 - Math.exp(-past / LAG);
        const shock = airField.isCalm(x, z) ? 0 : airField.shockAt(x, y + MIDDLE, z);
        if (isNew) {
            patch.x = patch.y = patch.z = patch.blown = 0;
        }
        if (isNew || shock > 0 || patch.blown > 0.02 || frame - patch.asked >= ROUNDS) {
            patch.asked = frame;
            // A flame rises by its own heat already, but a fire draws in those around it.
            airField.extraAt(x, y + MIDDLE, z, flow, true);
            patch.goalY = flow.y;
            if (airField.countOf(AirKind.Heat)) {
                airField.extraAt(x, y + MIDDLE, z, flow);
            }
            patch.goalX = flow.x + wind.x;
            patch.goalZ = flow.z + wind.z;
        }
        patch.x += (patch.goalX - patch.x) * step;
        patch.y += (patch.goalY - patch.y) * step;
        patch.z += (patch.goalZ - patch.z) * step;
        patch.blown = Math.max(Math.min(1, shock * 1.7), patch.blown * Math.exp(-Math.max(0, past) / RETURN_SECONDS));
        patch.key = key;
        patch.frame = frame;
        patch.time = time;
        return patch;
    }
    /**
     * @param half World units from the foot (x, y, z) to the middle of the upright flame, see `SpriteRef.lift`
     * @param seed Any number, so that neighbours do not flutter alike
     * @returns Valid until the next call
     */
    lean(x: number, y: number, z: number, half: number, seed: number): Readonly<FlamePose> {
        const { pose } = this, air = this.at(x, y, z), speed = Math.hypot(air.x, air.z);
        if (speed < STILL && air.blown < 0.03 && air.y > -STILL) {
            pose.x = pose.y = pose.z = pose.turn = 0;
            pose.length = 1;
            return pose;
        }
        const flutter = 1 + 0.3 * Math.min(1, speed / 500) * Math.sin(this.time * (8 + (seed % 5)) + seed * 1.7);
        const lean = (speed / FLAME_RISE) ** 0.85 * flutter / Math.max(1, speed), length = (1 + DRAWN_OUT * Math.min(1, speed / STORM)) * (1 - 0.8 * air.blown);
        let alongX = air.x * lean, alongY = Math.max(0.14, 1 + air.y / 700), alongZ = air.z * lean;
        const far = Math.hypot(alongX, alongY, alongZ);
        alongX /= far;
        alongY /= far;
        alongZ /= far;
        pose.x = alongX * half * length;
        pose.y = alongY * half * length - half;
        pose.z = alongZ * half * length;
        const right = viewFrame.toScreenX(alongX, alongZ), down = viewFrame.toScreenY(alongX, alongY, alongZ), upright = Math.abs(viewFrame.toScreenY(0, 1, 0));
        pose.turn = Math.atan2(right, -down);
        // One that leans towards the viewer looks shorter.
        pose.length = length * Math.min(1.5, Math.max(0.35, Math.hypot(right, down) / Math.max(upright, 0.3 / PIXEL_RISE)));
        return pose;
    }
}
export const flameWind = new FlameWind();
