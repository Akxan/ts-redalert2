import type { Battle } from "./Battle";
import type { Bitmap } from "./Bitmap";
import { INK, SMOKE, SNOW, type Bank } from "./Palette";
import { Grit } from "./Particles";
import { ShotKind } from "./Shots";
import { LaneId } from "./Stage";
import { PuffKind } from "./sprites/PuffArt";
import type { SoldierArt } from "./sprites/Soldiers";
import type { Side } from "./sprites/Vehicles";
enum State {
    Run = 0,
    Fight = 1,
    Throw = 2,
    Reload = 3,
    /** Hit by a bullet. */
    Fall = 4,
    /** Thrown through the air by an explosion. */
    Fly = 5,
    Dead = 6,
    /** Struck by the coil tower. */
    Shock = 7,
    Ash = 8,
    /** Hanging under a parachute. */
    Drop = 9
}
interface Soldier {
    active: boolean;
    state: State;
    side: Side;
    direction: 1 | -1;
    lane: LaneId;
    art: SoldierArt | undefined;
    x: number;
    /** Ground row, a little different for everyone in a squad. */
    row: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    spin: number;
    goal: number;
    pose: 0 | 1 | 2;
    /** Seconds in the current state. */
    clock: number;
    /** Seconds until the next action. */
    wait: number;
    rounds: number;
    /** Rounds left before the magazine is empty. */
    magazine: number;
    /** Seconds until he runs again. */
    stay: number;
    leaving: boolean;
    variant: number;
}
const MAGAZINE = 16;
/** Share of his height a man shows and the risk of being hit, by pose: standing, kneeling, lying. */
const EXPOSED = [1, 0.75, 0.35] as const;
const RISK = [0.3, 0.17, 0.07] as const;
/** Squads that run, take cover, shoot, reload, throw grenades and die. */
export class Infantry {
    private readonly soldiers: Soldier[];
    constructor(private readonly battle: Battle, capacity: number) {
        this.soldiers = Array.from({ length: capacity }, () => ({
            active: false, state: State.Run, side: 0 as Side, direction: 1 as 1 | -1, lane: LaneId.Front, art: undefined, x: 0, row: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0,
            goal: 0, pose: 0 as 0 | 1 | 2, clock: 0, wait: 0, rounds: 0, magazine: MAGAZINE, stay: 0, leaving: false, variant: 0,
        }));
    }
    clear(): void {
        this.soldiers.forEach((soldier) => {
            soldier.active = false;
        });
    }
    private recruit(side: Side, lane: LaneId): Soldier | undefined {
        const { world, armies } = this.battle;
        const { random, stage } = world;
        // A corpse gives its place to the living when the pool is empty.
        const soldier = this.soldiers.find(isFree) ?? this.soldiers.find(isCorpse);
        if (!soldier) {
            return undefined;
        }
        const army = armies[side];
        soldier.active = true;
        soldier.state = State.Run;
        soldier.side = side;
        soldier.direction = army.direction;
        soldier.lane = lane;
        soldier.art = lane === LaneId.Front ? army.soldiers : army.small;
        soldier.row = stage.lanes[lane].ground + random.int(lane === LaneId.Front ? -3 : -2, lane === LaneId.Front ? 7 : 3);
        soldier.y = soldier.row;
        soldier.clock = random.next();
        soldier.wait = random.range(0.2, 1.2);
        soldier.rounds = 0;
        soldier.magazine = random.int(4, MAGAZINE);
        soldier.stay = random.range(7, 17);
        soldier.leaving = false;
        soldier.variant = random.int(0, 5);
        soldier.pose = 0;
        return soldier;
    }
    /** A squad that comes running from its own side. */
    squad(side: Side, lane: LaneId, size: number, goal: number): void {
        const { random, stage } = this.battle.world;
        const front = lane === LaneId.Front;
        for (let i = 0; i < size; i++) {
            const soldier = this.recruit(side, lane);
            if (!soldier) {
                return;
            }
            const gap = (front ? 13 : 7) * i + random.range(0, 7);
            soldier.x = side === 0 ? -24 - gap : stage.width + 24 + gap;
            soldier.goal = goal - soldier.direction * ((front ? 15 : 8) * i) + random.range(-5, 5);
        }
    }
    parachute(side: Side, lane: LaneId, x: number, y: number): void {
        const soldier = this.recruit(side, lane);
        if (soldier) {
            soldier.state = State.Drop;
            soldier.x = x;
            soldier.y = y;
            soldier.vy = 21;
            soldier.vx = this.battle.world.wind * 0.3;
        }
    }
    count(side: Side, lane: LaneId): number {
        let sum = 0;
        for (let n = 0; n < this.soldiers.length; n++) {
            const soldier = this.soldiers[n];
            sum += isAlive(soldier) && !soldier.leaving && soldier.side === side && soldier.lane === lane ? 1 : 0;
        }
        return sum;
    }
    /** Column of a living enemy inside the picture, or undefined. */
    findEnemy(of: Side, lane: LaneId): number | undefined {
        const { random, stage } = this.battle.world;
        let found: number | undefined;
        let seen = 0;
        for (let n = 0; n < this.soldiers.length; n++) {
            const soldier = this.soldiers[n];
            if (isAlive(soldier) && soldier.side !== of && soldier.lane === lane && soldier.x > 0 && soldier.x < stage.width) {
                seen++;
                if (random.next() * seen < 1) {
                    found = soldier.x;
                }
            }
        }
        return found;
    }
    /** Lets a bullet pass or finds the soldier it hits. */
    tryBullet(from: Side, lane: LaneId, x0: number, x1: number, y: number): boolean {
        const { random } = this.battle.world;
        for (let n = 0; n < this.soldiers.length; n++) {
            const soldier = this.soldiers[n];
            if (isAlive(soldier) && soldier.lane === lane && soldier.side !== from && soldier.art && (x0 - soldier.x) * (x1 - soldier.x) <= 0) {
                const height = soldier.state === State.Drop ? 14 : EXPOSED[soldier.pose] * soldier.art.height;
                if (y > soldier.y - height && y <= soldier.y + 3 && random.chance(RISK[soldier.pose])) {
                    this.shoot(soldier, x1 > x0 ? 1 : -1);
                    return true;
                }
            }
        }
        return false;
    }
    private shoot(soldier: Soldier, direction: number): void {
        const { world, fx } = this.battle;
        const { random } = world;
        const front = soldier.lane === LaneId.Front;
        if (world.gore) {
            fx.particles.burst(Grit.Blood, soldier.lane, soldier.x, soldier.y - (front ? 10 : 4), front ? 6 : 2, direction > 0 ? -0.5 : Math.PI + 0.5, 0.7, 25, 75, 1, soldier.row + 1);
        }
        if (soldier.state === State.Drop) {
            soldier.state = State.Fly;
            soldier.vy = 30;
            soldier.vx = 0;
            soldier.spin = 2;
            soldier.angle = 0;
            return;
        }
        soldier.state = State.Fall;
        soldier.clock = 0;
        soldier.vx = direction * (front ? 20 : 9);
        soldier.stay = random.range(12, 24);
        soldier.direction = direction > 0 ? -1 : 1;
    }
    /** Effect of an explosion on everyone nearby. */
    blast(lane: LaneId, x: number, size: number): void {
        const { world, fx, armies } = this.battle;
        const { random } = world;
        const scale = lane === LaneId.Front ? 1 : 0.6;
        const reach = (6 + 14 * size) * scale;
        for (let n = 0; n < this.soldiers.length; n++) {
            const soldier = this.soldiers[n];
            if (!soldier.active || soldier.lane !== lane || soldier.state === State.Fly || soldier.state === State.Ash || Math.abs(soldier.x - x) > reach) {
                continue;
            }
            const distance = Math.abs(soldier.x - x) / reach;
            if (soldier.state !== State.Dead && random.next() < distance * 0.55) {
                continue;
            }
            const away = soldier.x === x ? random.sign() : Math.sign(soldier.x - x);
            const push = (1.35 - distance) * scale;
            if (world.gore && lane === LaneId.Front && distance < 0.35 && size >= 0.9) {
                for (const gib of armies[soldier.side].gibs) {
                    fx.debris.throw(gib, lane, soldier.x, soldier.row - 8, away * random.range(5, 60) + random.range(-30, 30), -random.range(70, 150), soldier.row, false);
                }
                fx.particles.burst(Grit.Blood, lane, soldier.x, soldier.row - 7, 14, -Math.PI / 2, 1.3, 30, 120, 1.6, soldier.row + 1);
                soldier.active = false;
                continue;
            }
            soldier.state = State.Fly;
            soldier.clock = 0;
            soldier.y = soldier.row - 2;
            soldier.vx = away * random.range(18, 62) * push;
            soldier.vy = -random.range(75, 135) * push;
            soldier.spin = away * random.range(4, 11);
            soldier.angle = 0;
            soldier.stay = random.range(12, 24);
        }
    }
    /** The coil tower turns people into ash. */
    shock(from: Side, lane: LaneId, x: number, reach: number): void {
        for (let n = 0; n < this.soldiers.length; n++) {
            const soldier = this.soldiers[n];
            if (isAlive(soldier) && soldier.lane === lane && soldier.side !== from && soldier.state !== State.Drop && Math.abs(soldier.x - x) < reach) {
                soldier.state = State.Shock;
                soldier.clock = 0;
            }
        }
    }
    /** People close to a burning tank throw themselves to the ground. */
    panic(lane: LaneId, x: number): void {
        for (let n = 0; n < this.soldiers.length; n++) {
            const soldier = this.soldiers[n];
            if (soldier.active && soldier.lane === lane && soldier.state === State.Fight && Math.abs(soldier.x - x) < 70) {
                soldier.pose = 2;
                soldier.wait = 1;
            }
        }
    }
    /** Sends everybody forward or home. */
    order(side: Side, charge: boolean): void {
        const { random, stage } = this.battle.world;
        for (let n = 0; n < this.soldiers.length; n++) {
            const soldier = this.soldiers[n];
            if (isAlive(soldier) && soldier.side === side && soldier.state !== State.Drop && random.chance(0.7)) {
                soldier.leaving = !charge;
                soldier.goal = charge ? soldier.x + soldier.direction * random.range(28, 70) : side === 0 ? -50 : stage.width + 50;
                if (soldier.state !== State.Throw) {
                    soldier.state = State.Run;
                }
            }
        }
    }
    update(dt: number): void {
        const { fx, world } = this.battle;
        const { random, stage } = world;
        for (let n = 0; n < this.soldiers.length; n++) {
            const soldier = this.soldiers[n];
            if (!soldier.active) {
                continue;
            }
            soldier.clock += dt;
            const front = soldier.lane === LaneId.Front;
            switch (soldier.state) {
                case State.Run: {
                    const away = soldier.goal - soldier.x;
                    const heading = Math.sign(away);
                    if (Math.abs(away) < 1.5) {
                        if (soldier.leaving) {
                            soldier.active = false;
                            break;
                        }
                        soldier.state = State.Fight;
                        soldier.direction = this.battle.armies[soldier.side].direction;
                        soldier.pose = random.pick([0, 1, 1, 2] as const);
                        soldier.wait = random.range(0.2, 0.9);
                        soldier.stay = random.range(6, 15);
                        break;
                    }
                    soldier.direction = heading > 0 ? 1 : -1;
                    soldier.x += heading * (front ? 29 : 14) * dt;
                    // Shoots from the hip now and then.
                    if (!soldier.leaving && random.next() < 0.22 * dt) {
                        this.battle.world.tell("rifle", soldier.lane, soldier.x, 1);
                        this.fire(soldier, 0.09);
                    }
                    break;
                }
                case State.Fight:
                    this.fight(soldier, dt);
                    break;
                case State.Reload:
                    if (soldier.clock > 1.15) {
                        soldier.state = State.Fight;
                        soldier.magazine = MAGAZINE;
                        soldier.wait = random.range(0.1, 0.5);
                    }
                    break;
                case State.Throw:
                    if (soldier.clock > 0.34 && soldier.rounds > 0) {
                        soldier.rounds = 0;
                        const reach = random.range(60, 105) * (front ? 1 : 0.55);
                        this.battle.shots.fire(ShotKind.Grenade, soldier.side, soldier.lane, soldier.x + soldier.direction * 3, soldier.y - (front ? 14 : 6), soldier.direction * reach, front ? -92 : -62, soldier.row + 1, front ? 0.62 : 0.6);
                    }
                    if (soldier.clock > 0.7) {
                        soldier.state = State.Fight;
                        soldier.wait = random.range(0.6, 1.4);
                    }
                    break;
                case State.Fall:
                    soldier.x += soldier.vx * dt;
                    soldier.vx *= 1 - 3 * dt;
                    if (soldier.clock > 0.42) {
                        soldier.state = State.Dead;
                        soldier.clock = 0;
                        fx.puffs.add(fx.groundDust(), soldier.lane, soldier.x, soldier.row, 0, -4, 1, front ? 3.4 : 1.6, 0.6);
                    }
                    break;
                case State.Fly:
                    soldier.vy += 190 * dt;
                    soldier.x += soldier.vx * dt;
                    soldier.y += soldier.vy * dt;
                    soldier.angle += soldier.spin * dt;
                    if (soldier.y >= soldier.row && soldier.vy > 0) {
                        soldier.y = soldier.row;
                        if (soldier.vy > 85) {
                            soldier.vy *= -0.25;
                            soldier.vx *= 0.5;
                        }
                        else {
                            soldier.state = State.Dead;
                            soldier.clock = 0;
                        }
                    }
                    break;
                case State.Drop:
                    soldier.y += soldier.vy * dt;
                    soldier.x += (world.wind * 0.35 + Math.sin(world.time * 1.4 + soldier.variant) * 4) * dt;
                    if (soldier.y >= soldier.row) {
                        soldier.y = soldier.row;
                        soldier.state = State.Run;
                        soldier.goal = soldier.x + soldier.direction * random.range(5, 40);
                    }
                    break;
                case State.Shock:
                    if (random.next() < 22 * dt) {
                        fx.particles.burst(Grit.Arc, soldier.lane, soldier.x, soldier.y - (front ? 8 : 3), 2, -Math.PI / 2, 2, 20, 70, 0.5, soldier.row);
                    }
                    if (soldier.clock > 0.55) {
                        soldier.state = State.Ash;
                        soldier.clock = 0;
                        soldier.stay = random.range(8, 14);
                        fx.puffs.add(PuffKind.Soot, soldier.lane, soldier.x, soldier.y - 5, 0, -12, 2, front ? 6 : 3, 1.8);
                    }
                    break;
                default:
                    if (soldier.clock > soldier.stay) {
                        soldier.active = false;
                    }
            }
            if (soldier.leaving && (soldier.x < -46 || soldier.x > stage.width + 46)) {
                soldier.active = false;
            }
        }
    }
    private fight(soldier: Soldier, dt: number): void {
        const { random } = this.battle.world;
        const { battle } = this;
        soldier.stay -= dt;
        soldier.wait -= dt;
        if (soldier.wait > 0) {
            return;
        }
        if (soldier.rounds > 0) {
            soldier.rounds--;
            soldier.magazine--;
            this.fire(soldier, 0.035);
            soldier.wait = soldier.rounds > 0 ? 0.11 : random.range(0.7, 2.2);
            return;
        }
        if (soldier.magazine <= 0) {
            soldier.state = State.Reload;
            soldier.clock = 0;
            // The empty magazine drops into the mud.
            battle.fx.particles.add(Grit.Chip, soldier.lane, soldier.x + soldier.direction * 4, soldier.y - 6, soldier.direction * 6, -10, 5, soldier.row, soldier.lane === LaneId.Front ? 2 : 1);
            return;
        }
        if (soldier.stay <= 0) {
            soldier.stay = random.range(6, 15);
            soldier.goal = Math.min(battle.world.stage.width - 24, Math.max(24, soldier.x + soldier.direction * random.range(-14, 44)));
            soldier.state = State.Run;
            return;
        }
        const enemy = battle.findTarget(soldier.side, soldier.lane);
        if (enemy.real && soldier.pose < 2 && Math.abs(enemy.x - soldier.x) < 125 && random.chance(0.14)) {
            soldier.state = State.Throw;
            soldier.clock = 0;
            soldier.rounds = 1;
            return;
        }
        if (random.chance(0.2)) {
            soldier.pose = random.pick([0, 1, 2] as const);
            soldier.wait = 0.35;
            return;
        }
        soldier.rounds = random.int(2, 5);
        battle.world.tell("rifle", soldier.lane, soldier.x, soldier.rounds);
    }
    private fire(soldier: Soldier, spread: number): void {
        const { battle } = this;
        const { random } = battle.world;
        const { art, lane, direction } = soldier;
        if (!art) {
            return;
        }
        const front = lane === LaneId.Front;
        const y = soldier.y - art.gunHeight[soldier.pose] + 1;
        const x = soldier.x + direction * art.reach;
        const speed = front ? 430 : 250;
        battle.shots.fire(ShotKind.Tracer, soldier.side, lane, x, y, direction * speed, random.range(-spread, spread * 1.3) * speed, soldier.row + random.int(0, 3));
        battle.fx.rifle(lane, x, y, direction);
        if (front) {
            battle.fx.particles.add(Grit.Casing, lane, x - direction * 6, y, -direction * random.range(8, 26), -random.range(38, 62), 2.4, soldier.row + 1);
        }
    }
    draw(lane: LaneId): void {
        for (let row = 0; row < 4; row++) {
            for (let n = 0; n < this.soldiers.length; n++) {
                const soldier = this.soldiers[n];
                // Men farther down the slope stand in front of the others.
                if (soldier.active && soldier.lane === lane && (soldier.row & 3) === row) {
                    this.drawSoldier(soldier);
                }
            }
        }
    }
    /** Draws a man with his feet at (x, y). */
    private put(bitmap: Bitmap, x: number, y: number, bank: Bank, flip: boolean): void {
        this.battle.world.frame.draw(bitmap, x - (flip ? bitmap.width - 6 : 5), y - bitmap.height + 1, bank, flip);
    }
    private drawSoldier(soldier: Soldier): void {
        const { world, armies } = this.battle;
        const { frame, stage } = world;
        const { art, lane } = soldier;
        if (!art) {
            return;
        }
        const bank = stage.lanes[lane].bank;
        const x = world.toScreen(soldier.x, lane);
        const flip = soldier.direction < 0;
        const y = Math.round(soldier.y);
        const frontLane = lane === LaneId.Front;
        if (soldier.state <= State.Fall || soldier.state === State.Dead) {
            const width = (frontLane ? 9 : 4) + (soldier.state === State.Dead || (soldier.pose === 2 && soldier.state === State.Fight) ? 6 : 0);
            frame.shadow(x - (width >> 1), soldier.row + 1, width);
        }
        switch (soldier.state) {
            case State.Run:
                this.put(art.run[Math.floor(soldier.clock * (frontLane ? 9 : 8) + soldier.variant) % art.run.length], x, y, bank, flip);
                break;
            case State.Fight:
                this.put(soldier.pose === 0 ? art.stand : soldier.pose === 1 ? art.kneel : art.prone, x, y, bank, flip);
                break;
            case State.Reload:
                this.put(soldier.pose === 2 ? art.prone : art.kneel, x, y, bank, flip);
                if (frontLane && soldier.pose < 2) {
                    // The hand moves between belt and rifle.
                    const hand = Math.floor(soldier.clock * 6) % 3;
                    frame.plot(x + soldier.direction * (1 + hand), y - 5 + (hand === 1 ? 1 : 0), SMOKE + 5, bank);
                }
                break;
            case State.Throw:
                this.put(art.throwing[soldier.clock < 0.34 ? 0 : 1], x, y, bank, flip);
                break;
            case State.Fall:
                this.put(art.fall[soldier.clock < 0.17 ? 0 : 1], x, y, bank, flip);
                break;
            case State.Fly:
                frame.drawTurned(art.limp, x, y - art.limp.height / 2, soldier.angle, bank);
                break;
            case State.Dead: {
                const corpse = art.corpses[soldier.variant & 1];
                const gone = (soldier.clock - soldier.stay + 1.5) / 1.5;
                if (gone > 0) {
                    frame.drawFading(corpse, x - (corpse.width >> 1), y - corpse.height + 1, bank, flip, gone);
                }
                else {
                    frame.draw(corpse, x - (corpse.width >> 1), y - corpse.height + 1, bank, flip);
                }
                break;
            }
            case State.Shock:
                // Flickers between a bright outline and a dark figure.
                frame.draw(art.stand, x - 5, y - art.stand.height + 1, bank, flip, Math.floor(soldier.clock * 18) % 2 === 0 ? BRIGHT : BLACK, true);
                break;
            case State.Ash: {
                const width = frontLane ? 7 : 3;
                for (let i = 0; i < width; i++) {
                    const height = Math.round((1 - Math.abs(i / (width - 1) - 0.5) * 2) * (frontLane ? 2 : 1));
                    for (let j = 0; j <= height; j++) {
                        frame.plot(x - (width >> 1) + i, y - j, (i + j) % 3 === 0 ? SMOKE + 2 : SMOKE, bank);
                    }
                }
                break;
            }
            case State.Drop: {
                const chute = armies[soldier.side].paratrooper;
                frame.draw(chute, x - 5, y - chute.height + 1, bank, Math.sin(world.time * 1.4 + soldier.variant) > 0);
                break;
            }
        }
    }
}
const BRIGHT = new Uint8Array(64).fill(SNOW + 4);
const BLACK = new Uint8Array(64).fill(INK);
const isFree = (soldier: Soldier): boolean => !soldier.active;
const isCorpse = (soldier: Soldier): boolean => soldier.state === State.Dead || soldier.state === State.Ash;
const isAlive = (soldier: Soldier): boolean => soldier.active && (soldier.state <= State.Reload || soldier.state === State.Drop);
