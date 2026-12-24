import type { ExposureKit } from "../ExposureKit";
import type { Craft } from "./Craft";
import type { HullModel, HullPart, Point } from "./HullModel";
/** Stones per second that hit a hull. */
const HITS = 20;
/** Share of the wind that a falling stone has taken on, and what it keeps of it when it jumps off. */
const CARRY = 0.45;
const SPREAD = 110;
const RISE = [120, 340] as const;
/** Stones that lie on a hull, seconds until it is covered and until one is melted. */
const MOST_GRAINS = 18;
const FILL_SECONDS = 20;
const MELT_SECONDS = 45;
/** Degrees per second of a turn in which they slide off. */
const SLIDE_TURN = 25;
interface Grain {
    part: HullPart;
    /** Place on the deck and shape. */
    pick: number;
    shape: number;
}
const spot: Point = { x: 0, y: 0, z: 0 };
/** Hail on a hull: it rings off the armour, a few stones stay on the decks until the vehicle turns. */
export class Hailing {
    private readonly grains: Grain[] = [];
    constructor(private readonly kit: ExposureKit) { }
    update(craft: Craft, model: HullModel): void {
        const { elements: { dt, hail }, ctx } = this.kit;
        const { random } = ctx;
        if (hail > 0.04 && dt > 0) {
            for (let i = random.round(ctx.amount(HITS) * hail * dt); i > 0; i--) {
                this.hit(craft, model);
            }
            if (this.grains.length < MOST_GRAINS * hail && random.chance((MOST_GRAINS / FILL_SECONDS) * dt)) {
                this.grains.push({ part: model.pick(random), pick: random.int(0, 9999), shape: random.int(0, 3) });
            }
        }
        else if (random.chance((this.grains.length / MELT_SECONDS) * dt)) {
            this.grains.pop();
        }
        if (this.grains.length && (craft.isJolted || craft.turning > SLIDE_TURN && random.chance(6 * dt))) {
            this.slideOff(craft, craft.isJolted ? 0.3 : 0.25);
        }
        if (!this.kit.isSolid) {
            this.draw();
        }
    }
    slideOff({ mover, profile: { side } }: Craft, share: number): void {
        const { ctx: { particles, random }, pellet, icePea, isSolid } = this.kit;
        for (let i = this.grains.length - 1; i >= 0; i--) {
            if (random.chance(share)) {
                const { part, pick } = this.grains[i];
                const { x, y, z } = part.toDeck(pick, spot);
                const aside = random.sign() * random.range(0.6, 1.2) * side;
                particles.spawn(isSolid ? icePea : pellet, x, y, z, mover.vx * 0.5 - mover.dirZ * aside, random.range(20, 80), mover.vz * 0.5 + mover.dirX * aside,
                    isSolid ? 0.4 : 1);
                this.grains[i] = this.grains[this.grains.length - 1];
                this.grains.pop();
            }
        }
    }
    private hit({ windX, windZ, airSpeed }: Craft, model: HullModel): void {
        const { ctx: { particles, random }, pellet, clink, crown, icePea, isSolid } = this.kit;
        const { x, y, z } = model.pick(random).toDeck(random.int(0, 9999), spot);
        const carry = airSpeed * CARRY;
        if (isSolid) {
            // It bursts into crumbs, and what is left of it jumps off.
            particles.spawn(crown, x, y + 1, z);
            particles.spawn(icePea, x, y + 2, z, windX * carry * 0.4 + random.spread(SPREAD), random.range(...RISE) * 0.8, windZ * carry * 0.4 + random.spread(SPREAD), random.range(0.3, 0.45));
            return;
        }
        particles.spawn(clink, x, y + 2, z);
        particles.spawn(pellet, x, y + 4, z, windX * carry + random.spread(SPREAD), random.range(...RISE), windZ * carry + random.spread(SPREAD));
    }
    private draw(): void {
        const { kit } = this;
        for (const { part, pick, shape } of this.grains) {
            const { x, y, z } = part.toDeck(pick, spot);
            kit.stick(kit.sprites.pellet, shape, kit.rows.master, x, y, z, 0, false, 1, 3);
        }
    }
}
