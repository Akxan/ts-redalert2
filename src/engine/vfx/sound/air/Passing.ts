import type { VfxWorld } from "../../core/VfxContext";
import type { Flow } from "../../terrain/paint/LandAir";
import type { Spot } from "../lookAround";
import type { SoundTools } from "../SoundTools";
import { ramp } from "../WeatherSound";
import { SOUND_SPEED, type Ear } from "./Ear";
import type { GroundRush } from "./GroundRush";
import type { LooseThings } from "./LooseThings";
/** World units per second from which on something tears the air, and at which it does so with all its might. */
const FAST = [520, 1500] as const;
/** World units, up and along the ground, at which half of its power is left. */
const AWAY = 1300;
/** Seconds until the same one can pass again. */
const REST = 3;
/** Seconds behind it in which its wake is felt on the ground. */
const BEHIND = [0.2, 0.35, 0.5] as const;
/** World units above the ground, as high as grass and small things stand, and wind that is a storm there. */
const LOW = 16;
const STORM = 1650;
/** Loose things per second that a strong wake finds. */
const FINDS = 4;
/** How far the rush runs after it, to the side where it has gone. */
const FOLLOW = 0.7;
interface Track extends Spot {
    /** Match time at which it was last seen. */
    seen: number;
    /** World units to the ear in the last frame. */
    far: number;
    isComing: boolean;
    rest: number;
}
/** What flies past low and fast: first one sees it, then the torn air rushes by, and its wake runs hissing over the ground behind it. */
export class Passing {
    scan?: VfxWorld["scan"];
    private readonly tracks = new WeakMap<object, Track>();
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private time = 0;
    constructor(private tools: SoundTools, private ear: Ear, private rush: GroundRush, private things: LooseThings) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        this.time += seconds;
        for (const plane of this.scan?.aircraft ?? []) {
            if (plane.isSpawned) {
                this.follow(plane, plane.position.worldPosition, seconds);
            }
        }
    }
    private follow(plane: object, { x, y, z }: Spot, seconds: number): void {
        const track = this.tracks.get(plane), far = this.ear.getDistance(x, z), { time } = this;
        // One that has been out of the view begins anew.
        if (!track || time - track.seen > 1.5 * seconds) {
            this.tracks.set(plane, { x, y, z, far, seen: time, isComing: false, rest: track?.rest ?? 0 });
            return;
        }
        const vx = (x - track.x) / seconds, vz = (z - track.z) / seconds, speed = Math.hypot(vx, vz), isComing = far < track.far;
        track.rest -= seconds;
        if (speed > FAST[0] && speed < SOUND_SPEED) {
            this.drag(x, z, vx, vz, seconds);
            if (track.isComing && !isComing && track.rest <= 0) {
                track.rest = REST;
                this.pass(x, y, z, vx, vz, speed, far);
            }
        }
        track.x = x;
        track.y = y;
        track.z = z;
        track.far = far;
        track.seen = time;
        track.isComing = isComing;
    }
    /** It has just been as close as it gets. */
    private pass(x: number, y: number, z: number, vx: number, vz: number, speed: number, far: number): void {
        const { voices, listener, ctx: { ground } } = this.tools;
        const way = Math.hypot(far, y - ground.mapY(x, z)), near = 1 / (1 + (way / AWAY) ** 2);
        const pan = listener.getPan(x, z), gone = listener.getPan(x + vx, z + vz);
        voices.play("passRush", { x, y, z }, (0.35 + 0.65 * ramp(speed, ...FAST)) * near, {
            ...this.ear.getWayInView(x, z), pitch: 0.9 + 0.2 * ramp(speed, ...FAST), panTo: Math.max(-1, Math.min(1, pan + (gone - pan) * FOLLOW)),
        });
    }
    /** Its wake on the ground. */
    private drag(x: number, z: number, vx: number, vz: number, seconds: number): void {
        const { flow, rush, things, tools: { ctx: { air, ground, random } } } = this;
        for (const late of BEHIND) {
            rush.touch(x - vx * late, z - vz * late);
        }
        if (random.chance(FINDS * seconds)) {
            const placeX = x - vx * BEHIND[1], placeZ = z - vz * BEHIND[1];
            flow.x = flow.y = flow.z = 0;
            air.sourcesAt(placeX, ground.mapY(placeX, placeZ) + LOW, placeZ, flow);
            things.stir(placeX, placeZ, Math.hypot(flow.x, flow.z) / STORM);
        }
    }
}
