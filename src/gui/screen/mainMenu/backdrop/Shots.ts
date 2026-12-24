import type { Battle } from "./Battle";
import { FIRE, INK, SMOKE, SNOW } from "./Palette";
import { LaneId } from "./Stage";
import { PuffKind } from "./sprites/PuffArt";
import type { Side } from "./sprites/Vehicles";
export enum ShotKind {
    Tracer = 0,
    Shell = 1,
    Rocket = 2,
    Grenade = 3,
    /** Artillery shell on its way down. */
    Incoming = 4,
    Bomb = 5
}
interface Shot {
    active: boolean;
    kind: ShotKind;
    side: Side;
    lane: LaneId;
    x: number;
    y: number;
    vx: number;
    vy: number;
    /** Row of the ground it can hit. */
    floor: number;
    size: number;
    age: number;
    bounced: boolean;
}
const GRAVITY = [0, 26, 62, 165, 0, 150] as const;
/** Everything in flight between the lines. */
export class Shots {
    private readonly shots: Shot[];
    constructor(private readonly battle: Battle, capacity: number) {
        this.shots = Array.from({ length: capacity }, () => ({
            active: false, kind: ShotKind.Tracer, side: 0 as Side, lane: LaneId.Front, x: 0, y: 0, vx: 0, vy: 0, floor: 0, size: 0, age: 0, bounced: false,
        }));
    }
    clear(): void {
        this.shots.forEach((shot) => {
            shot.active = false;
        });
    }
    fire(kind: ShotKind, side: Side, lane: LaneId, x: number, y: number, vx: number, vy: number, floor: number, size: number = 0): void {
        const shot = this.shots.find(isFree);
        if (!shot) {
            return;
        }
        shot.active = true;
        shot.kind = kind;
        shot.side = side;
        shot.lane = lane;
        shot.x = x;
        shot.y = y;
        shot.vx = vx;
        shot.vy = vy;
        shot.floor = floor;
        shot.size = size;
        shot.age = 0;
        shot.bounced = false;
    }
    /** Shell or rocket that passes through a target point. */
    aim(kind: ShotKind, side: Side, lane: LaneId, x: number, y: number, tx: number, ty: number, speed: number, floor: number, size: number): void {
        const seconds = Math.max(0.08, Math.abs(tx - x) / speed);
        this.fire(kind, side, lane, x, y, (tx - x) / seconds, (ty - y) / seconds - (GRAVITY[kind] * seconds) / 2, floor, size);
    }
    update(dt: number): void {
        const { battle } = this;
        const { world, fx } = battle;
        const { random, stage } = world;
        for (let n = 0; n < this.shots.length; n++) {
            const shot = this.shots[n];
            if (!shot.active) {
                continue;
            }
            shot.age += dt;
            const before = shot.x;
            shot.vy += GRAVITY[shot.kind] * dt;
            shot.x += shot.vx * dt;
            shot.y += shot.vy * dt;
            if (shot.x < -90 || shot.x > stage.width + 90 || shot.age > 6) {
                shot.active = false;
                continue;
            }
            if (shot.kind === ShotKind.Tracer) {
                if (battle.infantry.tryBullet(shot.side, shot.lane, before, shot.x, shot.y)) {
                    shot.active = false;
                }
                else if (battle.vehicles.blocks(shot.side, shot.lane, before, shot.x, shot.y)) {
                    fx.ricochet(shot.lane, shot.x, shot.y, Math.sign(shot.vx));
                    shot.active = false;
                }
            }
            else if (shot.kind === ShotKind.Shell || shot.kind === ShotKind.Rocket) {
                if (battle.vehicles.blocks(shot.side, shot.lane, before, shot.x, shot.y)) {
                    this.burst(shot, shot.y);
                    continue;
                }
                if (shot.kind === ShotKind.Rocket && random.next() < 26 * dt * world.detail + 0.05) {
                    fx.puffs.add(PuffKind.Smoke, shot.lane, shot.x, shot.y, shot.vx * 0.05, 0, 1, shot.lane === LaneId.Front ? 3.4 : 2, 0.8);
                }
            }
            if (shot.y >= shot.floor) {
                this.land(shot);
            }
        }
    }
    private land(shot: Shot): void {
        const { fx } = this.battle;
        if (shot.kind === ShotKind.Tracer) {
            fx.spurt(shot.lane, shot.x, shot.floor);
            shot.active = false;
        }
        else if (shot.kind === ShotKind.Grenade && shot.age < 0.85) {
            shot.y = shot.floor;
            shot.vy *= -0.35;
            shot.vx *= 0.5;
        }
        else {
            this.burst(shot, shot.floor);
        }
    }
    private burst(shot: Shot, y: number): void {
        shot.active = false;
        this.battle.fx.explode(shot.lane, shot.x, y, shot.size, shot.floor);
        this.battle.blast(shot.side, shot.lane, shot.x, shot.size);
    }
    draw(lane: LaneId): void {
        const { world, armies } = this.battle;
        const { frame, shift, stage } = world;
        const bank = stage.lanes[lane].bank;
        for (let n = 0; n < this.shots.length; n++) {
            const shot = this.shots[n];
            if (!shot.active || shot.lane !== lane) {
                continue;
            }
            const x = Math.round(shot.x) - shift[lane];
            const y = Math.round(shot.y);
            const speed = Math.sqrt(shot.vx * shot.vx + shot.vy * shot.vy) || 1;
            const ux = shot.vx / speed;
            const uy = shot.vy / speed;
            const back = lane === LaneId.Back ? 0.6 : 1;
            if (shot.kind === ShotKind.Tracer) {
                const { tracer } = armies[shot.side];
                for (let i = 0; i < 9 * back; i++) {
                    frame.glow(Math.round(x - ux * i), Math.round(y - uy * i), tracer[i < 4 * back ? 0 : 1], bank);
                }
            }
            else if (shot.kind === ShotKind.Grenade) {
                frame.plot(x, y, INK + 2, bank);
                frame.plot(x + ((shot.age * 16) & 1), y - 1, SMOKE + 3, bank);
            }
            else {
                const length = shot.kind === ShotKind.Rocket ? 4 : shot.kind === ShotKind.Bomb ? 3 : 5;
                const dark = shot.kind === ShotKind.Rocket || shot.kind === ShotKind.Bomb;
                for (let i = 0; i < length * back; i++) {
                    const px = Math.round(x - ux * i);
                    const py = Math.round(y - uy * i);
                    if (dark) {
                        frame.plot(px, py, INK + 3, bank);
                        frame.plot(px, py - 1, SMOKE + 5, bank);
                    }
                    else {
                        frame.glow(px, py, i === 0 ? SNOW + 4 : FIRE + 5, bank);
                    }
                }
                if (shot.kind === ShotKind.Rocket) {
                    for (let i = 0; i < 5 * back; i++) {
                        frame.glow(Math.round(x - ux * (length * back + i)), Math.round(y - uy * (length * back + i)), i < 2 ? FIRE + 6 : FIRE + 4, bank);
                    }
                }
            }
        }
    }
    /** Lights of rockets and shells under way. */
    light(): void {
        for (let n = 0; n < this.shots.length; n++) {
            const shot = this.shots[n];
            if (shot.active && shot.kind === ShotKind.Rocket) {
                this.battle.fx.lights.glow(shot.lane, shot.x, shot.y, shot.lane === LaneId.Front ? 26 : 16, 0.5);
            }
        }
    }
}
const isFree = (shot: Shot): boolean => !shot.active;
