import type { VfxFrame } from "../../core/VfxContext";
import { ironclad } from "../../iron/ironclad";
import { getDustRow, getFabricTypes, getMaterial } from "../../wreck/death/fabric";
import { getFabric } from "../../wreck/match/describe";
import { Condition, isLoose, MarkKind, type HitMark, type SurfacePoint, type TargetState } from "../HitState";
import { HitSource } from "../HitSource";
import type { Struck } from "../HitSurfaces";
import { Force, getForceLevel, HIT_TABLE, type HitRow } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { MatterHits } from "../MatterHits";
import type { HitTarget } from "../matchTypes";
import type { Blow } from "../MatchBlows";
import { glance } from "../sparks";
import { HouseDamage } from "./HouseDamage";
import { isSmallThing } from "./smallThings";
import { WallDecay } from "./WallDecay";
import { WallMarks } from "./WallMarks";
import type { Room, WallModel } from "./WallModel";
import { defineWallSprites } from "./wallSprites";
/** Seconds from one bullet of a burst to the next. */
const BURST_PAUSE = 0.06;
/** How much wall a mark needs around its middle. */
const ROOM: Partial<Record<MarkKind, Room>> = {
    [MarkKind.Blood]: { side: 2, above: 2, below: 4 }, [MarkKind.Graze]: { side: 1, above: 1, below: 1 }, [MarkKind.Pit]: { side: 3, above: 3, below: 3 },
    [MarkKind.Scorch]: { side: 6, above: 14, below: 4 }, [MarkKind.Arc]: { side: 7, above: 7, below: 7 },
    [MarkKind.Dent]: { side: 4, above: 4, below: 4 }, [MarkKind.Crack]: { side: 3, above: 8, below: 8 },
    [MarkKind.Melt]: { side: 8, above: 5, below: 7 }, [MarkKind.Hole]: { side: 5, above: 6, below: 6 },
    [MarkKind.Gap]: { side: 9, above: 9, below: 8 },
    [MarkKind.Cable]: { side: 1, above: 2, below: 10 }, [MarkKind.Cloth]: { side: 2, above: 3, below: 4 }, [MarkKind.Leak]: { side: 1, above: 1, below: 12 },
};
/** Smaller marks that take its place where there is no room. */
const SMALLER: Partial<Record<MarkKind, MarkKind>> = {
    [MarkKind.Gap]: MarkKind.Hole, [MarkKind.Hole]: MarkKind.Dent, [MarkKind.Dent]: MarkKind.Pit, [MarkKind.Pit]: MarkKind.Graze,
    [MarkKind.Melt]: MarkKind.Pit, [MarkKind.Arc]: MarkKind.Pit, [MarkKind.Crack]: MarkKind.Pit,
};
/** What hangs or runs out of a breach. Steel sheds have no curtains. */
const STEEL_ENDS = [MarkKind.Cable, MarkKind.Leak];
const LOOSE_ENDS = [...STEEL_ENDS, MarkKind.Cloth];
/** The chance for it, and the most of it on one building. */
const LOOSE_END = 0.45;
const MOST_LOOSE = 4;
/** What hits leave that nobody has seen. A shell that has gone through leaves soot around its hole. */
const OLD_HITS = [[MarkKind.Pit], [MarkKind.Crack], [MarkKind.Scorch], [MarkKind.Dent], [MarkKind.Scorch, MarkKind.Hole]];
/** World units around a wall that lightning strikes in which lights flicker, and for how long. */
const SHOCK_RADIUS = 1500;
const SHOCK_SECONDS = 1.8;
/** Pushes that let the dust run out of all joints and that bring parts of the roof down, and how many of them. */
const QUAKE = 0.45;
const LANDSLIDE = 0.75;
const SLIDING_PARTS = 5;
/** Places on a wall that one of the strongest explosions blackens, besides one for every cell of its sides. */
const SEARED = 7;
/** Hits on buildings: what breaks out of the wall, what stays there, and what the damage does afterwards. */
export class WallHits {
    private marks: WallMarks;
    private decay: WallDecay;
    private readonly house: HouseDamage;
    /** @param matter What hits do to models, whose materials are known */
    constructor(private tools: HitTools, private readonly matter: MatterHits) {
        const { ctx, layer } = tools;
        this.marks = new WallMarks(layer, defineWallSprites(ctx.sprites), ctx.palette.row("master"), ctx.wind);
        this.decay = new WallDecay(tools);
        this.house = new HouseDamage(tools, matter);
    }
    strike(blow: Blow, state: TargetState): void {
        const { surfaces, timeline } = this.tools;
        const { target, delay, isBlocked } = blow;
        const row = HIT_TABLE[blow.source];
        this.matter.irradiate(blow, state);
        const count = isBlocked ? 1 : row.count;
        for (let i = 0; i < count; i++) {
            const struck = surfaces.find(target, blow, i, row.step);
            if (struck) {
                timeline.after(delay + i * BURST_PAUSE, () => this.land(blow, row, struck, state));
            }
        }
        if (!isBlocked && row.push * blow.force > QUAKE && (target.wallTrait || !isSmallThing(target, surfaces.getFigure(target)))) {
            this.shake(target, row.push * blow.force);
        }
        if (!isBlocked) {
            this.sear(blow);
        }
        state.burning = Math.max(state.burning, row.burning ? row.burning * 1.6 : 0);
        state.shocked = Math.max(state.shocked, row.shocked ?? 0);
    }
    /** The heat of the strongest explosions blackens the walls towards them and leaves no window whole. */
    private sear(blow: Blow): void {
        const { ctx: { zeros, random, kit, palette, particles, amount }, surfaces, timeline } = this.tools;
        const { target } = blow, { x, z } = target.position.worldPosition;
        const zero = zeros.findFresh(x, z);
        if (!zero || target.wallTrait) {
            return;
        }
        const { width, height } = target.art?.foundation ?? { width: 1, height: 1 };
        const near = 1 - 0.6 * Math.min(1, zero.distanceTo(x, z) / zero.reach);
        for (let i = Math.round((SEARED + width + height) * near); i > 0; i--) {
            const struck = surfaces.find(target, blow, SEARED * i, 0);
            timeline.after(zero.delayAt(x, z) + random.next() * 0.1, () => {
                if (!struck || !target.isSpawned) {
                    return;
                }
                this.mark(target, struck.point, i % 5 ? MarkKind.Scorch : random.pick(LOOSE_ENDS), random.range(1.1, 1.8), 0);
                for (let n = amount(2); n > 0; n--) {
                    particles.spawn(kit.chip, struck.x, struck.y, struck.z, struck.outX * 200 + random.spread(180), random.range(0, 200), struck.outZ * 200 + random.spread(180), 1, palette.row("steam"));
                }
            });
        }
    }
    /**
     * Marks of hits that nobody has seen, for buildings that come into view damaged.
     * @param count Marks, not hits: made anew on another picture of the building they stay as many
     */
    wear(target: HitTarget, count: number): void {
        const { ctx: { random }, surfaces } = this.tools;
        for (let left = count; left > 0;) {
            const kinds = random.pick(OLD_HITS).slice(-left);
            const angle = random.next() * Math.PI * 2;
            const struck = surfaces.find(target, { dx: Math.cos(angle), dz: Math.sin(angle), fromAbove: false }, left);
            if (struck && !this.matter.wear(target, struck)) {
                kinds.forEach((kind) => this.mark(target, struck.point, kind, 1, 0));
            }
            left -= kinds.length;
        }
    }
    mend(target: HitTarget, marks: readonly HitMark[]): void {
        const { ctx, surfaces, types } = this.tools;
        const dust = types.getCloudRow(getFabric(target));
        for (const mark of marks.slice(0, 2)) {
            const place = surfaces.show(target, mark);
            if (place) {
                const { x, y, z } = place;
                ctx.kit.burst(types.crackle, ctx.amount(5), x, y, z, 160, 200);
                ctx.kit.burst(types.wallDust[0], ctx.amount(3), x, y, z, 60, 40, 1, dust);
                ctx.signals.mend.emit({ x, y, z, material: getMaterial(getFabric(target)) });
            }
        }
    }
    update(target: HitTarget, state: TargetState, { dt }: VfxFrame): void {
        const { ctx, surfaces, hits, coats, hangings } = this.tools;
        const figure = surfaces.getFigure(target);
        const wall = figure ? undefined : surfaces.getWall(target);
        if (!(figure || wall) || target.warpedOutTrait?.isActive()) {
            return;
        }
        const { x, z } = target.position.worldPosition;
        const fabric = getFabric(target);
        const light = ctx.light.tintAt(x, z);
        if (figure) {
            coats.paint(target, figure, state.marks, fabric, hits.now);
            for (const mark of state.marks) {
                if (mark.kind === MarkKind.Cable || mark.kind === MarkKind.Cloth) {
                    hangings.hang(target, mark, surfaces.show(target, mark)!, dt, false);
                }
            }
            this.house.update(target, figure, state, dt);
        }
        else {
            this.marks.draw(wall!, fabric, state, hits.now, light);
        }
        if (dt > 0) {
            this.decay.update(target, fabric, state, dt);
        }
    }
    /** Whether nothing of it moves by itself, see `HullHits.rests`. */
    rests(_target: HitTarget, { marks }: TargetState): boolean {
        return !this.tools.coats.isLate && !marks.some(isLoose);
    }
    private land(blow: Blow, row: HitRow, struck: Struck, state: TargetState): void {
        const { ctx, types } = this.tools;
        const { target, force, isBlocked, source } = blow;
        if (!target.isSpawned) {
            return;
        }
        if (isBlocked && ironclad.repel(this.tools, struck, blow, row)) {
            return;
        }
        if (this.matter.land(blow, row, struck, state)) {
            this.house.strike(blow, row, struck, state);
            this.tools.hangings.push(target, blow.dx, blow.dz, row.push * force);
            return;
        }
        const { x, y, z } = struck;
        const fabric = getFabric(target);
        if (row.push > 0) {
            ctx.signals.strike.emit({ x, y, z, force, isBlocked, material: getMaterial(fabric), source, isSplash: blow.isSplash, fabric });
        }
        if (isBlocked) {
            glance(this.tools, struck, blow, row);
            return;
        }
        const { random } = ctx;
        const level = getForceLevel(force);
        const heat = row.heat * (0.6 + 0.4 * force);
        const kind = row.marks[Math.min(Force.Heavy, level + (state.condition === Condition.Dying && level > 0 ? 1 : 0))];
        if (row.soot > 0.5 && level !== Force.Graze) {
            this.mark(target, struck.point, MarkKind.Scorch, row.soot, 0);
        }
        const mark = this.mark(target, struck.point, kind, row.size, heat);
        const isBreach = mark?.kind === MarkKind.Hole || mark?.kind === MarkKind.Gap;
        if (level !== Force.Graze && isBreach && random.chance(0.5)) {
            this.mark(target, struck.point, MarkKind.Crack, 1, 0);
        }
        if (isBreach && !target.wallTrait && random.chance(LOOSE_END + 0.12 * state.condition) && state.marks.filter(isLoose).length < MOST_LOOSE) {
            this.mark(target, struck.point, random.pick(fabric === "steel" ? STEEL_ENDS : LOOSE_ENDS), 1, 0);
        }
        this.crumble(struck, blow, row, state, isBreach);
        if (source === HitSource.Tesla) {
            ctx.kit.burst(types.crackle, ctx.amount(8), x, y, z, 260, 300);
            ctx.signals.surge.emit({ x, z, radius: SHOCK_RADIUS, seconds: SHOCK_SECONDS });
        }
    }
    private mark(target: HitTarget, point: SurfacePoint, kind: MarkKind, size: number, heat: number): HitMark | undefined {
        const { hits, surfaces, ctx: { random } } = this.tools;
        const put = (place: SurfacePoint, fitting: MarkKind) =>
            hits.mark(target, { ...place, kind: fitting, size, turn: random.spread(0.4), heat, seed: random.int(0, 1e6) });
        if (surfaces.getFigure(target)) {
            return put(point, kind);
        }
        const wall = surfaces.getWall(target);
        for (let next: MarkKind | undefined = kind; wall && next !== undefined; next = SMALLER[next]) {
            const room = ROOM[next], place = room && findRoom(wall, point, room);
            if (place) {
                return put(place, next);
            }
        }
        return undefined;
    }
    /** Dust, chips, bricks and glass fall out of the wall. */
    private crumble({ x, y, z, outX, outY, outZ }: Struck, { target, force, source }: Blow, row: HitRow, state: TargetState, isBreach: boolean): void {
        if (source === HitSource.Flame) {
            return;
        }
        const fabric = getFabric(target);
        // Nothing but a wall is too small for big clouds and has no windows.
        const isFence = !!target.wallTrait;
        const { ctx, types } = this.tools;
        const { random, particles, bodies, kit, palette } = ctx;
        const dust = getDustRow(palette, fabric);
        const isSharp = row.push > 0;
        for (let n = isSharp ? ctx.amount(2 + 7 * force) : 0; n > 0; n--) {
            const speed = random.range(80, 220 + 260 * force);
            particles.spawn(kit.chip, x, y, z, outX * speed + random.spread(130), random.range(40, 240 + 200 * force), outZ * speed + random.spread(130), 1, dust);
        }
        const isLight = getForceLevel(force) === Force.Graze;
        const cloud = types.wallDust[isLight || isFence ? 0 : 1];
        for (let n = ctx.amount(isLight ? 1.5 : 1 + 4 * force); n > 0; n--) {
            particles.spawn(cloud, x + random.spread(10), y + random.spread(14), z + random.spread(10), outX * random.range(40, 150),
                random.range(-30, 60) + outY * 60, outZ * random.range(40, 150), 1, types.getCloudRow(fabric));
        }
        if (!isBreach) {
            return;
        }
        const pieces = getFabricTypes(types.debris, fabric);
        for (let n = ctx.amount((2 + 4 * force + state.condition) / row.count); n > 0; n--) {
            bodies.spawn(random.pick(pieces), x + outX * 20, y + random.spread(20), z + outZ * 20, outX * random.range(35, 175) + random.spread(65),
                random.range(35, 200), outZ * random.range(35, 175) + random.spread(65));
        }
        for (let n = isFence ? 0 : ctx.amount(5 / row.count); n > 0; n--) {
            particles.spawn(types.debris.glass, x, y + random.spread(40), z, outX * random.range(40, 260) + random.spread(120), random.range(0, 260),
                outZ * random.range(40, 260) + random.spread(120));
        }
        if (!isFence) {
            ctx.signals.clatter.emit({ x, y, z, speed: 300 + 300 * force, material: "glass", surface: ctx.ground.surfaceAt(x, z), size: 1, thing: "window" });
        }
    }
    /** The whole house trembles, dust runs out of its joints and parts of the roof slide down. */
    private shake(target: HitTarget, push: number): void {
        const { ctx, types } = this.tools;
        const { random, particles, bodies } = ctx;
        const fabric = getFabric(target);
        const dust = types.getCloudRow(fabric);
        const parts = getFabricTypes(types.debris, fabric);
        const trickles = ctx.amount(5 + 7 * push);
        const slides = target.wallTrait ? 0 : ctx.amount(SLIDING_PARTS * Math.max(0, push - LANDSLIDE));
        for (let i = 0; i < trickles + slides; i++) {
            const place = this.findJoint(target, i);
            if (!place) {
                continue;
            }
            const { x, y, z, outX, outZ } = place;
            if (i < trickles) {
                particles.spawn(types.trickle, x, y, z, random.spread(14), -20, random.spread(14), 1, dust);
            }
            else {
                bodies.spawn(random.pick(parts), x + outX * 12, y, z + outZ * 12, outX * random.range(25, 75), 0, outZ * random.range(25, 75));
            }
        }
    }
    /** Somewhere on the outside, in the picture just below its upper edge. */
    private findJoint(target: HitTarget, number: number): Pick<Struck, "x" | "y" | "z" | "outX" | "outZ"> | undefined {
        const { ctx: { random }, surfaces } = this.tools;
        if (surfaces.getFigure(target)) {
            const angle = random.next() * Math.PI * 2;
            return surfaces.find(target, { dx: Math.cos(angle), dz: Math.sin(angle), fromAbove: true }, number);
        }
        const wall = surfaces.getWall(target);
        const { facade, facade: { outline } } = wall ?? {};
        const column = outline ? outline.left + random.int(3, Math.max(3, outline.width - 4)) : 0;
        if (!facade || !outline?.has(column)) {
            return undefined;
        }
        const isLeft = facade.isLeft(column);
        return { ...facade.place(column, outline.topAt(column) + random.int(3, 14), { x: 0, y: 0, z: 0 }), outX: isLeft ? 0 : 1, outZ: isLeft ? 1 : 0 };
    }
}
/** The place next to a point where the wall is wide enough. */
function findRoom(wall: WallModel, point: SurfacePoint, room: Room): SurfacePoint | undefined {
    const { column, row } = wall.getPixel(point);
    for (let distance = 0; distance <= 10; distance += 2) {
        for (let i = 0; i < (distance ? 8 : 1); i++) {
            const angle = (i * Math.PI) / 4;
            const x = Math.round(column + Math.cos(angle) * distance);
            const y = Math.round(row + Math.sin(angle) * distance);
            if (wall.isCovered(x, y, room)) {
                return distance ? wall.locate(x, y) : point;
            }
        }
    }
    return undefined;
}
