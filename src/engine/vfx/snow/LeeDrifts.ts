import type { VfxContext } from "../core/VfxContext";
import { LandmarkKind, type Landmark } from "../outdoors/landmarks/Landmarks";
import { SNOW_CELL, type SnowField } from "./SnowField";
import type { SnowPack } from "./SnowPack";
/** World units per second of wind from which loose snow gathers behind things, and how much more makes the fastest work of it. */
const CARRYING = 430;
const RANGE = 700;
/** Seconds of the strongest wind until the drift behind something is as high as it gets, and between two looks. */
const PILING_SECONDS = 40;
const STEP_SECONDS = 0.5;
/** How high it gets at most, 1 = as high as the picture of the snow can tell, and how deep the hollow in front of it is, where the wind has to turn aside. */
const HIGHEST = 0.9;
const HOLLOW = 0.6;
/** Vehicles that have moved further than this since the last look are on their way. */
const STILL = 3;
/** Landmarks that are looked at in one go. */
const PER_STEP = 40;
/** World units that a trunk or a post is wide, compared with its crown. */
const TRUNK = 26;
interface Stand {
    x: number;
    z: number;
    seenAt: number;
}
/** The wind drops loose snow behind tanks, trunks and posts, in long tails, and scoops it out in front of them. */
export class LeeDrifts {
    private readonly stands = new Map<object, Stand>();
    private clock = 0;
    private time = 0;
    private next = 0;
    private force = 0;
    private wayX = 1;
    private wayZ = 0;
    constructor(private readonly ctx: VfxContext, private readonly field: SnowField) { }
    update(dt: number, pack: SnowPack, vehicles: readonly any[], landmarks: readonly Landmark[]): void {
        const { ctx: { wind, weather: { snowfall } }, stands } = this, speed = Math.hypot(wind.x, wind.z);
        // While it snows in a storm there is far more of it on its way.
        const force = this.force = Math.min(1.5, Math.max(0, speed - CARRYING) / RANGE) * pack.powder * Math.min(1, pack.cover * 1.5) * (1 + 1.2 * snowfall);
        if (force < 0.04) {
            stands.size && stands.clear();
            return;
        }
        this.clock += dt;
        if (this.clock < STEP_SECONDS) {
            return;
        }
        this.time += this.clock;
        this.clock = 0;
        this.wayX = wind.x / speed;
        this.wayZ = wind.z / speed;
        const { time } = this;
        for (const unit of vehicles) {
            if (!unit.isSpawned) {
                continue;
            }
            const { x, z } = unit.position.worldPosition, stand = stands.get(unit);
            if (stand && Math.abs(stand.x - x) + Math.abs(stand.z - z) < STILL) {
                stand.seenAt = time;
                this.pile(x, z, 62, 1);
            }
            else {
                stands.set(unit, { x, z, seenAt: time });
            }
        }
        for (const [unit, { seenAt }] of stands) {
            if (time - seenAt > 3) {
                stands.delete(unit);
            }
        }
        const looks = Math.min(PER_STEP, landmarks.length), often = landmarks.length / Math.max(1, looks);
        for (let i = 0; i < looks; i++) {
            this.next = (this.next + 1) % landmarks.length;
            const { x, z, kind } = landmarks[this.next];
            this.pile(x, z, kind === LandmarkKind.Fence || kind === LandmarkKind.Crate ? 60 : TRUNK, often);
        }
    }
    /** @param half Half the width of what stands there @param often Looks that this one makes up for */
    private pile(x: number, z: number, half: number, often: number): void {
        const { force, wayX, wayZ } = this, share = force * often * STEP_SECONDS / PILING_SECONDS;
        // A tail that gets lower and narrower with the distance.
        for (let i = 0; i < 3; i++) {
            const far = half + SNOW_CELL * (0.7 + i * 1.3) * (0.6 + half / 100);
            this.raise(x + wayX * far, z + wayZ * far, half * (1.05 - 0.25 * i) + 20, share * (1 - 0.28 * i), HIGHEST * (1 - 0.25 * i));
        }
        this.scoop(x - wayX * (half + 34), z - wayZ * (half + 34), half + 14, share);
    }
    private raise(x: number, z: number, radius: number, share: number, most: number): void {
        const reach = Math.max(1, radius / SNOW_CELL);
        this.field.drop(x, z, radius, share * Math.PI * reach * reach / 3, most);
    }
    private scoop(x: number, z: number, radius: number, share: number): void {
        const reach = Math.max(1, radius / SNOW_CELL);
        this.field.dig(x, z, radius, share * Math.PI * reach * reach / 3, HOLLOW, this.wayX, this.wayZ);
    }
}
