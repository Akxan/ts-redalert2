import type { VfxContext } from "../core/VfxContext";
import type { PoisonedCell } from "./Contamination";
import type { PoisonParticles } from "./poisonParticles";
/** Cells per second that are looked at for a tree: for each cell, and at most. */
const LOOKS = 0.5;
const MOST_LOOKS = 40;
/** Leaves that a tree lets go before it is bare, and how many of them at once. */
const FOLIAGE = 44;
const HANDFUL = 4;
/** World units above the ground between which a crown is. */
const CROWN = [120, 340] as const;
/** The pillars of the ore mines have a similar name, but no leaves. */
const TREE = /^tree/i;
/** Trees on contaminated land lose their leaves. */
export class LeafFall {
    private readonly left = new WeakMap<object, number>();
    private due = 0;
    /** @param map Of the match */
    constructor(private readonly ctx: VfxContext, private readonly types: PoisonParticles, private readonly map: any, private readonly isRevealed: (x: number, z: number) => boolean) { }
    /** @param hot Cells with radiation */
    update(dt: number, hot: readonly PoisonedCell[]): void {
        const { random } = this.ctx;
        this.due = hot.length ? Math.min(6, this.due + dt * Math.min(MOST_LOOKS, hot.length * LOOKS)) : 0;
        for (; this.due >= 1; this.due--) {
            this.shake(random.pick(hot));
        }
    }
    private shake({ x, z, dead }: PoisonedCell): void {
        const { ctx: { random, view, ground, particles, amount }, types, map, left } = this;
        if (dead < 0.2 || !view.contains(x, 0, z, 300) || !this.isRevealed(x, z)) {
            return;
        }
        const tile = map.tiles.getByMapCoords(Math.floor(x / 256), Math.floor(z / 256));
        const tree = tile && map.tileOccupation.getObjectsOnTile(tile).find((thing: any) => thing.isTerrain() && TREE.test(thing.name ?? ""));
        const leaves = tree ? left.get(tree) ?? FOLIAGE : 0;
        if (leaves <= 0) {
            return;
        }
        left.set(tree, leaves - HANDFUL);
        const y = ground.groundY(x, z);
        for (let i = amount(HANDFUL); i > 0; i--) {
            particles.spawn(types.leaf, x + random.spread(105), y + random.range(...CROWN), z + random.spread(105), random.spread(30), random.range(-30, 10), random.spread(30));
        }
    }
}
