import { AirForce, AircraftKind } from "./AirForce";
import type { Army } from "./Army";
import type { Effects } from "./Effects";
import { Flak } from "./Flak";
import { Howitzers } from "./Howitzers";
import { Infantry } from "./Infantry";
import { Shots } from "./Shots";
import { LaneId } from "./Stage";
import { Towers } from "./Towers";
import type { Side } from "./sprites/Vehicles";
import { Vehicles, type VehicleKind } from "./Vehicles";
import type { World } from "./World";
enum Phase {
    Calm = 0,
    Skirmish = 1,
    Assault = 2,
    Aftermath = 3
}
export interface Target {
    x: number;
    /** An enemy is there, not just his ground. */
    real: boolean;
    vehicle: boolean;
}
export interface BattlePlan {
    /** Extra weapon of each side. */
    readonly support: readonly [Support, Support];
}
export type Support = "tower" | "howitzer" | "both" | "none";
const SIDES: readonly Side[] = [0, 1];
/**
 * Keeps the fight going: decides who enters the field and when the big things happen. It alternates between
 * quiet minutes and assaults so that the picture never settles into one rhythm.
 */
export class Battle {
    readonly shots: Shots;
    readonly vehicles: Vehicles;
    readonly infantry: Infantry;
    readonly towers: Towers;
    readonly howitzers: Howitzers;
    readonly air: AirForce;
    private readonly flak: Flak;
    private phase = Phase.Skirmish;
    private phaseEnd = 0;
    private attacker: Side = 0;
    private supply = 0;
    private event = 4;
    private rumble = 1;
    private readonly targets: readonly Target[] = [{ x: 0, real: false, vehicle: false }, { x: 0, real: false, vehicle: false }];
    private nextTarget = 0;
    constructor(readonly world: World, readonly fx: Effects, readonly armies: readonly [Army, Army], private readonly plan: BattlePlan, light: number) {
        const { random, stage, detail } = world;
        this.shots = new Shots(this, 72);
        this.vehicles = new Vehicles(this, 14);
        this.infantry = new Infantry(this, detail < 0.5 ? 34 : 60);
        this.towers = new Towers(this);
        this.howitzers = new Howitzers(this);
        this.air = new AirForce(this, 5);
        this.flak = new Flak(world, fx);
        for (const side of SIDES) {
            const support = plan.support[side];
            if (support === "tower" || support === "both") {
                const x = random.range(58, 96);
                this.towers.build(side, side === 0 ? x : stage.width - x, light);
            }
            if (support === "howitzer" || support === "both") {
                this.howitzers.build(side, side === 0 ? 27 : stage.width - 27);
            }
        }
        this.attacker = random.chance(0.5) ? 0 : 1;
        this.begin(Phase.Skirmish);
        if (random.chance(0.22)) {
            this.air.place(AircraftKind.Airship, random.chance(0.5) ? 0 : 1, random.range(0.2, 0.7) * stage.width);
        }
    }
    get calm(): boolean {
        return this.phase === Phase.Calm;
    }
    private begin(phase: Phase): void {
        const { random, time } = this.world;
        this.phase = phase;
        this.phaseEnd = time + [random.range(9, 16), random.range(20, 32), random.range(18, 28), random.range(7, 11)][phase];
        if (phase === Phase.Assault) {
            this.attacker = random.chance(0.5) ? 0 : 1;
            this.infantry.order(this.attacker, true);
            this.howitzers.barrage(this.attacker, LaneId.Front, this.zone(this.attacker), 4, 46);
        }
        else if (phase === Phase.Aftermath) {
            this.infantry.order(this.attacker, false);
            for (const unit of this.vehicles.units) {
                if (unit.active && unit.dead < 0 && unit.side === this.attacker && random.chance(0.6)) {
                    unit.leaving = true;
                    unit.goal = unit.side === 0 ? -90 : this.world.stage.width + 90;
                }
            }
        }
    }
    /** Middle of the enemy's ground. */
    private zone(side: Side): number {
        const { random, stage } = this.world;
        const depth = random.range(0.1, 0.42) * stage.width;
        return side === 0 ? stage.width - depth : depth;
    }
    /** What a unit of `side` shoots at in a lane. The result is reused, read it at once. */
    findTarget(side: Side, lane: LaneId): Target {
        const { random, stage } = this.world;
        const target = this.targets[this.nextTarget];
        this.nextTarget ^= 1;
        let seen = 0;
        const { units } = this.vehicles;
        target.real = false;
        target.vehicle = false;
        for (let n = 0; n < units.length; n++) {
            const unit = units[n];
            if (unit.active && unit.dead < 0 && unit.side !== side && unit.lane === lane && unit.x > 6 && unit.x < stage.width - 6) {
                seen++;
                if (random.next() * seen < 1) {
                    target.x = unit.x;
                    target.real = true;
                    target.vehicle = true;
                }
            }
        }
        if (!target.real || random.chance(0.35)) {
            const x = this.infantry.findEnemy(side, lane);
            if (x !== undefined) {
                target.x = x;
                target.real = true;
                target.vehicle = false;
            }
        }
        if (!target.real) {
            target.x = this.zone(side);
        }
        return target;
    }
    blast(from: Side, lane: LaneId, x: number, size: number): void {
        this.vehicles.blast(from, lane, x, size);
        this.infantry.blast(lane, x, size);
    }
    update(dt: number): void {
        const { world, fx } = this;
        const { random, stage } = world;
        if (world.time > this.phaseEnd) {
            this.begin(this.phase === Phase.Calm ? Phase.Skirmish
                : this.phase === Phase.Skirmish ? (random.chance(0.7) ? Phase.Assault : Phase.Aftermath)
                    : this.phase === Phase.Assault ? Phase.Aftermath
                        : random.chance(0.45) ? Phase.Calm : Phase.Skirmish);
        }
        this.supply -= dt;
        if (this.supply <= 0) {
            this.supply = random.range(0.6, 1.3);
            this.reinforce(random.chance(0.5) ? 0 : 1);
        }
        this.event -= dt;
        if (this.event <= 0) {
            this.event = random.range(4, 8) * [1.5, 1, 0.65, 1.6][this.phase];
            this.stageEvent();
        }
        // Artillery behind the horizon never stops.
        this.rumble -= dt;
        if (this.rumble <= 0) {
            this.rumble = random.range(0.7, 3.4);
            const x = random.range(10, stage.width - 10);
            world.tell("farGun", LaneId.City, x);
            fx.lights.flash(LaneId.City, x, stage.horizon - random.range(2, 14), random.range(26, 58), random.range(0.35, 0.75), 0.4);
            if (random.chance(0.3)) {
                fx.explode(LaneId.City, x, stage.horizon - random.range(4, 16), random.range(0.9, 1.6));
            }
        }
        this.flak.update(dt);
        this.vehicles.update(dt);
        this.infantry.update(dt);
        this.towers.update(dt);
        this.howitzers.update(dt);
        this.air.update(dt);
        this.shots.update(dt);
    }
    /** Fills one gap in the ranks of a side. */
    private reinforce(side: Side): void {
        const { random, stage, detail } = this.world;
        if (this.phase === Phase.Aftermath) {
            return;
        }
        const pushing = this.phase === Phase.Assault && side === this.attacker;
        const gun = this.plan.support[side] === "howitzer" || this.plan.support[side] === "both";
        const tanks = this.phase === Phase.Calm ? 0 : pushing ? 2 : 1;
        const place = (column: number): number => (side === 0 ? column : stage.width - column);
        if (this.vehicles.count(side, LaneId.Front) < tanks) {
            const kind = random.pick<VehicleKind>(["medium", "medium", "heavy", "truck"]);
            const goal = this.vehicles.findPlace(side, LaneId.Front, gun ? 84 : 40, pushing ? 146 : 122, this.armies[side].vehicles[kind].width);
            if (goal !== undefined) {
                this.vehicles.spawn(side, LaneId.Front, kind, goal);
                return;
            }
        }
        const small = this.phase === Phase.Calm ? 1 : pushing ? 3 : 2;
        if (this.vehicles.count(side, LaneId.Back) < small && random.chance(0.5)) {
            const kind = random.chance(0.3) ? "smallHeavy" : "small";
            const goal = this.vehicles.findPlace(side, LaneId.Back, 20, pushing ? 150 : 120, this.armies[side].vehicles[kind].width);
            if (goal !== undefined) {
                this.vehicles.spawn(side, LaneId.Back, kind, goal);
                return;
            }
        }
        const men = Math.round((this.phase === Phase.Calm ? 3 : pushing ? 8 : 5) * (detail < 0.5 ? 0.6 : 1));
        if (this.infantry.count(side, LaneId.Front) < men - 1) {
            this.infantry.squad(side, LaneId.Front, random.int(2, 4), place(random.range(70, pushing ? 158 : 128)));
            return;
        }
        const distant = Math.round((this.phase === Phase.Calm ? 4 : pushing ? 12 : 8) * (detail < 0.5 ? 0.6 : 1));
        if (this.infantry.count(side, LaneId.Back) < distant - 2) {
            this.infantry.squad(side, LaneId.Back, random.int(3, 6), place(random.range(50, pushing ? 165 : 138)));
        }
    }
    private stageEvent(): void {
        const { random } = this.world;
        const { air } = this;
        const side: Side = this.phase === Phase.Assault && random.chance(0.7) ? this.attacker : random.chance(0.5) ? 0 : 1;
        const roll = random.next();
        if (this.phase === Phase.Calm || this.phase === Phase.Aftermath) {
            if (roll < 0.35 && !air.has(AircraftKind.Patrol)) {
                air.launch(AircraftKind.Patrol, side);
            }
            else if (roll < 0.45 && !air.has(AircraftKind.Airship)) {
                air.launch(AircraftKind.Airship, side);
            }
            else if (roll < 0.8 && !air.has(AircraftKind.Transport)) {
                air.launch(AircraftKind.Transport, side);
            }
            else {
                this.howitzers.barrage(side, LaneId.Back, this.zone(side), 2, 30);
            }
            return;
        }
        if (roll < 0.3 && !air.has(AircraftKind.Gunship)) {
            air.launch(AircraftKind.Gunship, side);
        }
        else if (roll < 0.48 && !air.has(AircraftKind.Jet)) {
            air.launch(AircraftKind.Jet, side);
            if (random.chance(0.6)) {
                air.launch(AircraftKind.Jet, side, random.range(38, 56));
            }
        }
        else if (roll < 0.62 && this.towers.size > 0) {
            this.towers.hurry(side);
        }
        else if (roll < 0.74 && !air.has(AircraftKind.Transport)) {
            air.launch(AircraftKind.Transport, side);
        }
        else {
            const lane = random.chance(0.6) ? LaneId.Front : LaneId.Back;
            this.howitzers.barrage(side, lane, this.zone(side), random.int(2, 5), 40);
        }
    }
    /** Fire mission at a point chosen by the viewer. */
    strike(x: number): void {
        const { world } = this;
        const side: Side = x < world.stage.width / 2 ? 1 : 0;
        world.tell("battery", LaneId.City, side === 0 ? 0 : world.stage.width);
        this.howitzers.barrage(side, LaneId.Front, x, 3, 16);
        this.howitzers.barrage(side, LaneId.Back, x, 1, 22);
    }
    draw(lane: LaneId, dt: number): void {
        if (lane === LaneId.Back) {
            this.towers.draw();
        }
        else if (lane === LaneId.Front) {
            this.howitzers.draw();
        }
        this.vehicles.draw(lane, dt);
        this.fx.debris.draw(lane);
        this.infantry.draw(lane);
        this.shots.draw(lane);
    }
}
