import { EventType } from "@/game/event/EventType";
import { Ring, type GroundZero } from "../../core/GroundZeros";
import { burnt, type PieceModel } from "../../core/pieces/LoosePiece";
import { sweptRuins } from "../../core/sweptRuins";
import type { VfxWorld } from "../../core/VfxContext";
import type { WreckTools } from "../WreckTools";
import { describeFootprint, getFabric } from "./describe";
import type { MatchObject } from "./matchTypes";
const TILE = 256;
/** Share of its tiles on which something still sticks out of the ground, and share of the height of that which is in it. */
const STUMPS = 0.45;
const DEEP = [0.3, 0.6] as const;
/** World units that a stump can be away from the middle of its tile. */
const ASIDE = 70;
/** Black remains of its walls. */
const STUMP_MODELS: readonly PieceModel[] = burnt([
    { model: "PC_BRICKS_CORNER", size: 2.3 }, { model: "PC_CONCRETE4", size: 1.7 }, { model: "PC_BRICKS_CORNER", size: 1.7 }, { model: "PC_CONCRETE1", size: 2 },
], 0.95);
/**
 * The match leaves the rubble of many houses on the map for ever. Where one of the strongest explosions has razed everything,
 * nothing of it is shown any more, whether it fell just now or long ago. As nobody can build there, some black stumps show why.
 */
export class RuinSweep {
    constructor(private world: VfxWorld, private tools: WreckTools) {
        const { zeros } = tools.ctx;
        zeros.onStrike.on((zero) => this.sweep(zero));
        world.on(EventType.ObjectDestroy, ({ target }: { target: MatchObject }) => {
            const { x, z } = target.position.worldPosition;
            // What has survived in the hole and falls later goes down with the ground below it.
            if (target.isBuilding() && target.rules?.leaveRubble && zeros.all.some((zero) => zero.ringAt(x, z) === Ring.Core)) {
                this.take(target);
            }
        });
    }
    private sweep({ x, z, flat }: GroundZero): void {
        const { map } = this.world.game;
        const ruins = new Set<MatchObject>();
        for (let rx = Math.floor((x - flat) / TILE); rx * TILE < x + flat; rx++) {
            for (let ry = Math.floor((z - flat) / TILE); ry * TILE < z + flat; ry++) {
                const tile = Math.hypot((rx + 0.5) * TILE - x, (ry + 0.5) * TILE - z) < flat ? map.tiles.getByMapCoords(rx, ry) : undefined;
                for (const object of tile ? map.tileOccupation.getObjectsOnTile(tile) : []) {
                    if (object.isBuilding() && object.isDestroyed) {
                        ruins.add(object);
                    }
                }
            }
        }
        ruins.forEach((ruin) => this.take(ruin));
    }
    private take(ruin: MatchObject): void {
        if (sweptRuins.has(ruin)) {
            return;
        }
        this.hide(ruin);
        const { ctx: { random, ground, decals, palette }, rubble } = this.tools;
        const { x: left, z: top, width, depth } = describeFootprint(ruin);
        const sprite = rubble.heaps[getFabric(ruin)];
        for (let x = left + TILE / 2; x < left + width; x += TILE) {
            for (let z = top + TILE / 2; z < top + depth; z += TILE) {
                const px = x + random.spread(ASIDE), pz = z + random.spread(ASIDE);
                if (random.chance(width * depth > TILE * TILE ? STUMPS : 1) && !ground.isWater(px, pz)) {
                    decals.add({
                        sprite, image: random.int(0, sprite.variants - 1), palette: palette.row("smoke"), size: 0.5,
                        x: px, y: ground.groundY(px, pz), z: pz, models: STUMP_MODELS, deep: random.range(...DEEP),
                    });
                }
            }
        }
    }
    private hide(ruin: MatchObject): void {
        const { ground } = this.tools.ctx;
        sweptRuins.add(ruin);
        ground.flatten(ruin as Parameters<typeof ground.flatten>[0]);
        // The classic view does not look again at what has been dead for long.
        const picture = this.world.renderableManager?.getRenderableByGameObject(ruin)?.rubbleObj?.get3DObject();
        if (picture) {
            picture.visible = false;
        }
    }
}
