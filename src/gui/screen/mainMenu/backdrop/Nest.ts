import type { Battle } from "./Battle";
import type { Emplacement } from "./Foreground";
import { AMBER, EARTH, STEEL } from "./Palette";
import { Grit } from "./Particles";
import { ShotKind } from "./Shots";
import { LaneId } from "./Stage";
import { paintGunner } from "./sprites/Structures";
import type { Side } from "./sprites/Vehicles";
const BELT = 60;
/** Machine gun behind the sandbags in the lower corner, close enough to see every case fly. */
export class Nest {
    readonly side: Side;
    private readonly art: ReturnType<typeof paintGunner>;
    private belt = BELT;
    private burst = 0;
    private wait = 1;
    private reload = 0;
    private kick = 0;
    constructor(private readonly battle: Battle, private readonly place: Emplacement) {
        this.side = place.side > 0 ? 0 : 1;
        this.art = paintGunner(this.side);
    }
    update(dt: number): void {
        const { battle, place } = this;
        const { world, fx, shots } = battle;
        const { random, stage } = world;
        this.kick = Math.max(0, this.kick - dt * 14);
        if (this.reload > 0) {
            this.reload -= dt;
            if (this.reload <= 0) {
                this.belt = BELT;
            }
            return;
        }
        this.wait -= dt;
        if (this.wait > 0) {
            return;
        }
        if (this.belt <= 0) {
            this.reload = 2.6;
            return;
        }
        if (this.burst <= 0) {
            const target = battle.findTarget(this.side, LaneId.Front);
            if (!target.real || battle.calm) {
                this.wait = 1;
                return;
            }
            this.burst = random.int(6, 15);
            world.tell("machineGun", LaneId.Close, place.x, Math.min(this.burst, this.belt));
        }
        this.burst--;
        this.belt--;
        this.wait = this.burst > 0 ? 0.085 : random.range(0.7, 2.4);
        this.kick = 1;
        const [muzzleX, muzzleY] = this.art.muzzle;
        const x = place.x + place.side * (muzzleX - 6);
        const y = place.y + muzzleY - 6;
        fx.rifle(LaneId.Close, x, y, place.side);
        fx.particles.add(Grit.Casing, LaneId.Close, place.x + place.side * 6, y, -place.side * random.range(6, 44), -random.range(48, 96), 2, stage.height + 8, 2);
        // The bullets cross into the lane of the fight.
        const start = x - world.shift[LaneId.Close] + world.shift[LaneId.Front];
        const floor = stage.front.ground + random.int(2, 9);
        shots.fire(ShotKind.Tracer, this.side, LaneId.Front, start, y, place.side * 460, random.range(-88, -34), floor + 40);
    }
    draw(): void {
        const { battle, place, art } = this;
        const { world } = battle;
        const { frame } = world;
        const flip = place.side < 0;
        const x = world.toScreen(place.x, LaneId.Close);
        const bank = world.stage.close.bank;
        const loading = this.reload > 0;
        const duck = loading ? Math.round(Math.sin(Math.min(1, (2.6 - this.reload) * 3) * Math.PI * 0.5) * 3) : 0;
        const breathe = Math.sin(world.time * 1.8) > 0.4 ? 1 : 0;
        const push = this.kick > 0.4 ? 1 : 0;
        frame.draw(art.body, flip ? x + 20 + push - art.body.width : x - 20 - push, place.y - 11 + duck + breathe, bank, flip);
        frame.draw(art.gun, flip ? x + 6 + push * 2 - art.gun.width : x - 6 - push * 2, place.y - 6, bank, flip);
        // Ammunition belt, it empties while firing and is laid in again.
        const links = loading ? Math.floor(Math.max(0, 1.6 - this.reload) * 5) : Math.ceil((this.belt / BELT) * 7);
        for (let i = 0; i < links; i++) {
            const bx = x + place.side * (1 - (i >> 1));
            frame.plot(bx, place.y + 2 + i, i % 2 === 0 ? AMBER + 3 : AMBER + 1, bank);
            frame.plot(bx + 1, place.y + 2 + i, AMBER + 2, bank);
        }
        if (loading) {
            // Open cover and a hand at the feed.
            const hand = Math.floor(this.reload * 5) % 3;
            for (let i = 0; i < 6; i++) {
                frame.plot(x + place.side * (2 + (i >> 1)), place.y - 5 - i, STEEL, bank);
            }
            for (let i = 0; i < 6; i++) {
                frame.plot(x + place.side * ((i % 3) - 1), place.y - 2 + hand + (i > 2 ? 1 : 0), EARTH + 4, bank);
            }
        }
    }
}
