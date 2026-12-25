import type { VfxFrame } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { ironclad } from "../../iron/ironclad";
import { Condition, isLoose, MarkKind, type HitMark, type SurfacePoint, type TargetState } from "../HitState";
import { HitSource } from "../HitSource";
import type { Struck } from "../HitSurfaces";
import { Force, getForceLevel, HIT_TABLE, type HitRow } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { MatterHits } from "../MatterHits";
import type { HitTarget } from "../matchTypes";
import type { Blow } from "../MatchBlows";
import { flyOn, glance, LOUD, rebound, throwSparks } from "../sparks";
import { HullDecay } from "./HullDecay";
import { LooseParts } from "./LooseParts";
import { HullMarks } from "./HullMarks";
/** World units above the ground at which a unit without a model is hit. */
const PICTURE_HEIGHT = 40;
/** Seconds from one bullet of a burst to the next. */
const BURST_PAUSE = 0.05;
/** Bullets of a harmless burst that are seen to glance off. */
const MOST_GLANCES = 2;
/** Chance that a bullet which only scratches the paint is seen to fly on. */
const RICOCHET = 0.45;
/** Radians by which one heavy hit bends springs and running gear for good, and the most of it. */
const BEND = 0.022;
const MOST_BEND = 0.085;
const SHIP_BEND = 1.7;
const MOST_LOST_PARTS = 5;
/** World units beside the middle at which a hit turns a turret as far as it can. */
const LONG_LEVER = 60;
/** Share of plates in what is torn off, the rest are pipes and wheels. */
const PLATES = 0.6;
/** Size of a flake of paint in the 3D view, where nothing has to be as large as a pixel of the map. */
const FINE_FLAKE = 0.45;
/** Chance that something is left hanging or runs out where the hull broke open, and the most of both. */
const LOOSE_END = 0.4;
const MOST_LOOSE = 3;
/** Hits on vehicles, ships and aircraft: what flies off, what stays on the hull, what leaks and burns afterwards. */
export class HullHits {
    private marks: HullMarks;
    private decay: HullDecay;
    private readonly loose: LooseParts;
    /** @param matter What hits do to models, whose materials are known */
    constructor(private tools: HitTools, private readonly matter: MatterHits) {
        this.marks = new HullMarks(tools.layer);
        this.decay = new HullDecay(tools);
        this.loose = new LooseParts(tools, matter.pieces);
    }
    strike(blow: Blow, state: TargetState): void {
        const { surfaces, timeline } = this.tools;
        const { target, delay, isBlocked } = blow;
        const row = HIT_TABLE[blow.source];
        this.matter.irradiate(blow, state);
        const count = isBlocked ? Math.min(MOST_GLANCES, row.count) : row.count;
        let lever = 0;
        for (let i = 0; i < count; i++) {
            const struck = target.rules?.organic ? undefined : surfaces.find(target, blow, i, row.step);
            lever ||= struck ? findLever(blow, struck) : 0;
            if (!struck) {
                timeline.after(delay, () => this.hitPicture(blow, row));
                break;
            }
            timeline.after(delay + i * BURST_PAUSE, () => this.land(blow, row, struck.point, state));
        }
        if (!isBlocked) {
            this.bend(blow, row, state, lever);
            state.shocked = Math.max(state.shocked, row.shocked ?? 0);
        }
    }
    /** Marks of hits that nobody has seen, for units that arrive damaged. */
    wear(target: HitTarget, count: number): void {
        const { ctx: { random }, surfaces, hits } = this.tools;
        for (let i = 0; i < count; i++) {
            const angle = random.next() * Math.PI * 2;
            const struck = surfaces.find(target, { dx: Math.cos(angle), dz: Math.sin(angle), fromAbove: false }, i);
            if (struck && !this.matter.wear(target, struck)) {
                const kind = random.pick([MarkKind.Graze, MarkKind.Pit, MarkKind.Pit, MarkKind.Dent, MarkKind.Scorch, MarkKind.Hole]);
                hits.mark(target, { ...struck.point, kind, size: random.range(0.7, 1), turn: random.spread(0.5), heat: 0, seed: random.int(1, 1e6) });
            }
        }
    }
    /** Welding where the marks were. */
    mend(target: HitTarget, marks: readonly HitMark[]): void {
        const { ctx, surfaces, types, hits } = this.tools, state = hits.find(target);
        if (state) {
            this.loose.mend(state, state.health);
        }
        for (const mark of marks.slice(0, 2)) {
            const struck = surfaces.show(target, mark);
            if (struck) {
                const { x, y, z } = struck;
                ctx.kit.burst(types.crackle, ctx.amount(5), x, y, z, 190, 260);
                ctx.particles.spawn(types.star[0], x, y, z, 0, 0, 0, 1, ctx.palette.row("electric"), 1.6);
                ctx.kit.flash(x, y, z, 130, "electric", 0.09, 0.6);
                ctx.signals.mend.emit({ x, y, z, material: "metal" });
            }
        }
    }
    /** Numbers of the parts of its model that hits have broken off. */
    findLost(target: HitTarget, state: TargetState): number[] {
        return this.loose.findLost(target, state);
    }
    /** Draws the marks and lets a damaged hull smoke, spark and burn where it was hit. Call it once per frame. */
    update(target: HitTarget, state: TargetState, { dt }: VfxFrame): void {
        const { surfaces, hits, ctx, coats, hangings } = this.tools;
        this.loose.update(target, state, dt);
        // Below a shell of iron nothing smokes or leaks.
        this.decay.update(target, state, target.warpedOutTrait?.isActive() || ironclad.has(target) ? 0 : dt);
        if (target.warpedOutTrait?.isActive()) {
            return;
        }
        const { x, z } = target.position.worldPosition;
        const light = ctx.light.tintAt(x, z);
        const figure = surfaces.getFigure(target);
        if (figure) {
            coats.paint(target, figure, state.marks, "hull", hits.now);
            for (const mark of state.marks) {
                if (mark.kind === MarkKind.Cable) {
                    hangings.hang(target, mark, surfaces.show(target, mark)!, dt, true);
                }
            }
            return;
        }
        const drawn = surfaces.getDrawn(target);
        const model = drawn && surfaces.getHull(target);
        const paint = surfaces.getPaint(target);
        if (model && paint) {
            this.marks.draw(drawn, model, state, hits.now, light, paint);
        }
    }
    /** Whether nothing of it moves by itself: hoses and cables are drawn anew in every frame. */
    rests(_target: HitTarget, { marks }: TargetState): boolean {
        return !this.tools.coats.isLate && !marks.some(isLoose);
    }
    private land(blow: Blow, row: HitRow, point: SurfacePoint, state: TargetState): void {
        const { ctx: { random }, surfaces, hits } = this.tools;
        const { target, force, isBlocked } = blow;
        const struck = target.isSpawned && surfaces.show(target, point);
        if (!struck) {
            return;
        }
        if (isBlocked && ironclad.repel(this.tools, struck, blow, row)) {
            return;
        }
        if (this.matter.land(blow, row, struck, state)) {
            this.loose.strike(blow, row, struck, state);
            this.tools.hangings.push(target, blow.dx, blow.dz, row.push * force);
            return;
        }
        this.announce(struck, blow, row);
        if (isBlocked) {
            glance(this.tools, struck, blow, row);
            return;
        }
        const level = getForceLevel(force);
        const size = row.size * (0.75 + 0.5 * force) * random.range(0.85, 1.15);
        const mark = (kind: MarkKind, share: number, heat: number) => hits.mark(target, {
            ...point, kind, size: size * share, turn: random.spread(0.6), heat, seed: random.int(1, 1e6),
        });
        if (row.soot && level !== Force.Graze) {
            mark(MarkKind.Scorch, row.soot, row.heat * 0.35);
        }
        mark(row.marks[level], 1, row.heat * (0.6 + 0.4 * force));
        this.spray(struck, blow, row, state);
        const isOpen = row.marks[level] >= MarkKind.Hole;
        if (isOpen && state.marks.filter(isLoose).length < MOST_LOOSE && random.chance(LOOSE_END + 0.15 * state.condition)) {
            mark(random.chance(0.55) ? MarkKind.Cable : MarkKind.Leak, 1, 0);
        }
        const tear = row.tear * (level === Force.Heavy ? 1.6 : level === Force.Solid ? 1 : 0.3) * (1 + 0.35 * state.condition);
        if (state.lostParts < MOST_LOST_PARTS && random.chance(tear)) {
            state.lostParts++;
            this.tearOff(struck, blow, size);
        }
    }
    /** Units that are drawn as pictures and not as models: creatures bleed, machines spray sparks. */
    private hitPicture({ target, force, dx, dz, source, isSplash }: Blow, { push }: HitRow): void {
        const { ctx, surfaces, types } = this.tools;
        const { kit, palette, particles, signals, source: { settings } } = ctx;
        if (!target.isSpawned || push <= 0) {
            return;
        }
        const { x, y, z } = surfaces.getSpot(target, PICTURE_HEIGHT, ctx.ground);
        const isCreature = !!target.rules?.organic;
        signals.strike.emit({ x, y, z, force, isBlocked: false, material: isCreature ? "flesh" : "metal", source, isSplash });
        if (!isCreature) {
            particles.spawn(types.star[0], x - dx * 20, y, z - dz * 20, 0, 0, 0, 1, source === HitSource.Tesla ? palette.row("electric") : -1);
            kit.burst(kit.spark, ctx.amount(2 + 6 * force), x, y, z, 260, 320);
        }
        else if (settings.gore.value) {
            kit.burst(kit.droplet, ctx.amount(3 + 8 * force), x, y, z, 110 + 120 * force, 260 + 160 * force, 1, palette.row("blood"));
        }
    }
    private announce({ x, y, z }: Struck, { force, isBlocked, source, isSplash }: Blow, { push }: HitRow): void {
        if (push > 0) {
            this.tools.ctx.signals.strike.emit({ x, y, z, force, isBlocked, material: "metal", source, isSplash });
        }
    }
    /** Sparks, flakes of paint and whatever else a hit knocks loose. The worse the state of the hull, the more comes out. */
    private spray(struck: Struck, blow: Blow, row: HitRow, state: TargetState): void {
        const { ctx, types } = this.tools;
        const { random, particles, kit, palette } = ctx;
        const { force, target, source } = blow;
        const { x, y, z, outX, outY, outZ } = struck;
        const level = getForceLevel(force);
        const way = rebound(struck, blow);
        const isLoud = row.push >= LOUD && level !== Force.Graze;
        const isHot = row.heat > 0;
        if (source !== HitSource.Flame) {
            if (isHot) {
                particles.spawn(types.star[isLoud ? 1 : 0], x, y, z, 0, 0, 0, 1, source === HitSource.Tesla ? palette.row("electric") : -1);
            }
            throwSparks(this.tools, struck, way, 1 + 9 * force * Math.min(1, row.heat + 0.2), force, source === HitSource.Tesla);
        }
        if (row.push > 0 && source !== HitSource.Tesla) {
            const paint = getPaintRow(this.tools, target);
            for (let n = ctx.amount(1 + 6 * force); n > 0; n--) {
                const speed = random.range(120, 260 + 320 * force);
                particles.spawn(types.flake, x, y, z, (way.x + random.spread(0.6)) * speed, random.range(120, 260 + 260 * force),
                    (way.z + random.spread(0.6)) * speed, viewFrame.isSolid ? FINE_FLAKE : 1, paint);
            }
        }
        if (level === Force.Graze) {
            flyOn(this.tools, struck, way, source, random.chance(RICOCHET) ? 1 : 0);
            return;
        }
        for (let n = isHot ? ctx.amount(isLoud ? 3 : 1) : 0; n > 0; n--) {
            particles.spawn(types.plume, x, y, z, outX * 90 + random.spread(40), 60 + outY * 60, outZ * 90 + random.spread(40));
        }
        if (state.condition >= Condition.Damaged && row.push > 0.1) {
            kit.burst(types.oil, ctx.amount(2 + 5 * force), x, y, z, 160, 300);
        }
        if (state.condition === Condition.Dying) {
            kit.burst(kit.ember, ctx.amount(5), x, y, z, 160, 260);
            particles.spawn(kit.blackSmoke, x, y + 10, z, outX * 60, 160, outZ * 60, 1, -1, 0.6);
        }
    }
    /** A plate, a tool box or a piece of a skirt flies away and leaves a gap. */
    private tearOff({ x, y, z, point, outX, outY, outZ }: Struck, { target, force }: Blow, size: number): void {
        const { ctx, types: { debris }, hits } = this.tools;
        const { random, bodies } = ctx;
        const type = target.isAircraft() || random.chance(PLATES) ? debris.metal[0] : random.pick(debris.metal);
        const speed = random.range(80, 175) * (0.7 + force);
        bodies.spawn(type, x, y + 6, z, outX * speed + random.spread(50), 150 + outY * 115 + random.range(0, 150) * force,
            outZ * speed + random.spread(50), -1, getPaintRow(this.tools, target));
        hits.mark(target, { ...point, kind: MarkKind.Gap, size: Math.min(1.3, size), turn: 0, heat: 0, seed: random.int(1, 1e6) });
    }
    /** A heavy hit throws the turret around, by the side on which it was hit, and lets the hull lie lower on that side for good. */
    private bend({ target, source, force, dx, dz, fromAbove }: Blow, row: HitRow, state: TargetState, lever: number): void {
        const { ctx: { random }, motion } = this.tools;
        const push = row.push * force;
        if (push > 0.15) {
            // A mine or a charge throws the hull up, a bomb presses it down.
            motion.shake(target, (lever + random.spread(0.25)) * push * 0.6, source === HitSource.Blast ? push : fromAbove ? -push : push * 0.4);
        }
        if (push > 0.45) {
            const heading = ((target.direction ?? 0) * Math.PI) / 180;
            const share = BEND * push * (target.rules?.naval ? SHIP_BEND : 1);
            // The side that was hit goes down.
            const front = (dx * Math.sin(heading) + dz * Math.cos(heading)) * share * 0.6;
            const right = -(dx * Math.cos(heading) - dz * Math.sin(heading)) * share;
            state.listFront = limit(state.listFront + front, MOST_BEND * 0.6);
            state.listRight = limit(state.listRight + right, MOST_BEND);
        }
    }
}
/** How far beside the middle of the vehicle a shot has hit it, -1 to 1: positive if it turns to the left because of that. */
function findLever({ target, dx, dz }: Blow, { x, z }: Struck): number {
    const { x: middleX, z: middleZ } = target.position.worldPosition;
    return limit(((z - middleZ) * dx - (x - middleX) * dz) / LONG_LEVER, 1);
}
function getPaintRow({ ctx: { palette } }: HitTools, { owner, art }: HitTarget): number {
    const color = art?.remapable === false ? undefined : owner?.color?.asHex();
    return color === undefined ? palette.row("master") : palette.teamRow(color);
}
function limit(value: number, most: number): number {
    return Math.min(most, Math.max(-most, value));
}
