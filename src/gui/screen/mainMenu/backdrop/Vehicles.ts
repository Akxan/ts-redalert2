import type { Battle } from "./Battle";
import { INK } from "./Palette";
import { Grit } from "./Particles";
import { ShotKind } from "./Shots";
import type { MachineKind, SceneSurvey } from "./SceneSurvey";
import { DISTANCES, LaneId } from "./Stage";
import { PuffKind } from "./sprites/PuffArt";
import type { Side, VehicleArt } from "./sprites/Vehicles";
export type VehicleKind = "medium" | "heavy" | "truck" | "small" | "smallHeavy";
export interface Vehicle {
    active: boolean;
    side: Side;
    direction: 1 | -1;
    lane: LaneId;
    kind: VehicleKind;
    art: VehicleArt | undefined;
    x: number;
    speed: number;
    goal: number;
    /** Distance driven, moves the tracks. */
    way: number;
    health: number;
    reload: number;
    /** Rockets that are still on the rack. */
    salvo: number;
    recoil: number;
    /** Seconds until the empty case drops out, 0 = none. */
    case: number;
    leaving: boolean;
    /** Seconds since it was destroyed, -1 = intact. */
    dead: number;
    linger: number;
    seed: number;
}
const CRUISE: Record<VehicleKind, number> = { medium: 21, heavy: 14, truck: 25, small: 10, smallHeavy: 8 };
const HEALTH: Record<VehicleKind, number> = { medium: 3, heavy: 5, truck: 2, small: 2, smallHeavy: 3 };
const RACK = 6;
const ENGINES: Record<VehicleKind, MachineKind> = { medium: "tank", heavy: "heavyTank", truck: "truck", small: "tank", smallHeavy: "heavyTank" };
/** A wreck burns until this many seconds before it is gone. */
const BURNT_OUT = 4;
/** The fires of a distant wreck and of one on the front line that still flares or burns down. */
const FIRE_SIZES = { back: 0.4, high: 1, low: 0.5 } as const;
/** Seconds before its end from which on a wreck only burns low. */
const LOW_FIRE = 9;
/** Tanks and rocket trucks: drive, aim, recoil, burn out. */
export class Vehicles {
    readonly units: Vehicle[];
    constructor(private readonly battle: Battle, capacity: number) {
        this.units = Array.from({ length: capacity }, () => ({
            active: false, side: 0 as Side, direction: 1 as 1 | -1, lane: LaneId.Front, kind: "medium" as VehicleKind, art: undefined, x: 0, speed: 0, goal: 0, way: 0,
            health: 0, reload: 0, salvo: 0, recoil: 0, case: 0, leaving: false, dead: -1, linger: 0, seed: 0,
        }));
    }
    clear(): void {
        this.units.forEach((unit) => {
            unit.active = false;
        });
    }
    spawn(side: Side, lane: LaneId, kind: VehicleKind, goal: number): Vehicle | undefined {
        const unit = this.units.find((candidate) => !candidate.active);
        if (!unit) {
            return undefined;
        }
        const { world, armies } = this.battle;
        const army = armies[side];
        const art = army.vehicles[kind];
        const edge = side === 0 ? -art.width / 2 - 26 : world.stage.width + art.width / 2 + 26;
        Object.assign(unit, {
            active: true, side, direction: army.direction, lane, kind, art, x: edge, speed: 0, goal, way: 0,
            health: HEALTH[kind], reload: world.random.range(0.3, 1.6), salvo: RACK, recoil: 0, case: 0, leaving: false, dead: -1, linger: 0,
            seed: world.random.int(0, 255),
        });
        return unit;
    }
    count(side: Side, lane: LaneId): number {
        let sum = 0;
        for (let n = 0; n < this.units.length; n++) {
            const unit = this.units[n];
            sum += unit.active && unit.dead < 0 && !unit.leaving && unit.side === side && unit.lane === lane ? 1 : 0;
        }
        return sum;
    }
    /**
     * A stopping place in the own half that no other vehicle or wreck needs, or undefined when the lane is full.
     * Columns are counted from the edge of the side.
     */
    findPlace(side: Side, lane: LaneId, from: number, to: number, width: number): number | undefined {
        const { random, stage } = this.battle.world;
        const step = lane === LaneId.Front ? 7 : 4;
        const steps = Math.floor((to - from) / step) + 1;
        const start = random.int(0, steps - 1);
        for (let i = 0; i < steps; i++) {
            const column = from + ((start + i) % steps) * step;
            const x = side === 0 ? column : stage.width - column;
            const free = this.units.every((unit) => !unit.active || unit.lane !== lane || !unit.art ||
                Math.abs((unit.dead >= 0 ? unit.x : unit.goal) - x) > (unit.art.width + width) * 0.48);
            if (free) {
                return x;
            }
        }
        return undefined;
    }
    /** Lets old wrecks go when they start to fill the field. */
    private clearWrecks(lane: LaneId): void {
        let oldest: Vehicle | undefined;
        let sum = 0;
        for (let n = 0; n < this.units.length; n++) {
            const unit = this.units[n];
            if (unit.active && unit.lane === lane && unit.dead >= 0) {
                sum++;
                if (!oldest || unit.linger - unit.dead < oldest.linger - oldest.dead) {
                    oldest = unit;
                }
            }
        }
        if (sum > 2 && oldest) {
            oldest.linger = Math.min(oldest.linger, oldest.dead + 1.6);
        }
    }
    /** True when a shot that flies from x0 to x1 meets an enemy vehicle. */
    blocks(from: Side, lane: LaneId, x0: number, x1: number, y: number): boolean {
        const ground = this.battle.world.stage.lanes[lane].ground;
        for (let n = 0; n < this.units.length; n++) {
            const unit = this.units[n];
            if (!unit.active || unit.dead >= 0 || unit.side === from || unit.lane !== lane || !unit.art) {
                continue;
            }
            const reach = unit.art.width * 0.32;
            const side = unit.x + unit.direction * reach;
            if ((x0 - side) * (x1 - side) <= 0 && y > ground - unit.art.height * 1.35 && y < ground + 2) {
                return true;
            }
        }
        return false;
    }
    /** Damage from an explosion. */
    blast(from: Side, lane: LaneId, x: number, size: number): void {
        for (let n = 0; n < this.units.length; n++) {
            const unit = this.units[n];
            if (unit.active && unit.dead < 0 && unit.lane === lane && unit.art && unit.side !== from &&
                Math.abs(unit.x - x) < unit.art.width * 0.5 + 5 * size) {
                this.hurt(unit, size >= 1.3 ? 3 : size >= 0.8 ? 1.4 : 0.3);
            }
        }
    }
    hurt(unit: Vehicle, damage: number): void {
        const { fx, world } = this.battle;
        if (unit.dead >= 0 || !unit.art) {
            return;
        }
        unit.health -= damage;
        const ground = world.stage.lanes[unit.lane].ground;
        fx.particles.burst(Grit.Chip, unit.lane, unit.x + unit.direction * unit.art.width * 0.3, ground - unit.art.height * 0.7, 5, -Math.PI / 2 + unit.direction * 0.5, 0.9, 40, 120, 0.9, ground);
        if (unit.health <= 0) {
            this.destroy(unit, unit.art);
        }
    }
    private destroy(unit: Vehicle, art: VehicleArt): void {
        const { fx, world } = this.battle;
        const { random, stage } = world;
        const { ground } = stage.lanes[unit.lane];
        const big = unit.lane === LaneId.Front;
        const y = ground - art.height * 0.6;
        this.clearWrecks(unit.lane);
        unit.dead = 0;
        unit.linger = random.range(17, 27);
        unit.speed = 0;
        fx.explode(unit.lane, unit.x, y, big ? 2 : 1.7, ground);
        const parts = art.parts.length;
        for (let i = 0; i < parts; i++) {
            const heavy = i >= parts - (art.barrel ? 2 : 1);
            const speed = heavy ? random.range(26, 60) : random.range(40, 130);
            const angle = -Math.PI / 2 + random.range(-0.85, 0.85);
            const lift = big ? 1 : 0.55;
            fx.debris.throw(art.parts[i], unit.lane, unit.x + random.range(-8, 8), y - 4, Math.cos(angle) * speed * lift, (Math.sin(angle) * speed - (heavy ? 105 : 45)) * lift, ground + random.int(-1, 4), heavy || random.chance(0.4));
        }
        this.battle.infantry.panic(unit.lane, unit.x);
    }
    update(dt: number): void {
        const { world, fx } = this.battle;
        const { random, stage } = world;
        for (let n = 0; n < this.units.length; n++) {
            const unit = this.units[n];
            const { art } = unit;
            if (!unit.active || !art) {
                continue;
            }
            unit.recoil = Math.max(0, unit.recoil - dt * 3.4);
            if (unit.dead >= 0) {
                unit.dead += dt;
                if (unit.dead > unit.linger) {
                    unit.active = false;
                }
                continue;
            }
            const lane = stage.lanes[unit.lane];
            const away = unit.goal - unit.x;
            const target = Math.abs(away) < 1.5 ? 0 : Math.sign(away) * CRUISE[unit.kind] * Math.min(1, Math.abs(away) / 9 + 0.25);
            unit.speed += Math.max(-26 * dt, Math.min(26 * dt, target - unit.speed));
            unit.x += unit.speed * dt;
            unit.way += unit.speed * unit.direction * dt;
            if (unit.leaving && (unit.x < -art.width || unit.x > stage.width + art.width)) {
                unit.active = false;
                continue;
            }
            const moving = Math.abs(unit.speed);
            const rear = unit.x - unit.direction * art.width * 0.46;
            if (moving > 4 && random.next() < moving * 0.32 * dt * world.detail) {
                fx.puffs.add(fx.groundDust(), unit.lane, unit.x - Math.sign(unit.speed) * art.width * random.range(0.2, 0.5), lane.ground, -unit.speed * 0.3, random.range(-9, -3), 1, unit.lane === LaneId.Front ? random.range(2.5, 4.5) : 2, random.range(0.5, 1));
            }
            // Exhaust, and black smoke once the engine is hit.
            const hit = unit.health <= HEALTH[unit.kind] * 0.5;
            if (random.next() < (hit ? 5 : moving > 4 ? 2.6 : 0.8) * dt * world.detail) {
                fx.puffs.add(hit ? PuffKind.Soot : PuffKind.Smoke, unit.lane, rear, lane.ground - art.height * 0.8, -unit.direction * 5, -random.range(6, 14), 1, (unit.lane === LaneId.Front ? 1 : 0.5) * (hit ? 5 : 3), hit ? 1.8 : 0.8);
            }
            if (unit.case > 0 && (unit.case -= dt) <= 0) {
                fx.particles.burst(Grit.Casing, unit.lane, unit.x - unit.direction * 6, lane.ground - art.height - 5, 1, -Math.PI / 2 - unit.direction * 0.6, 0.2, 38, 60, 5, lane.ground + 1, 2);
            }
            this.fight(unit, art, dt);
        }
    }
    private fight(unit: Vehicle, art: VehicleArt, dt: number): void {
        const { battle } = this;
        const { random, stage } = battle.world;
        unit.reload -= dt;
        const inside = unit.x > -10 && unit.x < stage.width + 10;
        if (unit.reload > 0 || !inside || Math.abs(unit.speed) > 9) {
            return;
        }
        const { ground } = stage.lanes[unit.lane];
        const x = unit.x + unit.direction * (art.muzzle[0] - art.width / 2);
        const y = ground - art.height + art.muzzle[1] + 1;
        const front = unit.lane === LaneId.Front;
        const target = battle.findTarget(unit.side, unit.lane);
        if (unit.kind === "truck") {
            if (unit.salvo === RACK) {
                battle.world.tell("salvo", unit.lane, x);
            }
            const tx = target.x + random.range(-26, 26);
            const seconds = Math.abs(tx - x) / 170;
            battle.shots.fire(ShotKind.Rocket, unit.side, unit.lane, x, y, unit.direction * 170, -(62 * seconds) / 2 + (ground - y) / Math.max(0.3, seconds), ground + random.int(0, 3), 0.75);
            battle.fx.lights.flash(unit.lane, x, y, 40, 0.8, 0.15);
            battle.fx.puffs.add(PuffKind.Smoke, unit.lane, unit.x - unit.direction * 24, y + 10, -unit.direction * 40, 2, 2, 6, 1);
            unit.salvo--;
            unit.reload = unit.salvo > 0 ? 0.16 : random.range(6, 9);
            if (unit.salvo <= 0) {
                unit.salvo = RACK;
            }
            return;
        }
        const miss = random.chance(target.vehicle ? 0.45 : 0.8);
        const tx = target.x + (miss ? random.range(-30, 30) : -unit.direction * 14);
        const ty = target.vehicle && !miss ? ground - (front ? 11 : 5) : ground + random.int(-1, 4);
        battle.shots.aim(ShotKind.Shell, unit.side, unit.lane, x, y, tx, ty, front ? 420 : 240, ground + (miss ? random.int(0, 4) : 0), front ? 1 : 0.9);
        battle.fx.cannon(unit.lane, x, y, unit.direction, front);
        unit.recoil = 1;
        unit.case = 0.3;
        unit.reload = random.range(2, 3.8) * (unit.kind === "heavy" ? 0.8 : 1);
        if (unit.kind === "heavy" && random.chance(0.6)) {
            unit.reload = 0.22;
        }
    }
    survey(out: SceneSurvey): void {
        const { world } = this.battle;
        for (let n = 0; n < this.units.length; n++) {
            const unit = this.units[n];
            if (!unit.active) {
                continue;
            }
            const column = world.toSide(unit.x, unit.lane);
            if (unit.dead < 0) {
                out.addMachine(ENGINES[unit.kind], n, column, DISTANCES[unit.lane], 0, (unit.speed / world.stage.width) * 2);
            }
            else if (unit.linger - unit.dead > BURNT_OUT) {
                out.addFire(unit.lane, column, unit.lane !== LaneId.Front ? FIRE_SIZES.back : unit.linger - unit.dead > LOW_FIRE ? FIRE_SIZES.high : FIRE_SIZES.low);
            }
        }
    }
    draw(lane: LaneId, dt: number): void {
        const { world, fx } = this.battle;
        const { frame, stage } = world;
        const { ground, bank } = stage.lanes[lane];
        for (let n = 0; n < this.units.length; n++) {
            const unit = this.units[n];
            const { art } = unit;
            if (!unit.active || unit.lane !== lane || !art) {
                continue;
            }
            const flip = unit.direction < 0;
            const jolt = Math.sin(unit.x * 0.35 + unit.seed) > 0.82 && Math.abs(unit.speed) > 3 ? 1 : 0;
            const kick = unit.recoil > 0.72 ? -unit.direction : 0;
            const left = world.toScreen(unit.x - art.width / 2, lane) + kick;
            const top = ground - art.height + 1 - jolt;
            const inset = lane === LaneId.Front ? 5 : 2;
            frame.shadow(left + inset, ground + 1, art.width - inset * 2);
            if (lane === LaneId.Front) {
                frame.shadow(left + 1, ground, art.width - 2);
                frame.shadow(left + inset * 2, ground + 2, art.width - inset * 4);
            }
            if (unit.dead >= 0) {
                const gone = Math.max(0, (unit.dead - unit.linger + 1.6) / 1.6);
                if (gone > 0) {
                    frame.drawFading(art.wreck, left, top + 1, bank, flip, gone);
                }
                else {
                    frame.draw(art.wreck, left, top + 1, bank, flip);
                }
                const fire = unit.linger - unit.dead;
                if (fire > BURNT_OUT) {
                    fx.burn(lane, unit.x - unit.direction * art.width * 0.08, ground - art.height * 0.55, lane === LaneId.Front ? (fire > LOW_FIRE ? 2 : 1) : 0, dt, unit.seed);
                }
                continue;
            }
            const steps = art.hull.length;
            const phase = ((Math.floor(unit.way * (lane === LaneId.Front ? 0.8 : 0.5)) % steps) + steps) % steps;
            const back = Math.round(unit.recoil * unit.recoil * (lane === LaneId.Front ? 5 : 2));
            if (art.barrel) {
                const x = flip ? left + art.width - art.barrelAt[0] - art.barrel.width + back : left + art.barrelAt[0] - back;
                frame.draw(art.barrel, x, top + art.barrelAt[1], bank, flip);
            }
            frame.draw(art.hull[phase], left, top, bank, flip);
            if (art.turret) {
                const push = back > 3 ? 1 : 0;
                const x = flip ? left + art.width - art.turretAt[0] - art.turret.width + push : left + art.turretAt[0] - push;
                const y = top + art.turretAt[1];
                frame.draw(art.turret, x, y, bank, flip);
                if (unit.kind === "truck" && unit.salvo < RACK) {
                    // Spent tubes are black.
                    for (let tube = 0; tube < Math.min(3, Math.ceil((RACK - unit.salvo) / 2)); tube++) {
                        const tx = flip ? x + art.turret.width - 30 : x + 28;
                        for (let i = 0; i < 4; i++) {
                            frame.plot(tx + (i & 1), y + 1 + tube * 3 + (i >> 1), INK, bank);
                        }
                    }
                }
            }
            if (world.darkness > 0.55 && lane === LaneId.Front) {
                fx.lights.glow(lane, unit.x + unit.direction * (art.width * 0.5 + 11), ground - 7, 24, 0.34);
            }
        }
    }
}
