import * as THREE from "three";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LandType } from "@/game/type/LandType";
import type { VfxWorld } from "../../core/VfxContext";
import type { Movement } from "../../hits/body/movement";
import { PIXEL_ASIDE } from "../ScreenLine";
import type { Victim } from "./Current";
/** How far somebody trembles, in world units and radians, and how often in a second. */
const WAY = 2.8;
const LEAN = 0.08;
const BEATS = 13;
/** Movements of which only a few moments are shown, to and fro: on land he stiffens and jerks, in the water his arms fly up. */
const ON_LAND = { clip: "Die4", from: 0.1, to: 0.5 } as const;
const IN_WATER = { clip: "WetDie1", from: 0.04, to: 0.2 } as const;
const ANIMAL = { clip: "Die1", from: 0.08, to: 0.24 } as const;
const TAU = Math.PI * 2;
const axis = new THREE.Vector3(), turn = new THREE.Quaternion();
/** People and animals under current: every muscle pulls at once, and they cannot let go. Comes after the module for hits, whose reaction it puts off. */
export class Cramps {
    constructor(private readonly world: VfxWorld) { }
    /**
     * @param since Seconds since the current has got to him, below 0 as long as it is on its way
     * @param force 0 to 1, how much of it runs through him now
     * @param isSolid In the 3D view he can lean, a picture only moves to and fro
     */
    hold({ obj, seed }: Victim, since: number, force: number, isSolid: boolean): void {
        const isPerson = obj.isInfantry();
        if (!obj.isSpawned || !(isPerson || obj.rules?.organic)) {
            return;
        }
        const drawn = this.world.renderableManager.getRenderableByGameObject(obj), pose: THREE.Object3D | undefined = drawn?.poseObj;
        if (!pose) {
            return;
        }
        if (since < 0) {
            // In the match he was hurt at once. One sees it when the current is there.
            drawn.movement = undefined;
            return;
        }
        const beat = since * BEATS * TAU;
        if (isPerson && force > 0.12 && !drawn.movement) {
            // A beach is water to the match, but there he stands on his feet.
            const { clip, from, to } = obj.zone === ZoneType.Water && obj.tile?.landType !== LandType.Beach ? IN_WATER : obj.rules?.isHuman === false ? ANIMAL : ON_LAND;
            drawn.movement = { clip, share: from + (to - from) * (0.5 + 0.5 * Math.sin(beat * 0.31 + seed * TAU)) } satisfies Movement;
        }
        const way = Math.sin(beat + seed * 9) * WAY * force;
        if (isSolid) {
            pose.position.x += way * Math.cos(seed * TAU);
            pose.position.z += way * Math.sin(seed * TAU);
            axis.set(Math.sin(seed * TAU), 0, Math.cos(seed * TAU));
            pose.quaternion.premultiply(turn.setFromAxisAngle(axis, Math.sin(beat * 1.37 + seed * 20) * LEAN * force));
        }
        else {
            // One pixel to the side.
            const aside = Math.sign(way) * PIXEL_ASIDE;
            pose.position.x += aside;
            pose.position.z -= aside;
        }
        pose.updateMatrix();
    }
}
