import { NotifyDamage } from "@/game/gameobject/trait/interface/NotifyDamage";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { NotifyDestroy } from "@/game/gameobject/trait/interface/NotifyDestroy";
import { BridgeOverlayTypes } from "@/game/map/BridgeOverlayTypes";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { getLandType } from "@/game/type/LandType";
import { getZoneType } from "@/game/gameobject/unit/ZoneType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
/** Percent of health up to which a piece is torn down by the one beside it. */
const CRACKED = 50;
export class BridgeTrait {
    private bridges: any;
    private needsImageUpdate: boolean;
    private dominoHandled: boolean;
    /** Another piece has torn this one down: it takes only those with it that are cracked themselves. */
    private isDragged = false;
    constructor(bridges: any) {
        this.bridges = bridges;
        this.needsImageUpdate = false;
        this.dominoHandled = false;
    }
    [NotifyDamage.onDamage]() {
        this.needsImageUpdate = true;
    }
    [NotifyTick.onTick](e: any) {
        if (this.needsImageUpdate) {
            this.needsImageUpdate = false;
            this.bridges.handlePieceHealthChange(this.bridges.getPieceAtTile(e.tile));
        }
    }
    [NotifyDestroy.onDestroy](s: any, a: any, n: any) {
        const piece = this.bridges.getPieceAtTile(s.tile);
        if (!this.dominoHandled) {
            this.bridges
                .findDominoPieces(piece)
                .filter((e: any) => !e.obj.isDestroyed)
                .forEach((e: any) => {
                // It may have been torn down by the one before it.
                if (!e.obj.isDestroyed) {
                    e.obj.traits.get(BridgeTrait).dominoHandled = true;
                    a.destroyObject(e.obj, n);
                }
            });
        }
        // The road is one slab from pier to pier: it falls with the pieces beside it, and whatever has holes already does not hold beside a gap.
        for (const beside of a.gameOpts?.firmBridges ? [] : [piece.prev, piece.next]) {
            if (beside && !beside.obj.isDestroyed && (!this.isDragged || beside.obj.healthTrait?.health <= CRACKED) &&
                !(beside.obj.isLowBridge() && BridgeOverlayTypes.isLowBridgeHead(beside.obj.overlayId))) {
                const trait = beside.obj.traits.get(BridgeTrait);
                trait.isDragged = true;
                a.destroyObject(beside.obj, n);
            }
        }
        const tiles = a.map.tileOccupation.calculateTilesForGameObject(s.tile, s);
        tiles.forEach((tile: any) => {
            const landType = getLandType(tile.terrainType);
            const landRules = a.rules.getLandRules(landType);
            a.map.getGroundObjectsOnTile(tile).forEach((obj: any) => {
                if (obj.isUnit() &&
                    (obj.onBridge || obj.moveTrait.reservedPathNodes.some((node: any) => node.onBridge === s)) &&
                    !obj.isDestroyed) {
                    if ((s.isLowBridge() && landRules.getSpeedModifier(obj.rules.speedType) > 0) ||
                        (obj.isInfantry() && obj.stance === StanceType.Paradrop)) {
                        if (obj.onBridge) {
                            obj.onBridge = false;
                            obj.zone = getZoneType(landType);
                        }
                        for (const node of obj.moveTrait.reservedPathNodes) {
                            if (node.onBridge === s) {
                                node.onBridge = undefined;
                            }
                        }
                        if (obj.moveTrait.currentWaypoint?.onBridge === s) {
                            obj.moveTrait.currentWaypoint.onBridge = undefined;
                        }
                    }
                    else {
                        if (obj.isInfantry()) {
                            obj.infDeathType = InfDeathType.None;
                        }
                        a.destroyObject(obj, n, true);
                    }
                }
            });
        });
    }
}
