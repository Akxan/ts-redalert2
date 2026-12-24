import type { VfxContext } from "../core/VfxContext";
import type { Blast } from "../core/VfxSignals";
import type { AirField } from "./AirField";
import { getFireball } from "./blastRadius";
/** Radius of the foot of a fire as large as a tank, and of one that has the power of a whole house. */
const TANK_FIRE = 46;
const HOUSE_FIRE = 120;
/** Fires that are remembered. Those of one wreck or one burning meadow become one. */
const MOST_FIRES = 40;
const LARGEST_FIRE = 260;
/** A ball of fire from this power on rises and draws the air in below it: seconds, its size compared to the fireball, and its power for 1. In life one of 5 m rises at 8 m/s. */
const RISING = { from: 0.7, seconds: 1.3, size: 0.5, power: 0.12 };
/** The cloud of a nuclear bomb goes on with that: seconds, size of its stem, and its power in the beginning. */
const STEM = { seconds: 26, size: 0.34, power: 5 };
/** And the glowing hole below it. */
const EMBERS = { seconds: 70, size: 0.2, power: 0.5 };
/** The channel of a bolt of lightning heats the air to 30000 degrees at once: what one hears as thunder pushes as much as a small shell. */
const THUNDER = 75;
interface Fire {
    x: number;
    y: number;
    z: number;
    radius: number;
    /** When it is over. */
    end: number;
}
interface Cloud {
    x: number;
    y: number;
    z: number;
    radius: number;
    age: number;
    readonly hole: object;
}
/** Tells the air what the other effects say to each other: explosions, fires and bolts of lightning. Everything that lasts has its own call where it is made. */
export class AirSignals {
    private readonly fires: Fire[] = [];
    private readonly clouds: Cloud[] = [];
    constructor({ signals, ground, view }: VfxContext, private readonly air: AirField) {
        signals.blast.on((blast) => this.explode(blast));
        signals.gust.on((gust) => air.blast(gust.x, gust.y, gust.z, getFireball(gust)));
        signals.fire.on(({ x, y, z, seconds, size }) => this.burn(x, y, z, TANK_FIRE * Math.sqrt(Math.max(0.1, size)), seconds));
        signals.lightning.on(({ x, z, strength }) => {
            if (view.contains(x, ground.groundY(x, z), z, THUNDER)) {
                air.blast(x, ground.groundY(x, z) + 20, z, THUNDER * strength);
            }
        });
    }
    update(dt: number): void {
        const { air, clouds } = this;
        for (let i = clouds.length - 1; i >= 0; i--) {
            const cloud = clouds[i], { x, y, z, radius } = cloud;
            cloud.age += dt;
            const stem = 1 - cloud.age / STEM.seconds, glow = 1 - cloud.age / EMBERS.seconds;
            if (stem > 0) {
                air.heat(cloud, x, y, z, radius * STEM.size, STEM.power * stem * stem);
            }
            if (glow > 0) {
                air.heat(cloud.hole, x, y, z, radius * EMBERS.size, EMBERS.power * glow);
            }
            else {
                clouds.splice(i, 1);
            }
        }
    }
    clear(): void {
        this.fires.length = this.clouds.length = 0;
    }
    private explode(blast: Blast): void {
        const { x, y, z, power, kind } = blast, radius = getFireball(blast);
        this.air.blast(x, y, z, radius);
        if (kind === "nuke") {
            this.clouds.push({ x, y, z, radius, age: 0, hole: {} });
        }
        else if (power >= RISING.from && kind !== "electric" && kind !== "toxic") {
            this.air.heat({}, x, y, z, radius * RISING.size, RISING.power * power, RISING.seconds);
        }
    }
    private burn(x: number, y: number, z: number, radius: number, seconds: number): void {
        const { air, fires } = this, { time } = air;
        let fire: Fire | undefined, oldest: Fire | undefined;
        for (const other of fires) {
            if (other.end > time && Math.abs(other.y - y) < radius + other.radius && Math.hypot(other.x - x, other.z - z) < radius + other.radius) {
                fire = other;
                break;
            }
            oldest = !oldest || other.end < oldest.end ? other : oldest;
        }
        if (fire) {
            // Side by side they burn as one that covers both. A fire that speaks again stays as it is.
            const far = Math.hypot(x - fire.x, z - fire.z), whole = Math.min(LARGEST_FIRE, Math.max(fire.radius, radius, (far + fire.radius + radius) / 2));
            const share = far > 1 ? Math.min(1, Math.max(0, whole - fire.radius) / far) : 0;
            fire.x += (x - fire.x) * share;
            fire.y = Math.min(fire.y, y);
            fire.z += (z - fire.z) * share;
            fire.radius = whole;
            fire.end = Math.max(fire.end, time + seconds);
        }
        else if (fires.length < MOST_FIRES) {
            fires.push((fire = { x, y, z, radius, end: time + seconds }));
        }
        else {
            fire = oldest!;
            Object.assign(fire, { x, y, z, radius, end: time + seconds });
        }
        air.heat(fire, fire.x, fire.y, fire.z, fire.radius, (fire.radius / HOUSE_FIRE) ** 2, fire.end - time);
    }
}
