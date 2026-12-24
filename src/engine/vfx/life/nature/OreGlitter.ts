import { OreOverlayTypes } from "@/game/map/OreOverlayTypes";
import type { GroundObject } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../Facade";
import type { LifeTypes } from "../LifeTypes";
import type { Mood } from "./Mood";
import type { Scout } from "./Scout";
interface OreObject extends GroundObject {
    isTiberium?(): boolean;
    overlayId: number;
    /** 0 = a few crumbs, 11 = a heap */
    value: number;
}
/** How often each tile is looked at. */
const TURNS_PER_MINUTE = 4;
const GEM_COLORS = ["electric", "toxic", "steam", "blood"];
const point: Point = { x: 0, y: 0, z: 0 };
/** Now and then the sun meets a facet of ore or of a gem. */
export class OreGlitter {
    private gemRows: number[];
    private goldRow: number;
    constructor(private ctx: VfxContext, private types: LifeTypes, private scout: Scout) {
        this.gemRows = GEM_COLORS.map((name) => ctx.palette.row(name));
        this.goldRow = ctx.palette.row("gold");
    }
    update(dt: number, { gloom }: Mood): void {
        const { random } = this.ctx;
        for (let i = this.scout.countSearches(TURNS_PER_MINUTE, dt); i > 0; i--) {
            const tile = this.scout.pick(point) ? this.scout.tileAt(point.x, point.z) : undefined;
            const ore = tile && (this.scout.objectsOn(tile) as OreObject[]).find((object) => object.isOverlay() && object.isTiberium?.());
            if (ore) {
                const isGem = OreOverlayTypes.isCruentus(ore.overlayId);
                // Ore needs the sun, gems still catch the last light.
                if (random.chance(1 - gloom * (isGem ? 0.5 : 0.95))) {
                    this.shine(isGem ? random.pick(this.gemRows) : this.goldRow, ore.value);
                }
            }
        }
    }
    private shine(row: number, value: number): void {
        const { random, particles } = this.ctx;
        particles.spawn(this.types.glint, point.x, point.y + random.range(6, 16 + value * 4), point.z, 0, 0, 0, 1, row, random.range(0.8, 1.5));
    }
}
