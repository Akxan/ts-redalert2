import type { Battle } from "./Battle";
import { FIRE, INK, RED, SMOKE, SNOW, STEEL, Bank } from "./Palette";
import type { MachineKind, SceneSurvey } from "./SceneSurvey";
import { ShotKind } from "./Shots";
import { LaneId } from "./Stage";
import { paintAirship, paintFarHelicopter } from "./sprites/Aircraft";
import { PuffKind } from "./sprites/PuffArt";
import type { Side } from "./sprites/Vehicles";
export enum AircraftKind {
    Gunship = 0,
    Jet = 1,
    Transport = 2,
    Airship = 3,
    /** Small formation on the horizon. */
    Patrol = 4
}
interface Aircraft {
    active: boolean;
    kind: AircraftKind;
    side: Side;
    direction: 1 | -1;
    x: number;
    y: number;
    vx: number;
    vy: number;
    /** Cruising height. */
    level: number;
    hover: number;
    clock: number;
    stay: number;
    wait: number;
    load: number;
    /** Seconds since it was hit, -1 = flies. */
    down: number;
    angle: number;
}
/** Half length of the visible blur of a propeller, picture by picture. */
const PROPELLER = [5, 2, 4] as const;
const BIG_PROPELLER = [6, 2, 5] as const;
/** What it sounds like and how far away it is, 0 right in front of the viewer .. 1 horizon. A bomber passes too fast for that. */
const HEARD: Partial<Record<AircraftKind, readonly [MachineKind, number]>> = {
    [AircraftKind.Gunship]: ["gunship", 0.25],
    [AircraftKind.Transport]: ["transport", 0.5],
    [AircraftKind.Airship]: ["airship", 0.85],
    [AircraftKind.Patrol]: ["patrol", 1],
};
const JET_DISTANCE = 0.4;
/** A gunship fires a rocket, one trial shot and a burst, then it begins again. */
const GUN_ROUND = 7;
/** Tells the planes from the vehicles. */
const FIRST_ID = 100;
/** Gunships that hover and strafe, bombers, transports with paratroopers and a slow airship far behind the city. */
export class AirForce {
    private readonly craft: Aircraft[];
    private readonly far = paintFarHelicopter();
    private readonly airships: (ReturnType<typeof paintAirship> | undefined)[] = [undefined, undefined];
    constructor(private readonly battle: Battle, capacity: number) {
        this.craft = Array.from({ length: capacity }, () => ({
            active: false, kind: AircraftKind.Gunship, side: 0 as Side, direction: 1 as 1 | -1, x: 0, y: 0, vx: 0, vy: 0, level: 0, hover: 0, clock: 0, stay: 0, wait: 0, load: 0, down: -1, angle: 0,
        }));
    }
    has(kind: AircraftKind): boolean {
        return this.craft.some((craft) => craft.active && craft.kind === kind);
    }
    /** @param behind distance to the leader, for a wingman */
    launch(kind: AircraftKind, side: Side, behind: number = 0): boolean {
        const craft = this.craft.find((candidate) => !candidate.active);
        if (!craft) {
            return false;
        }
        const { random, stage } = this.battle.world;
        const sky = stage.horizon;
        craft.active = true;
        craft.kind = kind;
        craft.side = side;
        craft.direction = kind === AircraftKind.Airship || kind === AircraftKind.Patrol ? random.sign() : side === 0 ? 1 : -1;
        const span = kind === AircraftKind.Airship ? 80 : 44;
        craft.x = craft.direction > 0 ? -span - behind : stage.width + span + behind;
        craft.level = sky * { [AircraftKind.Gunship]: random.range(0.5, 0.64), [AircraftKind.Jet]: random.range(0.3, 0.44), [AircraftKind.Transport]: random.range(0.22, 0.34), [AircraftKind.Airship]: random.range(0.2, 0.34), [AircraftKind.Patrol]: random.range(0.4, 0.62) }[kind];
        craft.level -= behind * 0.3;
        craft.y = craft.level;
        craft.vx = craft.direction * { [AircraftKind.Gunship]: 54, [AircraftKind.Jet]: 265, [AircraftKind.Transport]: 44, [AircraftKind.Airship]: 5.5, [AircraftKind.Patrol]: 17 }[kind];
        craft.vy = 0;
        craft.clock = 0;
        craft.hover = side === 0 ? random.range(46, 118) : stage.width - random.range(46, 118);
        craft.stay = random.range(9, 15);
        craft.wait = random.range(0.4, 1.2);
        craft.load = kind === AircraftKind.Jet ? 5 : kind === AircraftKind.Transport ? random.int(4, 7) : 4;
        craft.down = -1;
        craft.angle = 0;
        if (kind === AircraftKind.Airship) {
            this.airships[side] ??= paintAirship(side);
        }
        else if (kind === AircraftKind.Jet) {
            this.battle.world.events.add("jet", -craft.direction, JET_DISTANCE, 1);
        }
        return true;
    }
    /** Puts an airship into the picture right away, for the opening. */
    place(kind: AircraftKind, side: Side, at: number): void {
        if (this.launch(kind, side)) {
            const craft = this.craft.filter((candidate) => candidate.active && candidate.kind === kind).pop();
            if (craft) {
                craft.x = at;
            }
        }
    }
    update(dt: number): void {
        const { battle } = this;
        const { random, stage, time } = battle.world;
        for (let n = 0; n < this.craft.length; n++) {
            const craft = this.craft[n];
            if (!craft.active) {
                continue;
            }
            craft.clock += dt;
            if (craft.kind === AircraftKind.Gunship) {
                this.flyGunship(craft, dt);
            }
            else {
                craft.x += craft.vx * dt;
                craft.y = craft.level + Math.sin(time * (craft.kind === AircraftKind.Airship ? 0.4 : 1.1) + craft.level) * (craft.kind === AircraftKind.Airship ? 2 : 1);
                if (craft.kind === AircraftKind.Jet) {
                    this.bomb(craft, dt);
                }
                else if (craft.kind === AircraftKind.Transport) {
                    craft.wait -= dt;
                    if (craft.load > 0 && craft.wait <= 0 && craft.x > 40 && craft.x < stage.width - 40) {
                        craft.load--;
                        craft.wait = random.range(0.3, 0.55);
                        battle.infantry.parachute(craft.side, LaneId.Back, craft.x, craft.y + 24);
                    }
                }
            }
            if (craft.x < -120 || craft.x > stage.width + 120) {
                craft.active = false;
            }
        }
    }
    private bomb(craft: Aircraft, dt: number): void {
        const { battle } = this;
        const { stage } = battle.world;
        craft.wait -= dt;
        const enemyHalf = craft.direction > 0 ? craft.x > stage.width * 0.28 : craft.x < stage.width * 0.72;
        if (craft.load > 0 && enemyHalf && craft.wait <= 0) {
            craft.load--;
            craft.wait = 0.085;
            const lane = craft.load % 2 === 0 ? LaneId.Front : LaneId.Back;
            battle.shots.fire(ShotKind.Bomb, craft.side, lane, craft.x, craft.y + 8, craft.vx * 0.42, 20, stage.lanes[lane].ground + (craft.load % 3), 1.25);
        }
    }
    private flyGunship(craft: Aircraft, dt: number): void {
        const { battle } = this;
        const { fx, world, armies, shots } = battle;
        const { random, stage } = world;
        if (craft.down >= 0) {
            craft.down += dt;
            craft.vy += 46 * dt;
            craft.x += craft.vx * dt;
            craft.y += craft.vy * dt;
            craft.angle += craft.direction * dt * (1 + craft.down * 2.4);
            if (random.next() < 26 * dt * world.detail + 0.1) {
                fx.puffs.add(random.chance(0.35) ? PuffKind.Fire : PuffKind.Soot, LaneId.Front, craft.x, craft.y, 0, -6, 2, 6, 1.5);
            }
            if (craft.y > stage.front.ground - 8) {
                craft.active = false;
                fx.explode(LaneId.Front, craft.x, stage.front.ground, 2);
                battle.blast(craft.side === 0 ? 1 : 0, LaneId.Front, craft.x, 1.4);
                for (const part of armies[craft.side].vehicles.medium.parts) {
                    fx.debris.throw(part, LaneId.Front, craft.x, stage.front.ground - 6, random.range(-70, 70), -random.range(70, 150), stage.front.ground + random.int(0, 4), true);
                }
            }
            return;
        }
        const leaving = craft.clock > craft.stay;
        const goal = leaving ? craft.x - craft.direction * 60 : craft.hover;
        const wanted = Math.max(-58, Math.min(58, (goal - craft.x) * 1.4));
        craft.vx += Math.max(-46 * dt, Math.min(46 * dt, wanted - craft.vx));
        craft.x += craft.vx * dt;
        craft.y = craft.level + Math.sin(world.time * 1.7 + craft.hover) * 2.5 - (leaving ? (craft.clock - craft.stay) * 9 : 0);
        if (leaving && (craft.x < -60 || craft.x > stage.width + 60)) {
            craft.active = false;
            return;
        }
        craft.wait -= dt;
        if (craft.wait > 0 || Math.abs(craft.vx) > 34 || leaving) {
            return;
        }
        const art = armies[craft.side].helicopter;
        const target = battle.findTarget(craft.side, LaneId.Front);
        const x = craft.x + craft.direction * (art.gun[0] - 26);
        const y = craft.y + art.gun[1] - 6;
        const ground = stage.front.ground;
        if (craft.load % GUN_ROUND <= 2) {
            const shot = craft.load % GUN_ROUND;
            world.events.add(shot === 0 ? "rocket" : "chainGun", this.toSide(craft), HEARD[AircraftKind.Gunship]![1], shot === 2 ? GUN_ROUND - 2 : 1);
        }
        if (craft.load % GUN_ROUND === 0) {
            shots.aim(ShotKind.Rocket, craft.side, LaneId.Front, x - craft.direction * 14, y, target.x + random.range(-16, 16), ground, 190, ground + 2, 0.95);
            fx.lights.flash(LaneId.Front, x, y, 34, 0.7, 0.12);
            craft.wait = 0.5;
        }
        else {
            const tx = target.x + random.range(-24, 24);
            const seconds = Math.max(0.16, Math.abs(tx - x) / 400);
            shots.fire(ShotKind.Tracer, craft.side, LaneId.Front, x, y, (tx - x) / seconds, (ground - y) / seconds, ground + random.int(0, 4));
            fx.rifle(LaneId.Front, x, y, craft.direction);
            craft.wait = craft.load % GUN_ROUND === 1 ? random.range(0.7, 1.4) : 0.075;
        }
        craft.load++;
        // Sooner or later the ground fire finds it.
        if (craft.clock > 4 && random.chance(0.011)) {
            craft.down = 0;
            craft.vy = -12;
            craft.vx = craft.direction * -16;
            world.events.add("gunshipFalls", this.toSide(craft), HEARD[AircraftKind.Gunship]![1], 1);
            fx.explode(LaneId.Front, craft.x, craft.y + 8, 0.9, ground);
        }
    }
    survey(out: SceneSurvey): void {
        const { stage } = this.battle.world;
        for (let n = 0; n < this.craft.length; n++) {
            const craft = this.craft[n];
            const heard = HEARD[craft.kind];
            if (craft.active && craft.down < 0 && heard) {
                out.addMachine(heard[0], FIRST_ID + n, this.toSide(craft), heard[1], 1 - craft.y / stage.height, (craft.vx / stage.width) * 2);
            }
        }
    }
    /** Planes fly in front of the lanes and do not move with the camera as much. */
    private toSide(craft: Aircraft): number {
        return (craft.x / this.battle.world.stage.width) * 2 - 1;
    }
    /** @param near false draws what flies behind the city */
    draw(near: boolean): void {
        for (let n = 0; n < this.craft.length; n++) {
            const craft = this.craft[n];
            if (!craft.active || (craft.kind === AircraftKind.Airship || craft.kind === AircraftKind.Patrol) === near) {
                continue;
            }
            switch (craft.kind) {
                case AircraftKind.Gunship:
                    this.drawGunship(craft);
                    break;
                case AircraftKind.Jet:
                    this.drawJet(craft);
                    break;
                case AircraftKind.Transport:
                    this.drawTransport(craft);
                    break;
                case AircraftKind.Airship:
                    this.drawAirship(craft);
                    break;
                default:
                    this.drawPatrol(craft);
            }
        }
    }
    private drawGunship(craft: Aircraft): void {
        const { world, armies } = this.battle;
        const { frame, time } = world;
        const art = armies[craft.side].helicopter;
        const flip = craft.direction < 0;
        const x = world.toScreen(craft.x, LaneId.Front);
        const y = Math.round(craft.y);
        const bank = Bank.Mid;
        const { body } = art;
        const half = body.width >> 1;
        if (craft.down >= 0) {
            frame.drawTurned(flip ? (this.flipped[craft.side] ??= body.flipped()) : body, x, y, craft.angle, bank);
        }
        else {
            frame.draw(body, x - half, y - 6, bank, flip);
        }
        const hub = x + (flip ? half - art.hub[0] : art.hub[0] - half);
        const turn = Math.floor(time * 30) % 3;
        const reach = Math.round(art.rotor * (turn === 0 ? 1 : turn === 1 ? 0.55 : 0.86));
        for (let i = -reach; i <= reach; i++) {
            if (turn === 1 || (i + turn) % 3 !== 0) {
                frame.plot(hub + i, y - 8, Math.abs(i) > reach * 0.6 ? STEEL + 2 : STEEL, bank);
            }
        }
        const tail = x + (flip ? half - art.tail[0] : art.tail[0] - half);
        frame.plot(tail, y - 6 + art.tail[1] + (turn - 1) * 3, STEEL + 3, bank);
        frame.plot(tail + (turn - 1) * 2, y - 6 + art.tail[1], STEEL + 3, bank);
        if (Math.floor(time * 2) % 2 === 0) {
            frame.glow(tail, y - 7, RED + 3, bank);
        }
    }
    private readonly flipped: (ReturnType<typeof paintFarHelicopter> | undefined)[] = [undefined, undefined];
    private drawJet(craft: Aircraft): void {
        const { world, armies, fx } = this.battle;
        const { frame, stage } = world;
        const art = armies[craft.side].jet;
        const flip = craft.direction < 0;
        const x = world.toScreen(craft.x, LaneId.Back);
        const y = Math.round(craft.y);
        const tail = x - craft.direction * 15;
        for (let i = 0; i < 74; i++) {
            const px = tail - craft.direction * i;
            if (i < 9) {
                frame.glow(px, y + 1, i < 3 ? FIRE + 6 : i < 6 ? FIRE + 4 : FIRE + 2, Bank.Far);
                if (i < 6) {
                    frame.glow(px, y, i < 2 ? FIRE + 5 : FIRE + 3, Bank.Far);
                }
            }
            else if ((i * 7 + Math.floor(i / 9)) % 11 > i / 8) {
                frame.plot(px, y + 1 + (i & 1), SNOW + 2, Bank.Far);
            }
        }
        frame.draw(art, x - 15, y - 5, Bank.Mid, flip);
        if (x > 0 && x < stage.width) {
            fx.lights.glow(LaneId.Back, craft.x - craft.direction * 16, y, 28, 0.6);
        }
    }
    private drawTransport(craft: Aircraft): void {
        const { world, armies } = this.battle;
        const { frame, time } = world;
        const art = armies[craft.side].transport;
        const flip = craft.direction < 0;
        const x = world.toScreen(craft.x, LaneId.Back) - 37;
        const y = Math.round(craft.y);
        frame.draw(art.body, x, y, Bank.Mid, flip);
        const reach = PROPELLER[Math.floor(time * 24) % 3];
        for (let n = 0; n < art.props.length; n++) {
            const prop = art.props[n];
            const cx = flip ? x + art.body.width - 1 - prop[0] : x + prop[0];
            for (let i = -reach; i <= reach; i++) {
                frame.plot(cx, y + prop[1] + i, STEEL + 2, Bank.Mid);
            }
        }
    }
    private drawAirship(craft: Aircraft): void {
        const { world } = this.battle;
        const { frame, time, darkness } = world;
        const art = this.airships[craft.side];
        if (!art) {
            return;
        }
        const flip = craft.direction < 0;
        const left = world.toScreen(craft.x, LaneId.City) - (art.body.width >> 1);
        const top = Math.round(craft.y) - 20;
        const nose = flip ? left + art.body.width - 1 : left;
        const step = flip ? -1 : 1;
        // It is big enough to stand out of the haze, but the ruins still cover it.
        frame.draw(art.body, left, top, Bank.Mid, flip, undefined, false, Bank.Far);
        const reach = BIG_PROPELLER[Math.floor(time * 14) % 3];
        for (let n = 0; n < art.props.length; n++) {
            const prop = art.props[n];
            for (let i = -reach; i <= reach; i++) {
                frame.plot(nose + prop[0] * step, top + prop[1] + i, STEEL + 1, Bank.Far);
            }
        }
        if (darkness > 0.3) {
            // The searchlight wanders over the city.
            const lampX = nose + art.lamp[0] * step;
            const lampY = top + art.lamp[1];
            frame.beam(lampX, lampY, world.stage.horizon + 5, Math.sin(time * 0.5 + craft.level) * 0.6, 1, 2, 0.09, 0.62 * darkness, 190);
            frame.glow(lampX, lampY, SNOW + 4, Bank.Far);
            frame.glow(lampX, lampY + 1, SNOW + 4, Bank.Far);
        }
        if (Math.floor(time * 1.4) % 2 === 0) {
            frame.glow(nose + 2 * step, top + 1, RED + 3, Bank.Far);
        }
    }
    private drawPatrol(craft: Aircraft): void {
        const { world } = this.battle;
        const { frame, time } = world;
        const x = world.toScreen(craft.x, LaneId.City);
        for (let i = 0; i < 3; i++) {
            const px = x - craft.direction * i * 21;
            const py = Math.round(craft.y + i * 6 + Math.sin(time * 1.3 + i * 2) * 1.5);
            frame.draw(this.far, px, py, Bank.Far, craft.direction < 0);
            const wide = Math.floor(time * 20 + i) % 2 === 0 ? 7 : 3;
            for (let j = -wide; j <= wide; j++) {
                frame.plot(px + (craft.direction > 0 ? 9 : 6) + j, py - 1, j % 2 === 0 ? INK + 4 : SMOKE + 4, Bank.Far);
            }
        }
    }
}
