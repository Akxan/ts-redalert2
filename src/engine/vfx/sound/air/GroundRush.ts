import { AirKind } from "../../air/AirField";
import type { Flow } from "../../terrain/paint/LandAir";
import { SoundLoop } from "../SoundLoop";
import type { SoundTools } from "../SoundTools";
import { RUSHES, type GroundAnswers } from "./groundAnswer";
import type { LooseThings } from "./LooseThings";
/** World units per second at which a ground is as loud as in `airLevels`: right below a strong rotor. */
const STORM = 1650;
/** Share of that below which nothing is heard, and above which it does not get any louder. */
const FAINT = 0.14;
const LOUDEST = 1.3;
/** Rushing gets louder faster than the air that makes it. */
const RISE = 1.6;
/** Where a rotor is listened to, in shares of its reach: where its air is fastest on the ground, and where it runs out. */
const RINGS = [0.17, 0.36] as const;
/** Places on each of them. */
const BEARINGS = 3;
const PLACES = RINGS.length * BEARINGS;
/** World units above the ground, as high as grass and small things stand. */
const LOW = 16;
/** Pixels outside of the view. */
const REACH = 280;
/** Seconds to full loudness and back. The air itself takes longer. */
const FADE_IN = 0.3;
const FADE_OUT = 0.7;
/** Seconds the common side takes to follow. */
const FOLLOW = 0.25;
/** Ground that was as loud as this and falls silent within so many seconds comes to rest with a sound of its own. */
const STRONG = 0.45;
const CALM = 0.12;
/** Loose things per second that a strong rotor finds, and how often it blows against a vehicle below it, if there is one. */
const FINDS = 1.7;
const AT_ARMOUR = 0.3;
/** All places that answer alike together. */
interface Choir {
    loop: SoundLoop;
    /** Sums over the places. */
    power: number;
    side: number;
    force: number;
    pan: number;
    rate: number;
    /** Loudness in the last seconds, and where that was. */
    past: number;
    x: number;
    z: number;
}
/**
 * The ground answers whatever moves the air above it: a rotor, the cushion of a hovercraft, a small whirl. Grass rushes, water hisses and
 * spatters, powder snow swallows everything, grit rattles, sheet metal drums. How strong it is and where says the field of air.
 */
export class GroundRush {
    /** Different grounds that are heard at the same time. */
    limit = 3;
    /** How loud the loudest of them is, 0 when nothing rushes. */
    loudness = 0;
    private readonly choirs: readonly Choir[];
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private seconds = 0;
    private isAwake = false;
    constructor(private tools: SoundTools, private answers: GroundAnswers, private things: LooseThings) {
        this.choirs = RUSHES.map((name) => ({ loop: new SoundLoop(name, tools), power: 0, side: 0, force: 0, pan: 0, rate: 1, past: 0, x: 0, z: 0 }));
    }
    /** @param seconds Match time, @param isOn False in the classic view, which has no such air */
    update(seconds: number, realSeconds: number, isOn: boolean): void {
        const { choirs, tools: { ctx: { air } } } = this;
        this.seconds = seconds;
        if (isOn && (air.hasWash || air.countOf(AirKind.Whirl))) {
            this.isAwake = true;
            air.forEachSource(this.visit);
        }
        if (!this.isAwake) {
            return;
        }
        let isAwake = false;
        this.loudness = 0;
        const follow = 1 - Math.exp(-realSeconds / FOLLOW);
        for (const choir of choirs) {
            const { power, loop } = choir;
            const isHeard = power > 0 && this.getRank(power) < this.limit;
            if (power > 0) {
                const share = loop.isPlaying ? follow : 1;
                choir.pan += (choir.side / power - choir.pan) * share;
                choir.rate += (0.88 + (0.2 * choir.force) / power - choir.rate) * share;
            }
            const loudness = isHeard ? Math.min(LOUDEST, Math.sqrt(power)) : 0;
            loop.update(realSeconds, loudness, isHeard ? FADE_IN : FADE_OUT, choir.pan, choir.rate);
            this.rest(choir, Math.sqrt(power));
            this.loudness = Math.max(this.loudness, loudness);
            isAwake ||= loop.isPlaying || power > 0;
            choir.power = choir.side = choir.force = 0;
        }
        this.isAwake = isAwake;
    }
    /** The air moves there as well right now, behind something that has passed. To be called before `update`. */
    touch(x: number, z: number): void {
        this.isAwake = true;
        this.listenAt(x, z);
    }
    stop(): void {
        this.choirs.forEach(({ loop }) => loop.stop());
    }
    private visit = (x: number, z: number, reach: number, strength: number, kind: AirKind): void => {
        if (kind !== AirKind.Wash && kind !== AirKind.Whirl) {
            return;
        }
        const { flow, things, tools: { listener, ctx: { air, ground, random } } } = this;
        const near = listener.getNearness(x, ground.mapY(x, z), z, REACH);
        if (!near) {
            return;
        }
        for (let i = 0; i < PLACES; i++) {
            const angle = (i / PLACES) * Math.PI * 2, far = RINGS[i % RINGS.length] * reach;
            this.listenAt(x + Math.cos(angle) * far, z + Math.sin(angle) * far);
        }
        if (random.chance(FINDS * strength * near * this.seconds)) {
            const angle = random.next() * Math.PI * 2, far = reach * random.range(0.15, 0.6), armour = random.chance(AT_ARMOUR) ? things.findArmour(x, z, 0.5 * reach) : undefined;
            const placeX = armour?.x ?? x + Math.cos(angle) * far, placeZ = armour?.z ?? z + Math.sin(angle) * far;
            flow.x = flow.y = flow.z = 0;
            air.sourcesAt(placeX, this.topY(placeX, placeZ) + LOW, placeZ, flow);
            things.stir(placeX, placeZ, Math.hypot(flow.x, flow.z) / STORM);
        }
    };
    private listenAt(x: number, z: number): void {
        const { flow, tools: { listener, ctx: { air } } } = this;
        const y = this.topY(x, z), near = listener.getNearness(x, y, z, REACH), answer = near > 0 ? this.answers.at(x, z) : -1;
        if (answer < 0) {
            return;
        }
        flow.x = flow.y = flow.z = 0;
        air.sourcesAt(x, y + LOW, z, flow);
        const force = Math.min(LOUDEST, Math.hypot(flow.x, flow.z) / STORM);
        if (force > FAINT) {
            const choir = this.choirs[answer], power = (near * Math.pow(force, RISE)) ** 2 / PLACES, share = choir.past ? 0.2 : 1;
            choir.power += power;
            choir.side += power * listener.getPan(x, z);
            choir.force += power * force;
            choir.x += (x - choir.x) * share;
            choir.z += (z - choir.z) * share;
        }
    }
    private topY(x: number, z: number): number {
        const { ground } = this.tools.ctx;
        return Math.max(ground.mapY(x, z), ground.roofY(x, z));
    }
    /** How many are louder. */
    private getRank(power: number): number {
        let rank = 0;
        for (const choir of this.choirs) {
            rank += Number(choir.power > power);
        }
        return rank;
    }
    /** What the wash held up comes down when it is gone. */
    private rest(choir: Choir, loudness: number): void {
        choir.past = Math.max(loudness, choir.past - 0.35 * this.seconds);
        if (choir.past > STRONG && loudness < CALM) {
            this.things.settle(choir.x, choir.z, choir.past);
            choir.past = 0;
        }
    }
}
