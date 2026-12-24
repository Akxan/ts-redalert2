import { SpriteFlag } from "../../core/SpriteBatch";
import type { SpriteRef } from "../../core/SpriteBank";
import { LoosePiece } from "../../core/pieces/LoosePiece";
import { cutPerson } from "../../gore/cutPerson";
import type { Current } from "./Current";
import type { VoltContext } from "./tools";
import type { Wetland } from "./Wetland";
/** World units from every bank that make it deep enough for fish. */
const DEEP = 300;
/** Chance that a current finds some, and how many it kills. */
const CHANCE = 0.4;
const SHOAL: readonly [number, number] = [1, 3];
/** Seconds until they come up, and until they go down for good. */
const RISING: readonly [number, number] = [0.9, 4];
const ADRIFT: readonly [number, number] = [16, 34];
/** World units around the arcs at which they come up. */
const ASIDE = 150;
/** At most so many lie on the water at the same time, for all that one sees of the map. */
const MOST = 9;
/** They have the shape of a dolphin that is dead, on its back or its side, and so much of its size. */
const SIZE: readonly [number, number] = [0.2, 0.34];
const POSES = ["limp", "limp2"] as const;
const WET = { snow: 0, ice: 0, wet: 1, dust: 0 };
/** A fish from above that shows its belly: 1 = fins, 2 = shade, 3 = belly. */
const BELLY = [
    "1.......1",
    ".1.2222.1",
    "..1233321",
    "11.333332",
    "..1233321",
    ".1.2222..",
];
interface Fish {
    x: number;
    z: number;
    wait: number;
}
/** Fish that a current has killed come up, belly first, and drift until they go down. */
export class DeadFish {
    private readonly rising: Fish[] = [];
    /** When those that are on the water go down. */
    private readonly adrift: number[] = [];
    private readonly sprite: SpriteRef;
    private clock = 0;
    constructor(private readonly ctx: VoltContext) {
        this.sprite = ctx.sprites.define("volt.fish", { width: 9, height: 6 }, (canvas) => BELLY.forEach((line, y) => [...line].forEach((tone, x) => {
            if (tone !== ".") {
                canvas.set(x, y, 2 + Number(tone) * 1.6);
            }
        })));
    }
    get isBusy(): boolean {
        return this.rising.length > 0 || this.adrift.length > 0;
    }
    kill({ x, z, isBolt, power }: Current, land: Wetland): void {
        const { random } = this.ctx;
        if (!this.ctx.amount(1) || !random.chance(CHANCE * (isBolt ? 1.6 : 0.5 + power))) {
            return;
        }
        for (let left = random.int(...SHOAL); left > 0 && this.rising.length + this.adrift.length < MOST; left--) {
            const atX = x + random.spread(ASIDE * 2), atZ = z + random.spread(ASIDE * 2);
            if (land.bankAt(atX, atZ) > DEEP) {
                this.rising.push({ x: atX, z: atZ, wait: random.range(...RISING) });
            }
        }
    }
    update(dt: number): void {
        if (!this.isBusy) {
            return;
        }
        this.clock += dt;
        for (let i = this.adrift.length - 1; i >= 0; i--) {
            if (this.clock > this.adrift[i]) {
                this.adrift.splice(i, 1);
            }
        }
        for (let i = this.rising.length - 1; i >= 0; i--) {
            const fish = this.rising[i];
            if ((fish.wait -= dt) <= 0) {
                this.rising.splice(i, 1);
                this.surface(fish);
            }
        }
    }
    clear(): void {
        this.rising.length = this.adrift.length = 0;
    }
    private surface({ x, z }: Fish): void {
        const { ctx: { random, water, models, ground, particles, kit, palette } } = this, seconds = random.range(...ADRIFT), y = ground.mapY(x, z);
        const model = models.get("DLPH"), look = { size: random.range(...SIZE), rust: 0, soot: 0, isExact: true, isFine: true, cover: WET };
        const isAfloat = water.float({
            sprite: this.sprite, image: 0, palette: palette.row("steam"), x, y, z, vx: random.spread(14), vz: random.spread(14), turn: random.next() * Math.PI * 2, weight: 0.5, isFlesh: true, isDry: true,
            seconds, flags: SpriteFlag.None, solid: model && LoosePiece.create(models, { ...look, model: cutPerson(model), state: random.pick(POSES) }, random),
        });
        if (isAfloat) {
            this.adrift.push(this.clock + seconds);
            particles.spawn(kit.ripple, x, y, z);
        }
    }
}
