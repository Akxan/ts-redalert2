import { viewFrame } from "../core/ViewFrame";
import { Scoop } from "../ore/Scoop";
import type { Mover } from "./Mover";
import { Puff, type TrafficKit } from "./TrafficKit";
import { Work } from "./TrafficUnit";
const CRUMB_SECONDS = 0.09;
const GLINT_SECONDS = 0.34;
const DUST_SECONDS = 0.26;
const GEM_PALETTES = ["electric", "toxic", "gold"];
/** World units around the scoop from which ore goes first. */
const BITE = 70;
/** Ore that jumps and glitters where a harvester picks it up or pours it out. */
export class Harvest {
    private gold: number;
    private gems: number[];
    private oreDust: number;
    /** The same in the 3D view. */
    private scoop: Scoop;
    constructor(private kit: TrafficKit) {
        const { palette } = kit.ctx;
        this.gold = palette.row("gold");
        this.gems = GEM_PALETTES.map((name) => palette.row(name));
        this.oreDust = palette.row("sand");
        this.scoop = new Scoop(kit);
    }
    /** Call once per frame after all vehicles. */
    step(dt: number): void {
        this.scoop.step(dt);
    }
    dispose(): void {
        this.scoop.dispose();
    }
    update(mover: Mover, dt: number): void {
        if (viewFrame.isSolid) {
            this.scoop.update(mover, dt);
            return;
        }
        const { unit, clock } = mover;
        const work = unit.work ?? Work.None;
        if (work === Work.None) {
            return;
        }
        const { kit } = this;
        const { random, particles } = kit.ctx;
        const { profile } = unit;
        const pouring = work === Work.Unloading;
        // The scoop is at the front, the hatch at the back.
        const reach = pouring ? -profile.rear * 0.95 : profile.front * 0.95;
        const x = mover.x + mover.dirX * reach;
        const z = mover.z + mover.dirZ * reach;
        const y = kit.footing.read(x, mover.y, z).y + (pouring ? profile.top * 0.7 : 0);
        if (!pouring) {
            kit.ctx.ore.dig(x, z, BITE, 1);
        }
        const row = () => (unit.gems ? random.pick(this.gems) : this.gold);
        const across = () => random.spread(profile.side * 0.7);
        for (let mark = clock.first(CRUMB_SECONDS); mark <= clock.last(CRUMB_SECONDS); mark++) {
            for (let i = kit.amount(pouring ? 1.6 : 1); i > 0; i--) {
                const aside = across();
                particles.spawn(kit.crumb, x - mover.dirZ * aside, y + 6, z + mover.dirX * aside,
                    random.spread(60) - mover.dirX * (pouring ? 60 : 40), pouring ? random.range(20, 90) : random.range(170, 330),
                    random.spread(60) - mover.dirZ * (pouring ? 60 : 40), 1, row());
            }
        }
        for (let mark = clock.first(GLINT_SECONDS); mark <= clock.last(GLINT_SECONDS); mark++) {
            const aside = across();
            particles.spawn(kit.glint, x - mover.dirZ * aside, y + random.range(6, 40), z + mover.dirX * aside, 0, 0, 0, 1, row());
        }
        for (let mark = clock.first(DUST_SECONDS); mark <= clock.last(DUST_SECONDS); mark++) {
            const footing = kit.footing.read(x, mover.y, z);
            if (pouring && kit.amount(0.8)) {
                kit.puff(footing, Puff.Usual, x, z, random.spread(50), random.spread(50), 60, this.oreDust);
            }
            else if (!pouring && kit.amount(footing.dust)) {
                kit.puff(footing, Puff.Usual, x, z, random.spread(50), random.spread(50), 60);
            }
        }
    }
}
