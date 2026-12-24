import { EventType } from "@/game/event/EventType";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { AirArrows } from "./AirArrows";
import { AirSignals } from "./AirSignals";
import { Woods } from "./Woods";
/** Lets the air of the battlefield hear what the other effects say. The air itself is `ctx.air`. */
export class AirModule implements VfxModule {
    readonly name = "air";
    /** For scripts that want to see the wind. */
    arrows!: AirArrows;
    private signals!: AirSignals;
    private ctx!: VfxContext;
    /** Something that kept the wind off is gone. */
    private lookAgain?: () => void;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.arrows = new AirArrows(ctx);
        this.signals = new AirSignals(ctx, ctx.air);
    }
    connect(world: VfxWorld): void {
        const { air, ground } = this.ctx, woods = new Woods(ground, () => world.game.getWorld().getAllObjects());
        this.lookAgain = () => air.plant(woods.has);
        this.lookAgain();
        // A cliff that has fallen keeps no wind off any more.
        ground.onReshape.subscribe(this.lookAgain);
        world.on(EventType.ObjectDestroy, ({ target }: { target?: any }) => {
            if (target?.isTerrain?.() && woods.fell(target)) {
                this.lookAgain!();
            }
        });
    }
    update({ dt }: VfxFrame): void {
        this.signals.update(dt);
        this.arrows.update();
    }
    dispose(): void {
        if (this.lookAgain) {
            this.ctx.ground.onReshape.unsubscribe(this.lookAgain);
        }
        this.arrows?.hide();
        this.signals?.clear();
    }
}
