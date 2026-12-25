import { Vector4, type Vector3 } from 'three';
import { airField, type Flow } from '@/engine/vfx/air/AirField';
import type { Figure } from '../model/Figure';
import { getRate, type PlantNature } from './plantNature';
import { getStream, plantWind, STORM } from './plantWind';
/** Share of its height at which the wind takes hold of a plant. */
const HOLD = 0.66;
/** Boughs swing so much faster than the trunk, and this share of a swing is left after a whole one. */
const BOUGHS_FASTER = 2.7;
const BOUGHS_RINGING = 0.22;
/** A lean of this share of the height makes the wood twice as stiff. */
const STIFFENING = 0.42;
/** World units per second of extra wind at which leaves tremble as much as they can, and seconds until they have calmed down. */
const TREMBLING = 1100;
const TREMBLE_SECONDS = 0.7;
/** Longest step of the springs in seconds, and most steps per frame. */
const STEP = 0.02;
const MOST_STEPS = 5;
/** Seconds of a frame that count. After a longer one it goes on slowly instead of jumping. */
const LONGEST = 0.1;
/** Below this nobody sees anything move: it goes to sleep. */
const STILL = 0.0012;
/** From this wind at its crown on, world units per second, a tree tells that it is shaken. */
const SHAKING = 420;
/** How much its ice takes away from every movement. */
const ICE_HOLD = 0.75;
const HALF = 2047;
/** Nobody has to take note of them. */
const MOST_ARRIVALS = 2000;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Two numbers from -1 to 1 in one that the graphics card gets without rounding it. 0 stays exactly 0. */
function pack(a: number, b: number): number {
    return (Math.round(Math.min(1, Math.max(-1, a)) * HALF) + HALF + 1) * 4096 + Math.round(Math.min(1, Math.max(-1, b)) * HALF) + HALF + 1;
}
const STILL_PAIR = pack(0, 0);
/** What a figure needs to be bent as a plant, see `swayShader`. @param tall World units */
function describe(nature: PlantNature, tall: number): number {
    const byte = (value: number) => Math.min(255, Math.max(1, Math.round(value)));
    return byte(nature.supple * 512) * 65536 + byte(getRate(nature, tall) * 64) * 256 + byte(tall / 4);
}
/** Share of a swing that is left after a whole one, as damping of a spring. */
const dampingOf = (ringing: number) => -Math.log(ringing) / Math.sqrt(4 * Math.PI ** 2 + Math.log(ringing) ** 2);
const BOUGH_DAMPING = dampingOf(BOUGHS_RINGING);
/**
 * How one tree answers to the air around it. The trunk is a heavy slow spring, the boughs are a light fast one on top of it, and the
 * leaves tremble. The steady wind is not in it: that bends all plants on the graphics card.
 */
export class TreeSway {
    /** How far the top is pushed aside, as a share of the height, and its speed. */
    leanX = 0;
    leanZ = 0;
    /** The whole wind at its crown in the last frame, world units per second. */
    windX = 0;
    windY = 0;
    windZ = 0;
    /** Number of the last frame in which it was in the picture, see `plantWind`. */
    seen = 0;
    /** World units. */
    readonly tall: number;
    private speedX = 0;
    private speedZ = 0;
    /** The same for the boughs, -1 to 1, also up and down. */
    private pushX = 0;
    private pushY = 0;
    private pushZ = 0;
    private rushX = 0;
    private rushY = 0;
    private rushZ = 0;
    private tremble = 0;
    private isAsleep = true;
    private wasSeen = false;
    private readonly shown: Vector4;
    private readonly trunkRate: number;
    private readonly trunkDamping: number;
    constructor(readonly figure: Figure, readonly nature: PlantNature) {
        const { bounds } = figure.model.def;
        this.tall = Math.max(1, bounds[4] * figure.scale);
        this.trunkRate = getRate(nature, this.tall) * Math.PI * 2;
        this.trunkDamping = 2 * dampingOf(nature.ringing) * this.trunkRate;
        this.shown = figure.sway = new Vector4(STILL_PAIR, STILL_PAIR, STILL_PAIR, describe(nature, this.tall));
    }
    /** Wind at its crown, world units per second. */
    get wind(): number {
        return Math.hypot(this.windX, this.windY, this.windZ);
    }
    /** @param dt Seconds since the last frame */
    update(dt: number): void {
        const { figure: { place, isInView, isReplaced } } = this;
        // A tree in flames is drawn in pieces that move along with it.
        if ((!isInView && !isReplaced) || dt <= 0) {
            this.wasSeen &&= isInView || isReplaced;
            return;
        }
        const isNew = !this.wasSeen;
        this.wasSeen = true;
        this.seen = plantWind.frame;
        if (isNew && plantWind.arrived.length < MOST_ARRIVALS) {
            plantWind.arrived.push(this);
        }
        if (plantWind.isStrong || !airField.isCalm(place.x, place.z)) {
            this.feel(place);
        }
        else if (this.isAsleep) {
            return;
        }
        else {
            flow.x = flow.y = flow.z = 0;
        }
        this.answer(Math.min(LONGEST, dt), isNew);
    }
    /** Where the top of a thing that is this high above its foot goes, as a share of the lean of the crown. World units. */
    moveAlong(target: Vector3, height: number): Vector3 {
        const up = Math.max(0, height / this.tall), { value: { x, y, z } } = plantWind.uniform;
        const steady = z ** 1.5 * this.nature.supple, leanX = this.leanX + x * steady, leanZ = this.leanZ + y * steady;
        target.x += leanX * this.tall * up * up;
        target.z += leanZ * this.tall * up * up;
        target.y -= (leanX * leanX + leanZ * leanZ) * this.tall * (2 / 3) * up ** 3;
        return target;
    }
    private feel({ x, y, z }: Vector3): void {
        const high = y + this.tall * HOLD;
        // The gusts of a light wind are not worth the work.
        if (plantWind.isStrong) {
            airField.at(x, high, z, flow);
            flow.x -= plantWind.x;
            flow.z -= plantWind.z;
        }
        else {
            flow.x = flow.y = flow.z = 0;
            airField.sourcesAt(x, high, z, flow);
        }
    }
    /** `flow` is what blows there besides the steady wind. */
    private answer(dt: number, isNew: boolean): void {
        const { x: steadyX, z: steadyZ } = plantWind, { supple } = this.nature;
        const windX = this.windX = steadyX + flow.x, windY = this.windY = flow.y, windZ = this.windZ = steadyZ + flow.z;
        // Leaves lie down in the wind, so the force does not quite grow with the square of its speed. What the steady wind does already is not counted twice.
        const speed = Math.sqrt(windX * windX + windZ * windZ), steady = Math.sqrt(steadyX * steadyX + steadyZ * steadyZ), hold = supple / STORM ** 1.5;
        const most = Math.sqrt(speed), least = Math.sqrt(steady);
        const goalX = hold * (windX * most - steadyX * least), goalZ = hold * (windZ * most - steadyZ * least);
        const whole = getStream(Math.sqrt(speed * speed + windY * windY)), usual = getStream(steady);
        const streamX = windX * whole - steadyX * usual, streamY = windY * whole, streamZ = windZ * whole - steadyZ * usual;
        const stir = Math.min(1, Math.sqrt(flow.x * flow.x + flow.y * flow.y + flow.z * flow.z) / TREMBLING);
        this.tremble = Math.max(stir, this.tremble * Math.exp(-dt / TREMBLE_SECONDS));
        if (isNew) {
            this.leanX = goalX;
            this.leanZ = goalZ;
            this.pushX = streamX;
            this.pushY = streamY;
            this.pushZ = streamZ;
            this.speedX = this.speedZ = this.rushX = this.rushY = this.rushZ = 0;
        }
        const count = Math.min(MOST_STEPS, Math.ceil(dt / STEP)), step = dt / count, { trunkRate, trunkDamping } = this;
        const pull = trunkRate * trunkRate, boughRate = trunkRate * BOUGHS_FASTER, boughPull = boughRate * boughRate, boughDamping = 2 * BOUGH_DAMPING * boughRate;
        for (let i = 0; i < count; i++) {
            const stiff = 1 + (this.leanX * this.leanX + this.leanZ * this.leanZ) / (STIFFENING * STIFFENING);
            this.speedX += (pull * (goalX - this.leanX * stiff) - trunkDamping * this.speedX) * step;
            this.speedZ += (pull * (goalZ - this.leanZ * stiff) - trunkDamping * this.speedZ) * step;
            this.leanX += this.speedX * step;
            this.leanZ += this.speedZ * step;
            this.rushX += (boughPull * (streamX - this.pushX) - boughDamping * this.rushX) * step;
            this.rushY += (boughPull * (streamY - this.pushY) - boughDamping * this.rushY) * step;
            this.rushZ += (boughPull * (streamZ - this.pushZ) - boughDamping * this.rushZ) * step;
            this.pushX += this.rushX * step;
            this.pushY += this.rushY * step;
            this.pushZ += this.rushZ * step;
        }
        const moves = Math.abs(this.leanX) + Math.abs(this.leanZ) + Math.abs(this.speedX) + Math.abs(this.speedZ) + Math.abs(this.pushX) + Math.abs(this.pushY)
            + Math.abs(this.pushZ) + Math.abs(this.rushX) + Math.abs(this.rushY) + Math.abs(this.rushZ) + this.tremble;
        this.isAsleep = moves < STILL * 10;
        this.show();
        if (Math.max(speed, Math.abs(windY)) > SHAKING) {
            plantWind.shaken.push(this);
        }
    }
    private show(): void {
        const { shown } = this;
        if (this.isAsleep) {
            this.leanX = this.leanZ = this.speedX = this.speedZ = this.pushX = this.pushY = this.pushZ = this.rushX = this.rushY = this.rushZ = this.tremble = 0;
            shown.x = shown.y = shown.z = STILL_PAIR;
            return;
        }
        const hold = 1 - ICE_HOLD * plantWind.uniform.value.w;
        shown.x = pack(this.leanX * hold, this.leanZ * hold);
        shown.y = pack(this.pushX * hold, this.pushZ * hold);
        shown.z = pack(this.pushY * hold, this.tremble * hold);
    }
}
