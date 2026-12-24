import { BreachCause } from "@/game/breach/groundTypes";
import { EventType } from "@/game/event/EventType";
import type { TerrainBreachEvent } from "@/game/event/TerrainBreachEvent";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import type { SmallDeath } from "../death/SmallBreak";
import { describeSmallThing } from "./describe";
import type { MatchObject } from "./matchTypes";
import type { Direction } from "./TreePush";
type Overlay = MatchObject & { tile?: object; rules?: { isARock?: boolean; tiberium?: boolean; crate?: boolean } };
/** Made of wood, whatever armor their rules give them. */
const WOODEN = /FENC|FNC|CRAT|PALET|BOX/i;
/** Stacks of boxes are counted among the trees, see `describeBoxes`. */
const BOXES = /^BOXES/i;
/** Work of a blow that is more than a shell, see `TerrainBreachEvent`. */
const BOMB = 600;
export function isBoxes({ name = "" }: MatchObject): boolean {
    return BOXES.test(name);
}
/** @param figure The model that stood there in the 3D view */
export function describeBoxes(boxes: MatchObject, figure: Figure | undefined): SmallDeath {
    return { ...wear(describeSmallThing(boxes), figure), fabric: "wood" };
}
/** So that exactly what one saw is what breaks. */
function wear(death: SmallDeath, figure: Figure | undefined): SmallDeath {
    return figure && death.look ? { ...death, look: { ...death.look, figure } } : death;
}
/** Fences and other hard scenery that shells break. Such things leave the map without dying, only right after it the match tells that the rock on their cell has broken. */
export class BrokenScenery {
    private gone?: { thing: Overlay; death: SmallDeath };
    constructor(world: VfxWorld, private ctx: VfxContext, private show: (death: SmallDeath, push: Direction) => void) {
        world.on(EventType.ObjectUnspawn, ({ gameObject }: { gameObject: Overlay }) => {
            const { isARock, tiberium, crate } = gameObject.rules ?? {};
            // Boulders have a break of their own, ore is harvested.
            this.gone = gameObject.isOverlay?.() && !isARock && !tiberium && !crate ? { thing: gameObject, death: wear(describeSmallThing(gameObject), ctx.models.findGone(gameObject)) } : undefined;
        });
        world.on(EventType.TerrainBreach, (event: TerrainBreachEvent) => {
            const { gone } = this;
            this.gone = undefined;
            if (event.cause === BreachCause.Rock && gone?.thing.tile === event.center && world.isRevealed(gone.death.x, gone.death.z)) {
                this.shatter(gone.thing, gone.death, event);
            }
        });
    }
    private shatter({ name = "" }: Overlay, death: SmallDeath, { blow, power }: TerrainBreachEvent): void {
        const way = Math.hypot(blow?.x ?? 0, blow?.y ?? 0), angle = this.ctx.random.next() * Math.PI * 2;
        this.show({ ...death, fabric: WOODEN.test(name) ? "wood" : death.fabric, cause: power > BOMB ? "bomb" : "shell" },
            way ? { dirX: blow!.x / way, dirZ: blow!.y / way } : { dirX: Math.cos(angle), dirZ: Math.sin(angle) });
    }
}
