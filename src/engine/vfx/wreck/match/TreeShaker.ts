import type { VfxWorld } from "../../core/VfxContext";
import type { Blast } from "../../core/VfxSignals";
import { isAlight } from "../../fire/match/matchFires";
import type { WreckModule } from "../WreckModule";
import { SEEN_MARGIN, type WreckTools } from "../WreckTools";
import { getLook, getPlace } from "./describe";
import type { MatchObject } from "./matchTypes";
const TILE = 256;
/** Weaker explosions do not move a tree. */
const MIN_POWER = 0.45;
const MAX_REACH = 3;
/** Trees per explosion and per second. */
const MAX_TREES = 6;
/** World units per second. */
const WAVE_SPEED = 1900;
/** The pressure wave of an explosion tears leaves off the trees around it. */
export class TreeShaker {
    /** Trees that may lose leaves right now, fills up over time. */
    private credit = MAX_TREES * 2;
    private map: any;
    constructor(private world: VfxWorld, private tools: WreckTools, private module: WreckModule) {
        this.map = world.game.map;
        const feel = world.guard((blast: Blast) => this.feel(blast));
        tools.ctx.signals.blast.on(feel);
        tools.ctx.signals.gust.on(feel);
    }
    update(dt: number): void {
        this.credit = Math.min(MAX_TREES * 2, this.credit + dt * MAX_TREES);
    }
    private feel({ x, y, z, power }: Blast): void {
        const { ctx, schedule } = this.tools;
        if (power < MIN_POWER || this.credit < 1 || !ctx.view.contains(x, y, z, SEEN_MARGIN) || !this.world.isRevealed(x, z)) {
            return;
        }
        const reach = Math.min(MAX_REACH, Math.round(1 + power * 0.8));
        for (const tree of this.findTrees(Math.floor(x / TILE), Math.floor(z / TILE), reach)) {
            this.credit--;
            const place = { ...getPlace(tree), look: getLook(tree) };
            const distance = Math.hypot(place.x - x, place.z - z);
            const strength = Math.min(1.5, power) * (1 - distance / ((reach + 1.5) * TILE));
            // The model of a tree swings and loses its own leaves.
            schedule.after(distance / WAVE_SPEED, () => ctx.models.shake?.(tree, (place.x - x) / distance, (place.z - z) / distance, strength) || this.module.shakeTree(place, strength));
        }
    }
    private findTrees(rx: number, ry: number, reach: number): MatchObject[] {
        const trees: MatchObject[] = [];
        for (let y = ry - reach; y <= ry + reach; y++) {
            for (let x = rx - reach; x <= rx + reach; x++) {
                const tile = this.map.tiles.getByMapCoords(x, y);
                const objects: MatchObject[] = tile ? this.map.tileOccupation.getObjectsOnTile(tile) : [];
                const tree = objects.find((object) => object.isTerrain() && /^tree/i.test(object.name ?? "") && !isAlight(object, this.world.game));
                if (tree) {
                    trees.push(tree);
                    if (trees.length >= Math.min(MAX_TREES, this.credit)) {
                        return trees;
                    }
                }
            }
        }
        return trees;
    }
}
