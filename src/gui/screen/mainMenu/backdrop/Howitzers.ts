import type { Battle } from "./Battle";
import type { Bitmap } from "./Bitmap";
import { AMBER, RED } from "./Palette";
import { Grit } from "./Particles";
import { INCOMING_SECONDS } from "./SceneEvents";
import { ShotKind } from "./Shots";
import { LaneId } from "./Stage";
import { PuffKind } from "./sprites/PuffArt";
import type { Side } from "./sprites/Vehicles";
interface Howitzer {
    readonly side: Side;
    readonly x: number;
    /** Seconds in the firing drill. */
    clock: number;
    recoil: number;
    fired: boolean;
    ejected: boolean;
    /** Seconds until the next drill. */
    pause: number;
}
interface Arrival {
    active: boolean;
    side: Side;
    lane: LaneId;
    x: number;
    wait: number;
    /** Its whistle has begun. */
    heard: boolean;
}
const LOAD = 1.1;
const FIRE = 2.4;
const EJECT = 3;
const END = 3.7;
/** Rows per second of a shell that comes down. */
const FALL = 330;
/** Rows above the picture where it appears. */
const ABOVE = 20;
/** Field guns at the edge of the picture. Crew loads, gun fires over the horizon, shells come down on the other side. */
export class Howitzers {
    private readonly guns: Howitzer[] = [];
    private readonly arrivals: Arrival[] = Array.from({ length: 8 }, () => ({ active: false, side: 0 as Side, lane: LaneId.Front, x: 0, wait: 0, heard: false }));
    constructor(private readonly battle: Battle) {
    }
    build(side: Side, x: number): void {
        this.guns.push({ side, x, clock: 0, recoil: 0, fired: false, ejected: false, pause: this.battle.world.random.range(0, 4) });
    }
    has(side: Side): boolean {
        return this.guns.some((gun) => gun.side === side);
    }
    /** Shells from guns outside the picture. */
    barrage(side: Side, lane: LaneId, x: number, shells: number, spread: number): void {
        const { random } = this.battle.world;
        for (let i = 0; i < shells; i++) {
            const arrival = this.arrivals.find((candidate) => !candidate.active);
            if (!arrival) {
                return;
            }
            arrival.active = true;
            arrival.side = side;
            arrival.lane = lane;
            arrival.x = x + random.range(-spread, spread);
            arrival.wait = 0.9 + i * random.range(0.28, 0.6);
            arrival.heard = false;
        }
    }
    update(dt: number): void {
        const { battle } = this;
        const { random, stage } = battle.world;
        for (let n = 0; n < this.guns.length; n++) {
            const gun = this.guns[n];
            gun.recoil = Math.max(0, gun.recoil - dt * 2.2);
            if (gun.pause > 0) {
                gun.pause -= dt;
                continue;
            }
            gun.clock += dt;
            if (!gun.fired && gun.clock > FIRE) {
                gun.fired = true;
                this.fire(gun);
            }
            if (!gun.ejected && gun.clock > EJECT) {
                gun.ejected = true;
                const direction = battle.armies[gun.side].direction;
                battle.fx.particles.burst(Grit.Casing, LaneId.Front, gun.x - direction * 9, stage.front.ground - 9, 1, -Math.PI / 2 - direction * 0.9, 0.2, 45, 70, 6, stage.front.ground + 3, 3);
                battle.fx.puffs.add(PuffKind.Smoke, LaneId.Front, gun.x - direction * 9, stage.front.ground - 9, -direction * 8, -7, 1, 4, 1);
            }
            if (gun.clock > END) {
                gun.clock = 0;
                gun.fired = false;
                gun.ejected = false;
                gun.pause = random.range(0.4, 4.5);
            }
        }
        for (let n = 0; n < this.arrivals.length; n++) {
            const arrival = this.arrivals[n];
            if (!arrival.active) {
                continue;
            }
            arrival.wait -= dt;
            const { ground } = stage.lanes[arrival.lane];
            const height = ground + ABOVE;
            if (!arrival.heard && arrival.wait + height / FALL <= INCOMING_SECONDS) {
                arrival.heard = true;
                battle.world.tell("incoming", arrival.lane, arrival.x);
            }
            if (arrival.wait <= 0) {
                arrival.active = false;
                const slant = battle.armies[arrival.side].direction * 95;
                battle.shots.fire(ShotKind.Incoming, arrival.side, arrival.lane, arrival.x - (slant * height) / FALL, -ABOVE, slant, FALL, ground + random.int(-2, 4), 1.4);
            }
        }
    }
    private fire(gun: Howitzer): void {
        const { battle } = this;
        const { fx, world, armies } = battle;
        const { random, stage } = world;
        const { direction, howitzer } = armies[gun.side];
        const x = gun.x + direction * (howitzer.muzzle[0] - 6);
        const y = stage.front.ground - 38 + howitzer.muzzle[1];
        gun.recoil = 1;
        world.tell("howitzer", LaneId.Front, x);
        fx.lights.flash(LaneId.Front, x, y, 92, 1, 0.22);
        for (let i = world.count(8); i > 0; i--) {
            const speed = random.range(12, 80);
            fx.puffs.add(i < 4 ? PuffKind.Fire : PuffKind.Smoke, LaneId.Front, x, y, direction * speed * 0.75, -speed * 0.62, 2, random.range(5, 9), i < 4 ? 0.3 : random.range(0.9, 2), i < 4 ? 0 : random.range(0, 0.1));
        }
        fx.particles.burst(Grit.Spark, LaneId.Front, x, y, 7, direction > 0 ? -0.7 : Math.PI + 0.7, 0.35, 90, 190, 0.4, stage.front.ground);
        // The blast kicks up dust under the barrel.
        for (let i = world.count(4); i > 0; i--) {
            fx.puffs.add(fx.groundDust(), LaneId.Front, gun.x + direction * random.range(-6, 16), stage.front.ground, direction * random.range(-24, 34), -3, 2, 5, 0.9);
        }
        world.shake = Math.min(3, world.shake + 0.7);
        fx.drama = Math.min(1, fx.drama + 0.35);
        const lane = random.chance(0.6) ? LaneId.Front : LaneId.Back;
        this.barrage(gun.side, lane, battle.findTarget(gun.side, lane).x, 1, 22);
    }
    /** Draws a part of the gun, `dx` columns in front of its middle. */
    private put(bitmap: Bitmap, x: number, dx: number, y: number, flip: boolean): void {
        const { frame, stage } = this.battle.world;
        frame.draw(bitmap, flip ? x - dx - bitmap.width : x + dx, y, stage.front.bank, flip);
    }
    draw(): void {
        const { world, armies } = this.battle;
        const { frame, stage } = world;
        const { ground, bank } = stage.front;
        for (let n = 0; n < this.guns.length; n++) {
            const gun = this.guns[n];
            const { howitzer, soldiers, direction } = armies[gun.side];
            const flip = direction < 0;
            const x = world.toScreen(gun.x, LaneId.Front);
            const back = Math.round(gun.recoil * gun.recoil * 6);
            for (let i = 0; i < 3; i++) {
                frame.shadow(x - 24 + i * 5, ground + i, 48 - i * 10);
            }
            // The loader stands behind the breech.
            const drill = gun.clock > 0 && gun.pause <= 0;
            const loader = !drill ? soldiers.kneel : gun.clock < LOAD ? soldiers.run[Math.floor(gun.clock * 7) % 4] : gun.clock < LOAD + 0.45 ? soldiers.throwing[0] : gun.clock < FIRE - 0.35 ? soldiers.throwing[1] : soldiers.kneel;
            const walk = drill && gun.clock < LOAD ? Math.round((1 - gun.clock / LOAD) * 11) : 0;
            this.put(loader, x, -27 - walk, ground - loader.height + 1, flip);
            if (drill && gun.clock > LOAD * 0.4 && gun.clock < LOAD + 0.6) {
                const lift = gun.clock < LOAD ? 6 : 10;
                const sx = flip ? x + 18 + walk - 7 : x - 18 - walk;
                for (let i = 0; i < 7; i++) {
                    frame.plot(sx + i, ground - lift, AMBER + 3, bank);
                    frame.plot(sx + i, ground - lift - 1, i > 4 === !flip ? RED + 3 : AMBER + 4, bank);
                }
            }
            this.put(howitzer.carriage, x, -26, ground - 19, flip);
            this.put(howitzer.barrel, x, -6 - Math.round(back * 0.75), ground - 38 + Math.round(back * 0.62), flip);
            this.put(howitzer.shield, x, -10, ground - 22, flip);
            this.put(soldiers.kneel, x, 4, ground - soldiers.kneel.height + 3, flip);
        }
    }
}
