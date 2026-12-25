import type { SeenStone } from "@/engine/view3d/ground/ore/OreField";
import { OreOverlayTypes } from "@/game/map/OreOverlayTypes";
import { WeatherKind } from "../../WeatherInfo";
import type { GroundObject } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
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
/** The same while the view goes round by one radian: one facet after the other throws the sun at the viewer. */
const TURNS_PER_RADIAN = 0.45;
const GEM_COLORS = ["electric", "toxic", "steam", "blood"];
/** World units around a place on the ground in which a stone may shine, and the smallest one that does. */
const REACH = 72, LEAST_SIZE = 13;
/** Width of a stone whose glint is as large as the picture of it. */
const USUAL_SIZE = 26;
/** Below a closed sky no ray of the sun gets through, and gems have only this share of their glints left. */
const OVERCAST: ReadonlySet<WeatherKind> = new Set([
    WeatherKind.Rain, WeatherKind.Storm, WeatherKind.Fog, WeatherKind.Snow, WeatherKind.Sand, WeatherKind.Hail, WeatherKind.Blizzard, WeatherKind.FreezingRain, WeatherKind.Tornado,
]);
const GEMS_WITHOUT_SUN = 0.2;
const point: Point = { x: 0, y: 0, z: 0 };
/** Now and then the sun meets a facet of ore or of a gem. */
export class OreGlitter {
    private gemRows: number[];
    private goldRow: number;
    private yaw = 0;
    /** The brightest stone around the place that is looked at. */
    private readonly best = { x: 0, y: 0, z: 0, size: 0, look: 0, light: 0 };
    constructor(private ctx: VfxContext, private types: LifeTypes, private scout: Scout) {
        this.gemRows = GEM_COLORS.map((name) => ctx.palette.row(name));
        this.goldRow = ctx.palette.row("gold");
    }
    update(dt: number, mood: Mood): void {
        if (viewFrame.isSolid) {
            this.lookAtStones(dt, mood);
            return;
        }
        const { random } = this.ctx, { gloom } = mood;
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
    /** In the 3D view every stone is there by itself, and the light comes from its top. */
    private lookAtStones(dt: number, { gloom }: Mood): void {
        const { ctx: { ore, random, particles, weather }, scout, best } = this, yaw = viewFrame.uniforms.uGround.value.x;
        const sun = OVERCAST.has(weather.kind) ? Math.max(0, 1 - weather.intensity * 2) : 1;
        const turned = Math.abs(2 * Math.sin((yaw - this.yaw) / 2));
        this.yaw = yaw;
        for (let i = scout.countSearches(TURNS_PER_MINUTE + (60 / dt) * TURNS_PER_RADIAN * turned, dt); i > 0; i--) {
            if (!scout.pick(point) || !ore.richnessAt(point.x, point.z)) {
                continue;
            }
            const { stones, gems } = ore;
            best.light = 0;
            gems?.forEachStone(point.x, point.z, REACH, this.compare);
            const isGem = best.light > 0, cover = (isGem ? gems : stones)?.cover;
            if (!isGem) {
                stones?.forEachStone(point.x, point.z, REACH, this.compare);
            }
            // Ore needs the sun, gems still catch the last light. Snow and dust take it from both.
            if (best.light && random.chance((1 - gloom * (isGem ? 0.5 : 0.95)) * (isGem ? Math.max(GEMS_WITHOUT_SUN, sun) : sun) * (1 - cover!.snow) * (1 - 0.8 * cover!.dust))) {
                const size = Math.min(1.5, Math.max(0.5, best.size / USUAL_SIZE)) * random.range(0.8, 1.1);
                particles.spawn(this.types.glint, best.x, best.y, best.z, 0, 0, 0, 1, isGem ? this.gemRows[best.look] : this.goldRow, size);
            }
        }
    }
    private readonly compare = ({ x, y, z, size, shine, look }: SeenStone): void => {
        const { best } = this, light = size < LEAST_SIZE ? 0 : size * shine * this.ctx.random.range(0.3, 1);
        if (light > best.light) {
            best.x = x;
            best.y = y;
            best.z = z;
            best.size = size;
            best.look = look;
            best.light = light;
        }
    };
    private shine(row: number, value: number): void {
        const { random, particles } = this.ctx;
        particles.spawn(this.types.glint, point.x, point.y + random.range(6, 16 + value * 4), point.z, 0, 0, 0, 1, row, random.range(0.8, 1.5));
    }
}
