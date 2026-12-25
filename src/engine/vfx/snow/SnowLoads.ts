import type { Figure } from "@/engine/view3d/model/Figure";
import { AirKind, type Flow } from "../air/AirField";
import type { AirSource } from "../air/AirSource";
import type { VfxContext } from "../core/VfxContext";
import { LandmarkKind, type Landmark } from "../outdoors/landmarks/Landmarks";
import { coverOf } from "./covers";
import { readCrest } from "./crest";
import type { Crumbs } from "./Crumbs";
import type { PowderCloud } from "./PowderCloud";
import { SNOW_CELL } from "./SnowField";
import type { SnowPack } from "./SnowPack";
/** World units per second in a crown at which the first snow slides off, and how much more takes nearly all of it. What is frozen or wet holds on longer. */
const LOOSENING = 430;
const RANGE = 850;
const STICKY = 0.8;
/** Slides per second and tree where the air is that fast, and share of the load that comes down with one of them. */
const SLIDES = 0.8;
const SLIDE = [0.35, 0.8] as const;
/** Something always stays in the forks of the branches. */
const LEAST = 0.1;
/** Seconds of the heaviest snowfall until it is as white as before. */
const GATHERING_SECONDS = 90;
/** Things that are looked at in a frame, and seconds between two looks at those that gather snow again. */
const PER_FRAME = 24;
const GATHER_STEP = 0.5;
/** Snow on a crown, as a share of what would lie on the ground below it, and of what falls off as lumps instead of powder. */
const DEPTH = 0.45;
const LUMPS = 0.4;
/** Balls of powder that one of them gives at most, and lumps that fall from it on a good device. */
const MOST_BALLS = 3;
const MOST_LUMPS = 9;
/** Share of its height in the middle of the crown. */
const CROWN = 0.68;
interface Load {
    thing: object;
    /** 0..1, how much of what lies on everything around is still on it. */
    left: number;
}
const flow: Flow = { x: 0, y: 0, z: 0 };
/**
 * Snow on trees, posts and fences: a gust, a rotor or the front of an explosion shakes it off, it comes down as lumps
 * with a veil of powder, and new snow lies down on them again.
 */
export class SnowLoads {
    private readonly loads = new Map<object, Load>();
    private landmarks: readonly Landmark[] = [];
    private pack!: SnowPack;
    private next = 0;
    private clock = 0;
    constructor(private readonly ctx: VfxContext, private readonly cloud: PowderCloud, private readonly crumbs: Crumbs) { }
    update(dt: number, pack: SnowPack, landmarks: readonly Landmark[]): void {
        const { loads, ctx: { air, wind } } = this, { length } = landmarks;
        this.pack = pack;
        this.landmarks = landmarks;
        if (loads.size) {
            this.gather(dt);
        }
        if (pack.onThings < 0.08 || !dt || !length) {
            return;
        }
        air.forEachOf(AirKind.Blast, this.cross);
        const isStormy = Math.hypot(wind.x, wind.z) > LOOSENING * 0.8;
        if (!isStormy && !air.countOf(AirKind.Wash) && !air.countOf(AirKind.Jet) && !air.countOf(AirKind.Whirl) && !air.countOf(AirKind.Wake)) {
            return;
        }
        const looks = Math.min(PER_FRAME, length), seconds = dt * length / looks;
        for (let i = 0; i < looks; i++) {
            this.next = (this.next + 1) % length;
            const landmark = landmarks[this.next];
            if (isStormy || !air.isCalm(landmark.x, landmark.z)) {
                this.feel(landmark, seconds);
            }
        }
    }
    /** 0..1, how much of what lies on everything around still lies there. */
    leftOn(thing: object): number {
        return this.loads.get(thing)?.left ?? 1;
    }
    clear(): void {
        for (const load of this.loads.values()) {
            load.left = 1;
            this.show(load);
        }
        this.loads.clear();
    }
    /** The front of an explosion shakes each of them once, when it gets there. */
    private readonly cross = (blast: Readonly<AirSource>): void => {
        const { x, z, before, front } = blast;
        for (const landmark of this.landmarks) {
            const wayX = landmark.x - x, wayZ = landmark.z - z, far = wayX * wayX + wayZ * wayZ;
            if (far < front * front && far >= before * before) {
                this.feel(landmark, 0, blast);
            }
        }
    };
    /** @param seconds Since the last look, 0 = the front of this explosion passes */
    private feel(landmark: Landmark, seconds: number, blast?: Readonly<AirSource>): void {
        const { ctx: { air, models, random }, pack } = this, figure = models.find(landmark.thing);
        if (!figure) {
            return;
        }
        const { place, scale, model: { def: { bounds } } } = figure, high = bounds[4] * scale;
        if (blast) {
            readCrest(air, blast, place.x, place.y + high * CROWN, place.z, flow);
        }
        else {
            air.at(place.x, place.y + high * CROWN, place.z, flow);
        }
        const speed = Math.sqrt(flow.x * flow.x + flow.y * flow.y + flow.z * flow.z), force = Math.min(1.2, (speed / (1 + STICKY * (1 - pack.powder)) - LOOSENING) / RANGE);
        if (force <= 0) {
            return;
        }
        const left = this.loads.get(landmark.thing)?.left ?? 1, holds = Math.max(LEAST, 1 - 1.5 * force - (seconds ? 0.25 : 0.4));
        // In a storm each of them lets go now and then, all in one go, and not all at the same time.
        if (left > holds + 0.08 && (!seconds || random.chance(SLIDES * (0.25 + force) * seconds))) {
            this.shed(landmark, figure, Math.max(holds, left * (1 - (seconds ? random.range(...SLIDE) : 0.95))), left, high);
        }
    }
    private shed(landmark: Landmark, figure: Figure, next: number, left: number, high: number): void {
        const { loads, ctx: { random, view, ground, models }, cloud, crumbs, pack } = this, { thing, kind } = landmark;
        let load = loads.get(thing);
        if (!load) {
            loads.set(thing, load = { thing, left });
        }
        load.left = next;
        this.show(load, figure);
        const { place, scale, model: { def: { bounds } } } = figure, wide = Math.min(260, (bounds[3] - bounds[0] + bounds[5] - bounds[2]) * scale / 4);
        if (!models.isShown || !view.contains(place.x, place.y, place.z, 160)) {
            return;
        }
        // Whatever is thin carries little of it.
        const thin = kind === LandmarkKind.Tree ? 1 : 0.5, snow = Math.PI * wide * wide / (SNOW_CELL * SNOW_CELL) * DEPTH * thin * pack.onThings * (left - next);
        const powder = snow * (1 - LUMPS) * pack.powder, least = 1.2 * cloud.coarseness / Math.max(0.15, cloud.room);
        for (let i = Math.min(MOST_BALLS, random.round(powder / least)), part = powder / Math.max(1, i); i > 0; i--) {
            cloud.lift(place.x + random.spread(wide * 0.5), place.y + high * random.range(0.35, 0.95), place.z + random.spread(wide * 0.5),
                flow.x * 0.35, random.range(-70, 20), flow.z * 0.35, part, Math.min(120, 26 + wide * 0.5));
        }
        for (let i = Math.min(MOST_LUMPS, this.ctx.amount(1.2 + snow * 1.6)); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, out = wide * Math.sqrt(random.next()) * 0.95, x = place.x + Math.cos(angle) * out, z = place.z + Math.sin(angle) * out;
            crumbs.fall(x, Math.max(ground.groundY(x, z) + 30, place.y + high * (1 - 0.7 * out / wide) * random.range(0.55, 1)), z, flow.x * 0.12, random.range(-60, 0), flow.z * 0.12);
        }
    }
    /** New snow lies down on what was shaken. */
    private gather(dt: number): void {
        this.clock += dt;
        if (this.clock < GATHER_STEP) {
            return;
        }
        const { loads, ctx: { weather: { snowfall } }, clock } = this;
        this.clock = 0;
        for (const load of loads.values()) {
            load.left += snowfall > 0.02 ? snowfall * clock / GATHERING_SECONDS : 0;
            if (load.left >= 1 || this.pack.onThings < 0.03) {
                load.left = 1;
                loads.delete(load.thing);
            }
            this.show(load);
        }
    }
    private show({ thing, left }: Load, figure = this.ctx.models.find(thing)): void {
        const cover = coverOf(this.ctx, thing);
        if (cover) {
            cover.snow = Math.min(cover.snow, this.pack.onThings * left);
        }
        else if (figure) {
            // Below 0 it is as white as everything around.
            figure.snow = left >= 1 ? -1 : this.pack.onThings * left;
        }
    }
}
