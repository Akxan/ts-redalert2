import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { RampName } from "@/engine/view3d/model/MasterPalette";
import { getSurface } from "@/engine/view3d/model/ModelSurface";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { HitSource } from "../HitSource";
import type { SurfacePoint, TargetState } from "../HitState";
import type { Struck } from "../HitSurfaces";
import { HIT_TABLE, type HitRow } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import { findRamp, isLeaf } from "../matter";
import type { MatterHits } from "../MatterHits";
import type { Blow } from "../MatchBlows";
import { isBullet } from "../model/traces";
import { findTrunks } from "../model/trunks";
import { Swaying } from "./Swaying";
/** Things that keep their marks at the same time, whichever were hit last. */
const MOST_MARKED: Record<EffectsQuality, number> = {
    [EffectsQuality.Auto]: 0,
    [EffectsQuality.Minimal]: 0,
    [EffectsQuality.Low]: 10,
    [EffectsQuality.Medium]: 24,
    [EffectsQuality.High]: 48,
    [EffectsQuality.Ultra]: 80,
};
/** Seconds from one bullet of a burst to the next. */
const BURST_PAUSE = 0.05;
/** Radians by which the shell of a tank bends a tree, and how much less a bullet does. */
const LEAN = 0.055;
const BULLET_LEAN = 0.14;
/** Leaves that such a shell shakes off, and clumps of snow. */
const LEAVES = 16;
const CLUMPS = 9;
/** Snow lies thick enough on a tree to come down. */
const SNOWY = 0.2;
/** Share of the snow that a hard blow shakes off, and seconds until it lies there again while it snows. */
const SHAKEN = 0.7;
const REFILL = 160;
/** Where the crown of a tree is, as shares of its height, and of its half width where most of its leaves are. */
const CROWN = [0.42, 0.92] as const;
const CROWN_WIDTH = 0.62;
type Foliage = "green" | "dry" | "snowy";
/** Colours of leaves that are not green any more, and of blossoms and snow. */
const DRY: ReadonlySet<RampName | undefined> = new Set<RampName>(["sand", "gold", "orange", "timber", "wood", "terracotta", "red", "brick"]);
const LIGHT: ReadonlySet<RampName | undefined> = new Set<RampName>(["white", "cream"]);
/** Every such triangle of a tree is looked at to learn the colour of its leaves. */
const SAMPLE = 5;
const foliages = new WeakMap<LoadedModel, Foliage | "none">();
/** What stands around on the map: walls, fences, bridges, trees, poles, signs. The match only counts their hit points, the 3D view shows where and by what they were hit. */
export class StandingHits {
    private readonly swaying = new Swaying();
    /** The one that was hit last is the last one. */
    private readonly marked = new Set<HitTarget>();
    /** World units above its foot at which something was hit last. */
    private readonly heights = new WeakMap<object, number>();
    /** Share of the snow that has fallen off a tree. */
    private readonly bare = new Map<Figure, number>();
    private most = 0;
    constructor(private readonly tools: HitTools, private readonly matter: MatterHits) { }
    applyQuality({ tier }: QualityProfile): void {
        this.most = MOST_MARKED[tier];
        this.forgetOldest(this.most);
    }
    /** @returns False for everything that is shown as a picture */
    strike(blow: Blow): boolean {
        const { surfaces, timeline, hits } = this.tools, { target, source, health, delay, isBlocked, force, dx, dz } = blow, figure = surfaces.getFigure(target);
        if (!figure) {
            return false;
        }
        const row = HIT_TABLE[source], first = source === HitSource.Radiation ? undefined : surfaces.find(target, blow, 0, row.step);
        if (!first) {
            return true;
        }
        if (!blow.fromAbove && !blow.isSplash) {
            this.heights.set(target, first.y - figure.place.y);
        }
        if (health <= 0 || !target.isSpawned) {
            // Whoever shows how it breaks asks for that place.
            return true;
        }
        const state = hits.open(target);
        state.health = health;
        this.marked.delete(target);
        this.forgetOldest(this.most - 1);
        this.marked.add(target);
        for (let i = 0; i < row.count; i++) {
            const point = (i ? surfaces.find(target, blow, i, row.step) : first)?.point;
            if (point) {
                timeline.after(delay + i * BURST_PAUSE, () => this.land(blow, row, point, state));
            }
        }
        const strength = isBlocked ? 0 : row.push * (0.35 + 0.75 * force) * (isBullet(source) ? BULLET_LEAN : 1);
        if (strength > 0) {
            timeline.after(delay, () => target.isSpawned && this.shake(target, dx, dz, strength));
        }
        return true;
    }
    /** A blow or the pressure of an explosion goes through something that stands on one foot. @param strength 1 = the shell of a tank */
    shake(thing: object, dx: number, dz: number, strength: number): void {
        const { surfaces, ctx: { models } } = this.tools, figure = surfaces.getFigure(thing), kind = figure?.model.def.kind;
        if (!figure || !(dx || dz) || !(kind === "wall" ? isLight(figure) : findTrunks(figure.model, getSurface(figure.model, figure.state, models.isSimple)).length)) {
            return;
        }
        this.swaying.push(thing, figure, dx, dz, LEAN * Math.min(2, strength));
        if (kind === "tree") {
            this.shed(figure, Math.min(1.6, strength));
        }
    }
    /** Where something was hit last, in world units above its foot. */
    findHeight(thing: object): number | undefined {
        return this.heights.get(thing);
    }
    /** Call it once per frame. */
    update(dt: number): void {
        const { surfaces, hits, coats, ctx: { weather } } = this.tools;
        this.swaying.update(dt, (thing, figure) => surfaces.getFigure(thing) === figure);
        for (const target of this.marked) {
            const state = hits.find(target), figure = surfaces.getFigure(target), health = target.healthTrait?.health ?? 0;
            if (!state || !target.isSpawned) {
                this.forget(target);
                continue;
            }
            if (health > state.health) {
                // An engineer has mended a bridge.
                hits.mend(target, health);
            }
            if (figure?.isInView) {
                coats.paint(target, figure, state.marks, "concrete", hits.now);
            }
        }
        for (const [figure, share] of this.bare) {
            const left = share - (dt > 0 ? dt * weather.snowfall / REFILL : 0);
            // Less than 0 stands for the snow on everything around.
            figure.snow = left > 0 && weather.snow > SNOWY ? weather.snow * (1 - left) : -1;
            left > 0 && weather.snow > SNOWY ? this.bare.set(figure, left) : this.bare.delete(figure);
        }
    }
    forget(target: HitTarget): void {
        if (this.marked.delete(target)) {
            this.tools.coats.forget(target);
            this.tools.hits.forget(target);
        }
    }
    dispose(): void {
        this.swaying.clear();
        this.marked.clear();
        this.bare.clear();
    }
    private forgetOldest(most: number): void {
        for (const target of this.marked) {
            if (this.marked.size <= Math.max(0, most)) {
                return;
            }
            this.forget(target);
        }
    }
    private land(blow: Blow, row: HitRow, point: SurfacePoint, state: TargetState): void {
        const { surfaces } = this.tools, { target } = blow, struck: Struck | undefined = target.isSpawned ? surfaces.show(target, point) : undefined;
        if (struck) {
            this.matter.land(blow, row, struck, state);
        }
    }
    /** Leaves come off the whole crown, and the snow on it slides down in clumps and as a cloud. */
    private shed(figure: Figure, strength: number): void {
        const { ctx: { random, particles, kit, palette, weather, amount }, types: { debris } } = this.tools, { model, place, scale } = figure;
        const [minX, , minZ, maxX, maxY, maxZ] = model.def.bounds, foliage = findFoliage(model), wide = (maxX - minX + maxZ - minZ) / 4 * scale * CROWN_WIDTH, high = maxY * scale;
        const spawn = (count: number, show: (x: number, y: number, z: number) => void) => {
            for (let n = amount(count); n > 0; n--) {
                const angle = random.next() * Math.PI * 2, reach = Math.sqrt(random.next()) * wide;
                show(place.x + Math.cos(angle) * reach, place.y + high * random.range(...CROWN), place.z + Math.sin(angle) * reach);
            }
        };
        if (foliage !== "none") {
            // Wet leaves stick.
            spawn(LEAVES * strength * (1 - 0.4 * weather.wetness), (x, y, z) => particles.spawn(debris.leaf[foliage], x, y, z, random.spread(90), random.range(-40, 40), random.spread(90)));
        }
        const snow = figure.snow < 0 ? weather.snow : figure.snow;
        if (snow > SNOWY) {
            const row = palette.row("snow");
            spawn(CLUMPS * strength * snow, (x, y, z) => particles.spawn(kit.chip, x, y, z, random.spread(40), random.range(-60, 0), random.spread(40), 1.3, row));
            spawn(CLUMPS * 0.7 * strength * snow, (x, y, z) => particles.spawn(kit.dust, x, y, z, random.spread(50), random.range(-70, -10), random.spread(50), 1, row));
            const known = this.bare.get(figure) ?? 0;
            this.bare.set(figure, Math.max(known, known + (1 - known) * Math.min(1, strength) * SHAKEN));
        }
    }
}
/** Fences of boards, wire and bars shake, walls of stone and sandbags do not. */
function isLight({ model: { def: { bounds } } }: Figure): boolean {
    return Math.min(bounds[3] - bounds[0], bounds[5] - bounds[2]) < 30;
}
/** What falls off a tree, by the colour of most of its leaves. */
function findFoliage(model: LoadedModel): Foliage | "none" {
    let foliage = foliages.get(model);
    if (!foliage) {
        const { index: { array: corners }, attributes: { aPart: { array: parts }, aTexel: { array: texels } }, picture } = model.source, { data, width } = picture.image as { data: ArrayLike<number>; width: number };
        const [first, count] = model.range("", "detail"), counts: Record<Foliage, number> = { green: 0, dry: 0, snowy: 0 };
        for (let i = first; i < first + count; i += SAMPLE * 3) {
            const vertex = corners[i];
            if (isLeaf(parts[vertex * 4 + 1])) {
                const ramp = findRamp(data[(Math.floor(texels[vertex * 2 + 1]) * width + Math.floor(texels[vertex * 2])) * 2]);
                counts[DRY.has(ramp) ? "dry" : LIGHT.has(ramp) ? "snowy" : "green"]++;
            }
        }
        const { green, dry, snowy } = counts;
        foliages.set(model, (foliage = !(green + dry + snowy) ? "none" : green >= Math.max(dry, snowy) ? "green" : dry >= snowy ? "dry" : "snowy"));
    }
    return foliage;
}
