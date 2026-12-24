import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { OreAir } from "./OreAir";
import { OreBlasts } from "./OreBlasts";
import { OreGrowth } from "./OreGrowth";
import { getOreKit, type OreKit } from "./OreKit";
/** What happens to fields of ore by themselves and in the fight. Miners, tracks and boots belong to the traffic. */
export class OreModule implements VfxModule {
    readonly name = "ore";
    private ore!: OreKit;
    private blasts!: OreBlasts;
    private growth!: OreGrowth;
    private air!: OreAir;
    init(ctx: VfxContext): void {
        this.ore = getOreKit(ctx);
        this.blasts = new OreBlasts(ctx, this.ore);
        this.growth = new OreGrowth(ctx, this.ore);
        this.air = new OreAir(ctx, this.ore);
    }
    connect(world: VfxWorld): void {
        this.growth.isRevealed = world.isRevealed;
    }
    update({ dt }: VfxFrame): void {
        if (!dt) {
            return;
        }
        this.ore.update(dt);
        this.blasts.update(dt);
        this.growth.update(dt);
        this.air.update(dt);
    }
    dispose(): void {
        this.ore.dispose();
    }
}
