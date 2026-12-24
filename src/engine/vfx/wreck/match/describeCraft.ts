import { Vector3 } from "three";
import { LocomotorType } from "@/game/type/LocomotorType";
import type { VfxWorld } from "../../core/VfxContext";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Craft } from "../death/aircraft/CrashScene";
import type { CraftKind } from "../death/aircraft/fates";
import type { MatchObject } from "./matchTypes";
/** Whatever hovers without rotors and has so many hit points is an airship. */
const AIRSHIP_STRENGTH = 1000;
export function getCraftKind({ rules = {}, art }: MatchObject): CraftKind {
    if (art?.rotors?.length) {
        return "helicopter";
    }
    return rules.locomotor !== LocomotorType.Jumpjet ? "plane" : (rules.strength ?? 0) >= AIRSHIP_STRENGTH ? "airship" : "helicopter";
}
/** An aircraft of the match that was shot down. */
export function describeCraft(object: MatchObject, { renderableManager }: VfxWorld, random: VfxRandom, isHidden: () => boolean): Craft {
    const drawn = renderableManager?.getRenderableByGameObject(object);
    return {
        // The match has its nose up and its left side down for positive angles.
        kind: getCraftKind(object), pitch: -(object.pitch ?? 0), roll: -(object.roll ?? 0),
        get place() {
            return object.position.worldPosition;
        },
        get isFalling() {
            return !!object.isSpawned;
        },
        get isHidden() {
            return isHidden();
        },
        hide() {
            if (drawn?.poseObj) {
                drawn.poseObj.visible = false;
                drawn.crashElsewhere();
            }
        },
        explode({ x, y, z }) {
            const { explosion = [] } = object.rules ?? {};
            if (drawn && explosion.length) {
                renderableManager.createTransientAnim(random.pick(explosion), (anim: { setPosition(position: Vector3): void }) => anim.setPosition(new Vector3(x, y, z)));
            }
        },
    };
}
