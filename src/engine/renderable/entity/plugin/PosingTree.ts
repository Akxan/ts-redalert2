import { Coords } from "@/game/Coords";
import type { MapSpriteBatchLayer } from "@/engine/renderable/entity/map/MapSpriteBatchLayer";
import { Vector3 } from "three";
/** A tree that a vehicle poses as, see `VehicleDisguisePlugin`. */
export interface TreeLook {
    readonly rules: any;
    readonly art: any;
}
/** Vehicles stand in the middle of their tile, trees belong to its back corner. */
const TO_CORNER = new Vector3(-Coords.LEPTONS_PER_TILE / 2, 0, -Coords.LEPTONS_PER_TILE / 2);
/**
 * Lets the layer of the real trees draw a vehicle that poses as one. Whatever wind, snow and ice do to them happens to it as
 * well, so that nothing gives it away.
 */
export class PosingTree {
    private tree?: object;
    constructor(private readonly unit: any, private readonly layer: MapSpriteBatchLayer | undefined) { }
    /** @returns False if the layer does not know this tree */
    show({ rules, art }: TreeLook): boolean {
        const { unit: { tile, position }, layer } = this;
        if (!this.tree && layer) {
            const tree = {
                name: rules.name, rules, art, tile, position: { worldPosition: position.worldPosition.clone().add(TO_CORNER) },
                getFoundation: () => ({ width: 1, height: 1 }), isTerrain: () => true,
            };
            if (layer.shouldBeBatched(tree)) {
                layer.addObject(tree);
                this.tree = tree;
            }
        }
        return !!this.tree;
    }
    hide(): void {
        if (this.tree) {
            this.layer!.removeObject(this.tree);
            this.tree = undefined;
        }
    }
}
