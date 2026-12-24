import type { Battle } from "./Battle";
import type { Bitmap } from "./Bitmap";
import { Grit } from "./Particles";
import { ShotKind } from "./Shots";
import { LaneId } from "./Stage";
import type { Side } from "./sprites/Vehicles";
import type { TrenchArt } from "./Trench";
interface Rifleman {
    readonly x: number;
    /** Stands on the fire step or ducks behind the bags. */
    up: boolean;
    wait: number;
    rounds: number;
    /** Has not fired since he stood up. */
    fresh: boolean;
}
/** Soldiers in the trench at the lower edge. They rise, fire a few rounds and take cover again. */
export class Garrison {
    private readonly men: readonly Rifleman[];
    constructor(private readonly battle: Battle, private readonly trench: TrenchArt, private readonly side: Side) {
        const { random, stage } = battle.world;
        const count = random.int(4, 6);
        this.men = Array.from({ length: count }, (_, i) => ({
            x: ((i + 0.5) / count) * stage.width + random.range(-14, 14), up: random.chance(0.5), wait: random.range(0, 3), rounds: 0, fresh: false,
        }));
    }
    update(dt: number): void {
        const { battle } = this;
        const { random, stage, shift, camera } = battle.world;
        const { direction } = battle.armies[this.side];
        for (let n = 0; n < this.men.length; n++) {
            const man = this.men[n];
            man.wait -= dt;
            if (man.wait > 0) {
                continue;
            }
            if (!man.up) {
                man.up = !battle.calm;
                man.rounds = random.int(2, 6);
                man.fresh = true;
                man.wait = random.range(0.4, 0.9);
            }
            else if (man.rounds-- > 0) {
                man.wait = 0.13;
                const column = man.x - Math.round(camera * this.trench.factor);
                const y = this.trench.step - 10;
                const x = column + direction * 8 + shift[LaneId.Front];
                if (man.fresh) {
                    man.fresh = false;
                    battle.world.tell("rifle", LaneId.Front, x, man.rounds + 1, 0.1);
                }
                battle.fx.rifle(LaneId.Front, x, y, direction);
                battle.fx.particles.add(Grit.Casing, LaneId.Front, x - direction * 7, y, -direction * random.range(8, 26), -random.range(40, 70), 1.6, stage.height + 6);
                battle.shots.fire(ShotKind.Tracer, this.side, LaneId.Front, x, y, direction * 440, random.range(-72, -26), stage.front.ground + 30);
            }
            else {
                man.up = false;
                man.wait = random.range(0.8, 3.6);
            }
        }
    }
    draw(): void {
        const { battle, trench } = this;
        const { frame, stage, camera } = battle.world;
        const { soldiers, direction } = battle.armies[this.side];
        const shift = Math.round(camera * trench.factor);
        const { bank } = stage.front;
        for (let n = 0; n < this.men.length; n++) {
            const man = this.men[n];
            const art: Bitmap = man.up ? soldiers.stand : soldiers.kneel;
            const x = Math.round(man.x) - shift;
            frame.draw(art, x - (direction < 0 ? art.width - 6 : 5), trench.step - art.height + 1 + (man.up ? 0 : 5), bank, direction < 0);
        }
        frame.draw(trench.parapet, trench.left - shift, trench.parapetTop, bank);
    }
}
