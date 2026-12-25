import { Film } from "../core/OpenWater";
import type { VfxContext } from "../core/VfxContext";
import { Budget } from "./Budget";
import { pourBlood, type Stains } from "./Stains";
interface Wound {
    x: number;
    y: number;
    z: number;
    amount: number;
    /** Seconds until the next portion, and between portions. */
    wait: number;
    pause: number;
    portion: number;
    portions: number;
    isOld: boolean;
}
const MAX_WOUNDS = 48;
/** Most of it comes at the beginning. */
const SHARES = [[1], [0.65, 0.35], [0.5, 0.3, 0.2], [0.4, 0.28, 0.2, 0.12]];
/** Blood that runs out little by little. The terrain makes a pool of it, open water carries it away. */
export class Bleeding {
    private wounds: Wound[] = [];
    private budget = new Budget(10, 14);
    constructor(private ctx: VfxContext, private stains: Stains) { }
    get count(): number {
        return this.wounds.length;
    }
    /** @param amount 1 = what a body loses @param isOld Of somebody who was dead before */
    open(x: number, y: number, z: number, amount: number, seconds: number, delay: number = 0, isOld = false): void {
        if (amount <= 0 || !this.ctx.source.settings.gore.value) {
            return;
        }
        if (this.wounds.length >= MAX_WOUNDS) {
            this.wounds.shift();
        }
        const portions = amount < 0.3 || seconds <= 0 ? 1 : seconds < 0.8 ? 2 : seconds < 1.5 ? 3 : 4;
        this.wounds.push({ x, y, z, amount, wait: delay, pause: seconds / Math.max(1, portions - 1), portion: 0, portions, isOld });
    }
    update(dt: number): void {
        this.budget.refill(dt);
        let kept = 0;
        for (const wound of this.wounds) {
            wound.wait -= dt;
            if (wound.wait <= 0 && this.budget.take()) {
                this.pour(wound);
                wound.wait = wound.pause;
            }
            if (wound.portion < wound.portions) {
                this.wounds[kept++] = wound;
            }
        }
        this.wounds.length = kept;
    }
    clear(): void {
        this.wounds.length = 0;
    }
    private pour(wound: Wound): void {
        const { ground, random, terrain, water } = this.ctx;
        const amount = wound.amount * SHARES[wound.portions - 1][wound.portion++];
        const x = wound.x + random.spread(28);
        const z = wound.z + random.spread(28);
        if (ground.floorY(x, z, wound.y) > ground.groundY(x, z)) {
            // On a bridge.
            this.stains.drop(x, wound.y, z, 1, wound.isOld);
        }
        else if (!water.spill(Film.Blood, x, z, amount)) {
            pourBlood(terrain, x, z, amount, wound.isOld);
        }
        else if (wound.isOld) {
            water.spill(Film.Oil, x, z, amount * 0.3);
        }
    }
}
