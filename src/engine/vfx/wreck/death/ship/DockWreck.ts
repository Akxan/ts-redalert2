import { Film } from "../../../core/OpenWater";
import type { Look } from "../../../gore/SoldierArt";
import type { Footprint } from "../../art/footprint";
import { SEEN_MARGIN } from "../../WreckTools";
import type { Dockyard } from "./SinkingShip";
const TILE = 256;
/** Walls and machines that fall into the water, one after another. */
const PLUNGES = 7;
const BOILS = 2;
/** What a building on the water leaves behind: burning oil, timber and stores that drift apart, and air that comes up for a while. */
export class DockWreck {
    constructor(private yard: Dockyard) { }
    /** Does nothing on land. `look` is that of the people who worked there. */
    leave({ x, y, z, width, depth }: Footprint, look: Look | undefined): void {
        const { tools: { ctx, schedule, debris }, fx, jetsam, crew } = this.yard;
        const { random, ground, view, water, kit } = ctx;
        const middleX = x + width / 2;
        const middleZ = z + depth / 2;
        if (!ground.isWater(middleX, middleZ, y) || !view.contains(middleX, y, middleZ, SEEN_MARGIN)) {
            return;
        }
        const level = ground.groundY(middleX, middleZ);
        /** Length of its sides in tiles. */
        const size = Math.sqrt(width * depth) / TILE;
        const wide = size * TILE * 0.32;
        const later = (from: number, until: number, count: number, run: (x: number, z: number) => void) => {
            for (let i = count; i > 0; i--) {
                schedule.after(random.range(from, until), () => run(middleX + random.spread(width * 0.46), middleZ + random.spread(depth * 0.46)));
            }
        };
        jetsam.scatter("warship", ctx.amount(4.5 * size), middleX, level + 60, middleZ, wide, 265, 405);
        jetsam.scatter("freight", ctx.amount(4 * size), middleX, level + 60, middleZ, wide, 245, 370);
        if (look) {
            crew.throwOut(look, ctx.amount(1.1 * size), ctx.amount(0.6 * size), middleX, level + 60, middleZ, wide, 185, 360);
        }
        later(0.3, 1.3, PLUNGES, (toX, toZ) => debris.plunge(toX, level, toZ, random.range(1.5, 2.8)));
        later(0.4, 1.8, ctx.amount(1.3 * size), (toX, toZ) => {
            water.spill(Film.Oil, toX, toZ, 0.6);
            water.ignite(toX, toZ, random.range(0.8, 1.3), random.range(18, 32));
        });
        later(0.8, 6, ctx.amount(2 * size), (toX, toZ) => water.spill(Film.Oil, toX, toZ, 0.5));
        later(0.8, 1.6, BOILS, (toX, toZ) => {
            fx.startBoil(toX, level, toZ, 0.45 * size, 14 + 3 * size);
            kit.burst(kit.steam, ctx.amount(6), toX, level + 10, toZ, 120, 240);
        });
        later(3, 13, ctx.amount(3 * size), (toX, toZ) => jetsam.surface("warship", toX, level, toZ));
    }
}
