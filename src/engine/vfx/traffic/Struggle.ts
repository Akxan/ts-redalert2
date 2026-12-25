import { Surface } from "../core/GroundModel";
import type { Footing } from "./Footing";
import type { Mover } from "./Mover";
import { Smear } from "./Soles";
import { FRESH_BLOOD } from "./splash/underfoot";
import { getWaterRow } from "./splash/HullSplash";
import { Matter } from "./splash/Landings";
import type { Aim } from "./splash/SplashKit";
import type { Splashes } from "./splash/Splashes";
import { surfacing } from "./splash/splashPhysics";
import { Puff, type TrafficKit } from "./TrafficKit";
/** Seconds between two throws of a track that spins. */
const THROW_SECONDS = 1 / 30;
/** Slip from which a track throws more than one that rolls. */
const SPINNING = 0.12;
/** Strain from which tracks tear up a slope without spinning, and what counts as its spin then. */
const LABOURING = 0.35;
const TEARING = 0.3;
/** With more units than this in trouble each of them throws less. */
const QUIET_CROWD = 4;
/** Crumbs roll as long as wrecks and remains leave this share of the room for them. */
const CRUMB_ROOM = 0.25;
/** Share of what sticks to a track that is left after one throw. */
const STICKING = 0.94;
/** Share of the thrown snow that is powder. */
const POWDERY = 0.3;
/** Wetter ground than this raises no dust. */
const WET = 0.35;
const FAST = 700;
/** World units around the middle of a hull where the edge below it may give way. */
const EDGE_REACH = 130;
/** World units by which a hull that comes down on the bottom pushes the water away. */
const DIVE = 6;
/** Seconds between two marks of a track that digs itself in, and between two kicks of a foot that slips. */
const DIG_SECONDS = 0.07;
const KICK_SECONDS = 0.09;
const SIDES = [-1, 1];
/** What tracks and wheels do to the ground when they have to fight for every step: they spin, slide, break off edges and hit the bottom. */
export class Struggle {
    private readonly aim: Aim = { outX: 0, outZ: 0, alongX: 0, alongZ: 0 };
    private share = 1;
    constructor(private kit: TrafficKit, private splashes: Splashes) { }
    /** Call once per frame before the updates, with everybody who gets one. */
    begin(movers: readonly Mover[]): void {
        let struggling = 0;
        for (const { traction } of movers) {
            struggling += Math.abs(traction.slip) > SPINNING || traction.strain > LABOURING ? 1 : 0;
        }
        this.share = Math.min(1, QUIET_CROWD / Math.max(1, struggling));
    }
    update(mover: Mover): void {
        const { traction, clock } = mover;
        if (traction.edge > 0) {
            this.breakEdge(mover, traction.edge);
        }
        if (traction.impact > 0) {
            this.hitBottom(mover, traction.impact);
        }
        if (traction.bite > 0.25) {
            const { x, y, z } = mover;
            this.splashes.jolt(mover, this.kit.footing.read(x, y, z), x, z, "grip", traction.bite);
        }
        const isLocked = traction.slip < -SPINNING;
        if (!isLocked && traction.slip < SPINNING && traction.strain < LABOURING) {
            return;
        }
        for (let mark = clock.first(THROW_SECONDS); mark <= clock.last(THROW_SECONDS); mark++) {
            for (const side of SIDES) {
                if (isLocked) {
                    this.pushAhead(mover, side);
                }
                else {
                    this.throwBack(mover, side);
                }
            }
        }
        for (let mark = clock.first(DIG_SECONDS); mark <= clock.last(DIG_SECONDS); mark++) {
            this.digIn(mover);
        }
    }
    /** A foot gives way and kicks loose what lies below it. */
    stumble(mover: Mover): void {
        const { traction: { slip }, clock, dirX, dirZ, unit: { profile } } = mover;
        if (Math.abs(slip) < SPINNING) {
            return;
        }
        const { kit, aim } = this;
        const way = slip > 0 ? -120 : 90;
        for (let mark = clock.first(KICK_SECONDS); mark <= clock.last(KICK_SECONDS); mark++) {
            const x = mover.x + kit.ctx.random.spread(profile.side);
            const z = mover.z + kit.ctx.random.spread(profile.side);
            const footing = kit.footing.read(x, mover.y, z);
            if (footing.flooded) {
                aim.outX = -dirX;
                aim.outZ = -dirZ;
                aim.alongX = aim.alongZ = 0;
                kit.splash.scatter(Matter.Water, 1.5, x, footing.y, z, aim, 0.4, getWaterRow(footing, footing.puddle));
                continue;
            }
            kit.clods(kit.amount(1.3 * this.share), footing, x, z, dirX * way, dirZ * way, 150);
            if (kit.amount(0.5 * footing.dust * this.share)) {
                kit.puff(footing, Puff.Small, x, z, dirX * way * 0.5, dirZ * way * 0.5, 30);
            }
        }
    }
    /** A track that spins or tears at a slope throws what lies below it backwards and a little to the side. */
    private throwBack(mover: Mover, side: number): void {
        const { kit, aim } = this;
        const { splash, ctx: { random } } = kit;
        const { dirX, dirZ, vx, vz, traction, unit: { profile } } = mover;
        const own = traction.trackL + (traction.trackR - traction.trackL) * (side > 0 ? 1 : 0);
        const spin = Math.min(1.4, Math.max(0, own - mover.speed) / FAST + TEARING * traction.strain);
        if (spin < 0.08) {
            return;
        }
        const outX = -dirZ * side;
        const outZ = dirX * side;
        const x = mover.x + outX * profile.side * 0.72 - dirX * profile.rear * 0.8;
        const z = mover.z + outZ * profile.side * 0.72 - dirZ * profile.rear * 0.8;
        const footing = kit.footing.read(x, mover.y, z);
        const amount = this.share * spin * (0.45 + 0.65 * profile.heft);
        const force = (0.6 + 0.5 * spin) * (0.75 + 0.25 * profile.heft) * random.range(0.7, 1.2);
        const sway = random.spread(0.3);
        aim.outX = outX * (0.22 + sway) - dirX * 0.95;
        aim.outZ = outZ * (0.22 + sway) - dirZ * 0.95;
        aim.alongX = vx * 0.35;
        aim.alongZ = vz * 0.35;
        const { y } = footing;
        if (footing.flooded) {
            const row = getWaterRow(footing, footing.puddle);
            const share = surfacing(footing.puddle);
            splash.fling(Matter.Water, 7 * amount * share ** 2, x, y, z, aim, force * 1.15 * share, row);
            splash.boil(3 * amount * (1 - share), footing, x, z, aim.outX * 110, aim.outZ * 110, row);
            this.splashes.spatter(mover, x, z, aim.outX, aim.outZ, force * share, row);
            return;
        }
        this.shakeOff(mover, side > 0 ? 1 : 0, footing, x, z, amount, force);
        if (footing.blood > FRESH_BLOOD) {
            splash.fling(Matter.Blood, 4 * amount, x, y, z, aim, force, footing.wet > 0.35 ? footing.tones.bloody : -1);
            if (kit.fine) {
                kit.lumps(kit.amount(0.6 * amount), footing, x, z, aim.outX * 260 * force, aim.outZ * 260 * force, 480 * force, kit.ctx.palette.row("blood"));
            }
        }
        if (footing.icy) {
            this.earth(footing, 1.3 * amount, x, z, force * 0.7);
            return;
        }
        if (footing.snow) {
            if (footing.slush) {
                splash.fling(Matter.Slush, 5 * amount, x, y, z, aim, force);
                return;
            }
            this.cloud(footing, 1.6 * amount, x, z, spin);
            this.snow(9 * amount, x, y, z, force);
            this.earth(footing, 2.2 * amount, x, z, force);
            return;
        }
        if (footing.mud > 0.15) {
            splash.fling(Matter.Slush, 6 * amount * footing.mud, x, y, z, aim, force * 1.1, getMudRow(footing));
            this.splashes.spatter(mover, x, z, aim.outX, aim.outZ, force * footing.mud, getMudRow(footing));
            this.earth(footing, 4 * amount, x, z, force);
            return;
        }
        if (footing.wet > WET) {
            splash.scatter(Matter.Water, 4 * amount * footing.wet, x, y, z, aim, force, footing.waterRow);
        }
        else {
            this.cloud(footing, 2 * amount * Math.max(0.35, footing.dust), x, z, spin);
        }
        if (footing.surface !== Surface.Hard) {
            this.earth(footing, 8 * amount, x, z, force);
        }
    }
    /** What a track has brought along from the ground before flies off as soon as it spins. */
    private shakeOff({ soles }: Mover, side: number, footing: Footing, x: number, z: number, amount: number, force: number): void {
        const { kit, aim } = this;
        const { splash } = kit;
        const { y, waterRow } = footing;
        const water = soles.carries(Smear.Water, side);
        if (water) {
            splash.scatter(Matter.Water, 5 * amount * water, x, y, z, aim, force, waterRow);
        }
        const blood = soles.carries(Smear.Blood, side);
        if (blood) {
            splash.scatter(Matter.Blood, 4 * amount * blood, x, y, z, aim, force);
        }
        const mud = footing.muddy ? 0 : soles.carries(Smear.Mud, side);
        if (mud) {
            splash.scatter(Matter.Slush, 4 * amount * mud, x, y, z, aim, force, footing.tones.spatter);
        }
        if (!footing.snow) {
            this.snow(32 * amount * soles.carries(Smear.Snow, side), x, y, z, force);
        }
        soles.shake(side, STICKING);
    }
    /** Pressed snow flies in pieces that trail powder. */
    private snow(count: number, x: number, y: number, z: number, force: number): void {
        const { kit, aim } = this;
        const { splash, ctx: { random, particles } } = kit;
        for (let i = kit.amount(count); i > 0; i--) {
            const speed = random.range(110, 360) * force;
            const type = random.chance(POWDERY) ? splash.flurry : splash.slab;
            particles.spawn(type, x + random.spread(14), y + 8, z + random.spread(14),
                aim.outX * speed + aim.alongX + random.spread(40), random.range(180, 520) * force, aim.outZ * speed + aim.alongZ + random.spread(40));
        }
    }
    private cloud(footing: Footing, count: number, x: number, z: number, spin: number): void {
        const { kit, aim } = this;
        for (let i = kit.amount(count); i > 0; i--) {
            const speed = kit.ctx.random.range(90, 230) * (0.5 + 0.5 * spin);
            kit.puff(footing, Puff.Big, x, z, aim.outX * speed + aim.alongX, aim.outZ * speed + aim.alongZ, 60 + 70 * spin);
        }
    }
    private earth(footing: Footing, count: number, x: number, z: number, force: number): void {
        const { kit, aim } = this;
        const speed = 330 * force;
        const vx = aim.outX * speed + aim.alongX;
        const vz = aim.outZ * speed + aim.alongZ;
        kit.clods(kit.amount(count), footing, x, z, vx, vz, 600 * force);
        if (kit.fine) {
            kit.lumps(kit.amount(count * 0.3), footing, x, z, vx * 0.9, vz * 0.9, 560 * force);
        }
    }
    /** Locked tracks push the ground in front of them. */
    private pushAhead(mover: Mover, side: number): void {
        const { kit } = this;
        const { dirX, dirZ, vx, vz, speed, unit: { profile } } = mover;
        const x = mover.x - dirZ * side * profile.side * 0.72 + dirX * profile.front * 0.85;
        const z = mover.z + dirX * side * profile.side * 0.72 + dirZ * profile.front * 0.85;
        const footing = kit.footing.read(x, mover.y, z);
        if (footing.flooded) {
            return;
        }
        const amount = this.share * Math.min(1.3, speed / FAST) * (0.4 + 0.6 * profile.heft);
        kit.clods(kit.amount(2 * amount), footing, x, z, vx * 1.1, vz * 1.1, 110);
        for (let i = kit.amount(0.6 * amount * footing.dust); i > 0; i--) {
            kit.puff(footing, Puff.Usual, x, z, vx * 0.5, vz * 0.5, 50);
        }
    }
    private digIn(mover: Mover): void {
        const { kit } = this;
        const { dirX, dirZ, traction, unit: { profile } } = mover;
        const depth = 1 + 1.6 * Math.abs(traction.slip);
        for (const side of SIDES) {
            const x = mover.x - dirZ * side * profile.side * 0.72 - dirX * profile.rear * 0.4;
            const z = mover.z + dirX * side * profile.side * 0.72 - dirZ * profile.rear * 0.4;
            const pressure = kit.footing.pressureAt(x, z, mover.y);
            if (pressure) {
                kit.ctx.terrain.press(x, z, dirX, dirZ, profile.rear * 0.35, profile.side * 0.27, depth * pressure * (0.6 + 0.6 * profile.heft));
            }
        }
    }
    /** The rim gives way below the tracks when the hull tips over it: on the way in it goes down with it, on the way out it rolls back. */
    private breakEdge(mover: Mover, force: number): void {
        const { kit } = this;
        const { random, bodies, quality, terrain } = kit.ctx;
        const { dirX, dirZ, vx, vz, traction, unit: { profile } } = mover;
        const amount = this.share * force * (0.4 + 0.6 * profile.heft);
        const isLeaving = traction.bed.slope > 0;
        const along = isLeaving ? -profile.rear * 0.85 : profile.front * 0.35;
        const pushX = isLeaving ? -dirX * 130 : vx * 0.7;
        const pushZ = isLeaving ? -dirZ * 130 : vz * 0.7;
        terrain.burden(mover.x, mover.z, EDGE_REACH, Math.min(1, force * (0.3 + 0.7 * profile.heft)));
        for (const side of SIDES) {
            const x = mover.x - dirZ * side * profile.side * 0.72 + dirX * along;
            const z = mover.z + dirX * side * profile.side * 0.72 + dirZ * along;
            const footing = kit.footing.read(x, mover.y, z);
            if (!footing.flooded) {
                kit.clods(kit.amount(6 * amount), footing, x, z, pushX + random.spread(60), pushZ + random.spread(60), 130);
                if (kit.fine && footing.surface !== Surface.Hard && bodies.count < quality.maxBodies * CRUMB_ROOM) {
                    kit.crumble(kit.amount(4 * amount), footing, x, z, pushX, pushZ);
                }
                for (let i = kit.amount(3 * amount * Math.max(0.25, footing.dust)); i > 0; i--) {
                    kit.puff(footing, Puff.Big, x, z, pushX * 0.4 - dirZ * side * 60, pushZ * 0.4 + dirX * side * 60, 60);
                }
            }
            if (side > 0) {
                this.splashes.jolt(mover, footing, x, z, "edge", force);
            }
        }
    }
    /** The nose comes down on the bottom or hits the wall on the other side. */
    private hitBottom(mover: Mover, force: number): void {
        const { kit, aim } = this;
        const { splash, ctx: { random, terrain } } = kit;
        const { dirX, dirZ, vx, vz, unit: { profile } } = mover;
        const amount = this.share * force * (0.4 + 0.6 * profile.heft);
        for (const side of SIDES) {
            const outX = -dirZ * side;
            const outZ = dirX * side;
            const x = mover.x + outX * profile.side * 0.6 + dirX * profile.front * 0.8;
            const z = mover.z + outZ * profile.side * 0.6 + dirZ * profile.front * 0.8;
            const footing = kit.footing.read(x, mover.y, z);
            aim.outX = outX * 0.75 + dirX * 0.66;
            aim.outZ = outZ * 0.75 + dirZ * 0.66;
            aim.alongX = vx * 0.3;
            aim.alongZ = vz * 0.3;
            if (footing.flooded) {
                const row = getWaterRow(footing, footing.puddle);
                const share = surfacing(footing.puddle);
                splash.fling(Matter.Water, 26 * amount * share, x, footing.y, z, aim, (0.65 + 0.65 * force) * share, row);
                terrain.wade(x, z, profile.side, DIVE * force);
            }
            else {
                kit.clods(kit.amount(11 * amount), footing, x, z, aim.outX * 190, aim.outZ * 190, 260);
                for (let i = kit.amount(4 * amount * Math.max(footing.dust, footing.snow ? 0.8 : 0)); i > 0; i--) {
                    const speed = random.range(80, 220);
                    kit.puff(footing, Puff.Big, x, z, aim.outX * speed, aim.outZ * speed, 70);
                }
                if (footing.mud > 0.15) {
                    splash.fling(Matter.Slush, 14 * amount * footing.mud, x, footing.y, z, aim, 0.5 + 0.5 * force, getMudRow(footing));
                }
            }
            if (side > 0) {
                this.splashes.jolt(mover, footing, x, z, "bottom", force);
            }
        }
    }
}
function getMudRow({ surface, row, tones }: Footing): number {
    return surface === Surface.Sand ? row : tones.spatter;
}
