import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { Footing } from "../Footing";
import type { Mover } from "../Mover";
import type { TrafficKit } from "../TrafficKit";
import type { Bystanders } from "./Bystanders";
import { Matter } from "./Landings";
import type { Aim, SplashKit } from "./SplashKit";
import { getForce, surfacing } from "./splashPhysics";
import { FRESH_BLOOD } from "./underfoot";
/** World units between two looks at the ground below a wheel, and the ribs of a sheet that this makes. */
const STEP = 32;
const RIBS = 2;
/** Pieces of a rib at force 1. */
const PIECES = 3.4;
/** Weaker than this the water is only pushed aside. */
const SHEET = 0.3;
const GUSH = 0.18;
/** Higher than this and a sheet would hide the vehicle. */
const MOST_FORCE = 1.5;
/** Rivers and lakes are deeper than any wheel needs. */
const OPEN_WATER = 40;
/** Seconds in which a hull loses the water of a deep pool. */
const POURING = 2.5;
/** Depth of a pool of blood in world units. */
const POOL = 14;
/** A film of water below this splashes no more. */
const FILM = 0.5;
/** Share of the speed of a vehicle that the water takes on. */
const DRAG = 0.16;
/** World units between two looks for the shore in front of a wave, and how many. Without water at the first there is no wave. */
const WAVE = 44;
const WAVE_LOOKS = 3;
/** Speed at which a wave comes to rest after a world unit of water. */
const WAVE_SPEED = 1.5;
/** World units by which a hull that drives at force 1 pushes the water of a pool aside. */
const BOW = 1.8;
/** Speed at which wet wheels begin to make spray. */
const SPRAYING = 260;
/** Share of the fastest from which on a plume of it stands behind a vehicle, and clouds of that for one of the haze at its wheels. */
const PLUMED = 0.45;
const PLUME = 0.5;
const SIDES = [-1, 1];
/** What wheels and tracks throw out of puddles, slush and blood, and the spray behind them on wet roads. */
export class HullSplash {
    private aim: Aim = { outX: 0, outZ: 0, alongX: 0, alongZ: 0 };
    constructor(private kit: TrafficKit, private splash: SplashKit, private bystanders: Bystanders) { }
    update(mover: Mover): void {
        const { way, fromX, fromZ } = mover;
        for (let mark = way.first(STEP); mark <= way.last(STEP); mark++) {
            const share = way.share(mark, STEP);
            const x = fromX + (mover.x - fromX) * share;
            const z = fromZ + (mover.z - fromZ) * share;
            for (const side of SIDES) {
                this.cut(mover, x, z, side, mark);
            }
            this.trail(mover, x, z, SIDES[mark & 1], mark);
        }
    }
    /** The front of a track meets the ground. */
    private cut(mover: Mover, x: number, z: number, side: number, mark: number): void {
        const { kit, aim } = this;
        const { dirX, dirZ, speed, traction: { violence }, unit: { profile } } = mover;
        const gauge = getGauge(profile.side) * side;
        x += dirX * profile.front * 0.7 - dirZ * gauge;
        z += dirZ * profile.front * 0.7 + dirX * gauge;
        const footing = kit.footing.read(x, mover.y, z);
        aim.outX = -dirZ * side;
        aim.outZ = dirX * side;
        aim.alongX = dirX * speed * DRAG;
        aim.alongZ = dirZ * speed * DRAG;
        const depth = this.getDepth(footing, x, z);
        if (depth > FILM) {
            this.part(mover, footing, x, z, side, mark, depth);
        }
        else if (footing.blood > FRESH_BLOOD) {
            const force = getForce(speed, profile.heft, footing.blood * POOL) * 0.85 * violence;
            const row = kit.ctx.weather.rain > 0.2 ? footing.tones.bloody : -1;
            this.splash.fling(Matter.Blood, 2.5 * force ** 2, x, footing.y, z, aim, force * 0.9, row);
            this.splash.scatter(Matter.Blood, 7 * force ** 2, x, footing.y, z, aim, force * 1.1, row);
        }
        else if (footing.slush) {
            const force = getForce(speed, profile.heft, 5) * violence;
            this.splash.fling(Matter.Slush, 1.8 * force ** 2, x, footing.y, z, aim, force * 0.7);
        }
    }
    private part(mover: Mover, footing: Footing, x: number, z: number, side: number, mark: number, depth: number): void {
        const { kit, splash, aim } = this;
        const { dirX, dirZ, speed, traction: { violence }, unit: { profile } } = mover;
        const { heft } = profile;
        const { outX, outZ } = aim;
        const force = Math.min(MOST_FORCE, getForce(speed, heft, depth) * violence);
        const row = getWaterRow(footing, depth);
        if (footing.deep) {
            kit.plunge(mover, footing, x, z, 0.8 + 1.4 * heft);
            mover.soak(POURING, row);
        }
        const thrown = force * surfacing(depth);
        if (thrown > SHEET) {
            for (let rib = 0; rib < RIBS; rib++) {
                const back = (rib * STEP) / RIBS;
                splash.fling(Matter.Water, PIECES * thrown ** 2, x - dirX * back, footing.y, z - dirZ * back, aim, thrown, row);
            }
            this.bystanders.reach(mover, x, z, outX, outZ, thrown, row);
        }
        else {
            splash.scatter(Matter.Water, 4 * thrown, x, footing.y, z, aim, 0.3 + thrown, row);
        }
        kit.ctx.terrain.wade(x, z, profile.side * 0.7, BOW * force);
        const isTurn = (mark & 1) === (side > 0 ? 1 : 0);
        if (force > GUSH && isTurn && kit.amount(1)) {
            kit.ctx.particles.spawn(splash.gush, x + outX * 8, footing.y, z + outZ * 8,
                outX * 90 * force + dirX * speed * 0.5, 0, outZ * 90 * force + dirZ * speed * 0.5, 1, row, 0.7 + 0.5 * force);
        }
        const room = isTurn ? this.getRoom(footing, x, z, outX, outZ) : 0;
        if (room) {
            const push = Math.min(60 + 120 * force, WAVE_SPEED * room);
            this.wave(footing, x + outX * 14, z + outZ * 14, outX * 0.6 - dirX, outZ * 0.6 - dirZ,
                outX * push + aim.alongX, outZ * push + aim.alongZ, 0.6 + 0.5 * force);
        }
    }
    /** Behind the vehicle: water that closes again, or spray off wet ground. */
    private trail(mover: Mover, x: number, z: number, side: number, mark: number): void {
        const { kit, splash, aim } = this;
        const { random, particles } = kit.ctx;
        const { dirX, dirZ, speed, unit: { profile } } = mover;
        const gauge = getGauge(profile.side) * side;
        x -= dirX * profile.rear * 0.85 + dirZ * gauge;
        z -= dirZ * profile.rear * 0.85 - dirX * gauge;
        const footing = kit.footing.read(x, mover.y, z);
        const outX = -dirZ * side;
        const outZ = dirX * side;
        if (footing.flooded) {
            splash.boil(1.4, footing, x, z, -outX * 26, -outZ * 26, getWaterRow(footing, footing.puddle));
            if (mark % 4 === 0 && this.getRoom(footing, x, z, -outX, -outZ)) {
                // The water runs back into the gap.
                this.wave(footing, x + outX * 10, z + outZ * 10, dirX, dirZ, -outX * 70, -outZ * 70, 0.7);
            }
            return;
        }
        const wet = mover.soles.isWet(mark & 1) ? 1 : footing.wet;
        if (wet < 0.35 || footing.snow || footing.muddy || speed < SPRAYING) {
            return;
        }
        const fast = Math.min(1.25, speed / 700);
        const smooth = footing.surface === Surface.Hard ? 1 : 0.45;
        const amount = wet * fast ** 2 * smooth * (0.5 + 0.4 * profile.heft);
        // The wheels throw it backwards.
        aim.outX = outX * 0.25 - dirX;
        aim.outZ = outZ * 0.25 - dirZ;
        aim.alongX = dirX * speed * 0.3;
        aim.alongZ = dirZ * speed * 0.3;
        splash.scatter(Matter.Water, 0.8 * amount, x, footing.y, z, aim, 0.4 * fast);
        // Wet tracks on dry ground have little of it left.
        if (kit.amount(amount * (0.2 + 0.35 * footing.wet))) {
            particles.spawn(splash.haze, x + random.spread(8), footing.y + 4, z + random.spread(8),
                outX * 26 + dirX * speed * 0.24, 30 + 30 * fast, outZ * 26 + dirZ * speed * 0.24, 1, -1, 0.7 + 0.4 * fast);
        }
        if (viewFrame.isSolid && fast > PLUMED && kit.amount(amount * PLUME)) {
            // It follows in the wake of the vehicle at first, then it is left to the wind.
            particles.spawn(splash.plume, x + random.spread(22), footing.y + random.range(14, 40), z + random.spread(22),
                dirX * speed * 0.42 + random.spread(30), 25 + 55 * fast, dirZ * speed * 0.42 + random.spread(30), (0.6 + 0.8 * fast) * random.range(0.8, 1.25));
        }
    }
    private wave(footing: Footing, ...wave: [x: number, z: number, dirX: number, dirZ: number, vx: number, vz: number, lifeScale: number]): void {
        if (footing.deep) {
            this.kit.crest(footing, ...wave);
        }
        else {
            this.splash.wave(footing, ...wave);
        }
    }
    private getDepth(footing: Footing, x: number, z: number): number {
        return footing.water ? OPEN_WATER : footing.puddle || (footing.onDeck || footing.snow ? 0 : this.kit.ctx.terrain.waterAt(x, z));
    }
    /** World units of water in this direction, as far as it matters for a wave. */
    private getRoom(footing: Footing, x: number, z: number, outX: number, outZ: number): number {
        let room = 0;
        while (room < WAVE * WAVE_LOOKS && footing.isWater(x + outX * (room + WAVE), z + outZ * (room + WAVE), footing.y)) {
            room += WAVE;
        }
        return room;
    }
}
/** The more blood there is in the water, the darker it is. */
export function getWaterRow(footing: Footing, depth: number): number {
    const { tones, blood, waterRow } = footing;
    const share = 1 - Math.exp((-2.4 * blood) / (0.12 + depth * 0.022));
    return share < 0.25 ? waterRow : share < 0.7 ? tones.pink : tones.bloody;
}
/** Distance of a track from the middle of the vehicle. */
function getGauge(side: number): number {
    return side * 0.78;
}
