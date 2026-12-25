import type { BodyType } from "../core/BodyPool";
import type { Material } from "../core/VfxSignals";
import { viewFrame } from "../core/ViewFrame";
import type { SmallFabric } from "../wreck/death/fabric";
import { getFabric } from "../wreck/match/describe";
import { Condition, isLoose, MarkKind, type SurfacePoint, type TargetState } from "./HitState";
import { HitSource } from "./HitSource";
import { getDirection, type Struck } from "./HitSurfaces";
import { Force, getForceLevel, type HitRow } from "./hitTable";
import type { HitTools } from "./HitTools";
import type { HitTarget } from "./matchTypes";
import type { Blow } from "./MatchBlows";
import { isMasonry, isMetal, MATTERS, type Matter } from "./matter";
import type { MatterPieces } from "./MatterPieces";
import { chooseScratches, chooseTraces, glancesOff, isBullet } from "./model/traces";
import { LOUD } from "./sparks";
import { isExplosive, isSmallThing } from "./wall/smallThings";
/** A unit vector. */
interface Way {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** All that is known about one hit at the place where it lands. */
interface Impact {
    readonly blow: Blow;
    readonly row: HitRow;
    readonly struck: Struck;
    readonly state: TargetState;
    readonly matter: Matter;
    readonly level: Force;
    /** Way on which something bounces off there. */
    readonly bounce: Way;
    /** 1 = straight into the surface, 0 = along it. */
    readonly steepness: number;
    readonly isFlat: boolean;
}
/** Sizes of flakes and crumbs in the 3D view, where nothing has to be as large as a pixel of the map. */
const FLAKE = 0.45;
const CRUMB = 0.7;
/** Chance that a bullet which came straight in is seen to fly on all the same. */
const RICOCHET = 0.14;
/** World units per second of a shell that glances off, and its size compared to a bullet. */
const SKIP_SPEED = [1500, 2100] as const;
const SKIP_SIZE = 2.2;
/** Seconds between two marks of radiation on one thing, and the most of them. */
const FADING_PAUSE = 4;
const MOST_FADED = 3;
/** Chance that something is left hanging or runs out where a thing broke open, and the most of both on a vehicle and on a building. */
const LOOSE_END = 0.4;
const MOST_LOOSE = [3, 4] as const;
/** Pieces that one vehicle can lose. */
const MOST_LOST_PARTS = 5;
/** World units from one corner of a vehicle to the other from which on marks have their full size, and the share of it that the smallest ones get. */
const USUAL_SIZE = 370;
const LEAST_FIT = 0.55;
/** Dust that is left in heavy rain. */
const WET_DUST = 0.25;
/** Upward share of the direction out of a surface on which nothing can hang any more. */
const HANGING = 0.6;
/** What a building is made of where it was hit, for those who know only this. Panes have sounds of their own. */
const FABRICS: Partial<Record<Material, SmallFabric>> = { metal: "steel", stone: "concrete", wood: "wood" };
/** World units around a building that lightning strikes in which lights flicker, and for how long. */
const SURGE = { radius: 1500, seconds: 1.8 };
/** Hits on the models of the 3D view: what flies off, what stays and what it sounds like, by weapon, angle, force and what is there. */
export class MatterHits {
    readonly pieces: MatterPieces;
    constructor(private readonly tools: HitTools) {
        this.pieces = tools.pieces;
    }
    /** @returns False if nobody knows what is there: the pictures of the classic view have their own reactions */
    land(blow: Blow, row: HitRow, struck: Struck, state: TargetState): boolean {
        const { ctx: { signals } } = this.tools, { target, source, force, isBlocked, isSplash } = blow, { point: { matter }, x, y, z, outX, outY, outZ } = struck;
        if (!matter) {
            return false;
        }
        const way = getDirection(blow), into = way.x * outX + way.y * outY + way.z * outZ, steepness = Math.max(0, -into);
        const isFlat = !isSplash && glancesOff(source, matter, steepness), isBuilding = target.isBuilding();
        // What nearly falls apart breaks more easily.
        const level = Math.min(Force.Heavy, getForceLevel(force) + (isBuilding && state.condition === Condition.Dying && getForceLevel(force) > Force.Graze ? 1 : 0));
        const impact: Impact = { blow, row, struck, state, matter, level, steepness, isFlat, bounce: reflect(way, struck, Math.min(0, into)) };
        if (row.push > 0) {
            const { sound } = MATTERS[matter];
            signals.strike.emit({
                x, y, z, force, isBlocked, material: sound, matter: matter === "bark" ? "wood" : matter, isFlat, source, isSplash,
                fabric: isMachine(target) ? undefined : matter === "earth" ? "sand" : FABRICS[sound],
            });
        }
        const size = row.size * (0.75 + 0.5 * force) * this.fit(target), heat = row.heat * (0.6 + 0.4 * force);
        let isOpen = false;
        for (const { kind, size: share, heat: glow } of isBlocked ? chooseScratches(source, matter, isFlat) : chooseTraces(source, level, matter, isFlat)) {
            this.mark(target, struck.point, kind, size * share, heat * glow);
            isOpen ||= kind === MarkKind.Hole || kind === MarkKind.Gap;
        }
        this.spray(impact);
        if (isBlocked) {
            return true;
        }
        this.breakOut(impact, size);
        if (isOpen && matter !== "glass" && level > Force.Graze && !isBullet(source)) {
            this.leaveLooseEnd(target, struck, state, matter);
        }
        if (source === HitSource.Tesla && isBuilding) {
            signals.surge.emit({ x, z, ...SURGE });
        }
        // Burning fuel sticks to armour as well as to a wall.
        state.burning = Math.max(state.burning, (row.burning ?? 0) * 1.6);
        return true;
    }
    /** Radiation comes from everywhere: its traces turn up here and there, one after the other. Does nothing for all other weapons. */
    irradiate(blow: Blow, state: TargetState): void {
        const { surfaces, hits, ctx: { random } } = this.tools, { target, source } = blow;
        if (source !== HitSource.Radiation || !surfaces.getFigure(target)) {
            return;
        }
        const faded = state.marks.filter(({ kind }) => kind === MarkKind.Bleach);
        if (faded.length < MOST_FADED && faded.every(({ born }) => hits.now - born > FADING_PAUSE)) {
            const angle = random.next() * Math.PI * 2, struck = surfaces.find(target, { dx: Math.cos(angle), dz: Math.sin(angle), fromAbove: random.chance(0.6) }, faded.length);
            if (struck) {
                this.mark(target, struck.point, MarkKind.Bleach, random.range(0.9, 1.3), 1);
            }
        }
    }
    /** Marks of hits that nobody has seen. @returns False on the pictures of the classic view */
    wear(target: HitTarget, struck: Struck): boolean {
        const { ctx: { random } } = this.tools, { point: { matter } } = struck;
        if (!matter) {
            return false;
        }
        const source = random.pick([HitSource.MachineGun, HitSource.Autocannon, HitSource.Shell, HitSource.Shell, HitSource.Rocket]), force = random.range(0.3, 0.7);
        for (const { kind, size } of chooseTraces(source, getForceLevel(force), matter, random.chance(0.25) && isMetal(matter))) {
            this.mark(target, struck.point, kind, size * random.range(0.75, 1), 0);
        }
        return true;
    }
    /** A pane bursts because of a blow beside it. */
    breakPane(target: HitTarget, struck: Struck): void {
        const { ctx: { random, signals } } = this.tools, { x, y, z, point } = struck;
        this.mark(target, point, MarkKind.Hole, random.range(0.75, 1.05), 0);
        this.shatter(target, struck, Force.Solid, 0.35, false);
        signals.strike.emit({ x, y, z, force: 0.25, isBlocked: false, material: "glass", matter: "glass" });
    }
    /** A part of a wall gives way after a hit near it. @param force 0 to 1 */
    tearDown(target: HitTarget, state: TargetState, struck: Struck, force: number): void {
        const { ctx: { random, particles, palette, signals, amount, ground }, types } = this.tools, { x, y, z, outX, outY, outZ, point: { matter, color }, point } = struck;
        if (!matter || matter === "glass") {
            matter && this.breakPane(target, struck);
            return;
        }
        const { dustRow, sound } = MATTERS[matter], large = this.pieces.findLarge(matter, color, false), small = this.pieces.findSmall(matter, color), row = palette.row(dustRow);
        this.mark(target, point, MarkKind.Crack, 0.9 + 0.3 * force, 0);
        this.mark(target, point, MarkKind.Gap, 0.75 + 0.45 * force, 0);
        large && this.throwPieces(large, amount(1.5 + 2.5 * force), x, y, z, outX, outY, outZ, 80 + 90 * force, isMetal(matter) ? this.getPaintRow(target) : -1);
        small && this.throwPieces(small, amount(2 + 5 * force), x, y, z, outX, outY, outZ, 110 + 90 * force);
        for (let n = amount(3 + 5 * force); n > 0; n--) {
            particles.spawn(types.wallDust[1], x + random.spread(24), y + random.spread(24), z + random.spread(24), outX * random.range(40, 150), random.range(-70, 30), outZ * random.range(40, 150), 1.4, row);
        }
        signals.clatter.emit({ x, y, z, speed: 260 + 200 * force, material: sound, surface: ground.surfaceAt(x + outX * 40, z + outZ * 40, y) });
        this.leaveLooseEnd(target, struck, state, matter);
    }
    /** The same shell leaves less of a jeep than of a tank, but its hole must not be larger than the whole door. Neither must it cover a letter box. */
    private fit(target: HitTarget): number {
        const figure = this.tools.surfaces.getFigure(target);
        if (!figure || !isMachine(target) && (target.wallTrait || !isSmallThing(target, figure))) {
            return 1;
        }
        const [minX, minY, minZ, maxX, maxY, maxZ] = figure.model.def.bounds;
        return Math.min(1, Math.max(LEAST_FIT, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / USUAL_SIZE));
    }
    private mark(target: HitTarget, point: SurfacePoint, kind: MarkKind, size: number, heat: number): void {
        const { hits, ctx: { random } } = this.tools;
        hits.mark(target, { ...point, kind, size: size * random.range(0.85, 1.15), turn: random.spread(0.6), heat, seed: random.int(1, 1e6) });
    }
    private spray(impact: Impact): void {
        const { blow: { source }, matter } = impact;
        switch (source) {
            case HitSource.Flame:
            case HitSource.Radiation:
                return;
            case HitSource.Acid:
                this.fume(impact);
                return;
            case HitSource.Beam:
                this.drip(impact);
                break;
            default:
        }
        if (isMetal(matter)) {
            this.strikeSparks(impact);
        }
        this.throwCrumbs(impact);
        this.raiseDust(impact);
        if (matter === "glass") {
            this.shatter(impact.blow.target, impact.struck, impact.level, impact.blow.force, isBullet(source));
        }
        else if (matter === "leaf") {
            this.shedLeaves(impact);
        }
    }
    /** Sparks fly on like a ball from a wall: in a narrow sheaf from a shot that came in flat, all around from one that came straight. */
    private strikeSparks(impact: Impact): void {
        const { ctx: { random, particles, kit, palette, amount }, types } = this.tools;
        const { blow: { source, force, isBlocked, target }, row, struck: { x, y, z }, matter, level, bounce, steepness, isFlat } = impact;
        const isElectric = source === HitSource.Tesla, isLight = isBullet(source), heat = Math.min(1, row.heat + 0.2), { sparks } = MATTERS[matter];
        const isLoud = row.push >= LOUD && level !== Force.Graze;
        if (row.heat > 0) {
            particles.spawn(types.star[isLoud ? 1 : 0], x, y, z, 0, 0, 0, isLight ? 0.8 : 1, isElectric ? palette.row("electric") : -1);
        }
        const count = amount((isLight ? 2 + 6 * force : 5 + 13 * force) * sparks * heat * (isFlat ? 1.6 : 1)), wide = 0.12 + 0.75 * steepness, fast = (isLight ? 420 : 620) + 420 * force;
        for (let n = count; n > 0; n--) {
            const speed = fast * random.range(0.3, 1.1) * (1.2 - 0.5 * steepness);
            particles.spawn(isElectric ? types.crackle : kit.spark, x, y, z, (bounce.x + random.spread(wide)) * speed, (bounce.y + random.spread(wide * 0.8) + 0.12) * speed,
                (bounce.z + random.spread(wide)) * speed, 1, -1, isFlat ? 1.4 : 1);
        }
        if (isFlat && source === HitSource.Shell) {
            this.skip(impact);
        }
        else if (isLight && random.chance(isFlat || isBlocked ? 0.9 : RICOCHET)) {
            const speed = random.range(900, 1700);
            particles.spawn(types.ricochet, x, y, z, (bounce.x + random.spread(0.2)) * speed, (bounce.y + random.range(0, 0.3)) * speed, (bounce.z + random.spread(0.2)) * speed);
        }
        if (row.push > 0 && !isElectric && !isBlocked) {
            const paint = this.getPaintRow(target);
            for (let n = amount((1 + 5 * force) * (isLight ? 0.6 : 1)); n > 0; n--) {
                const speed = random.range(110, 260 + 320 * force);
                particles.spawn(types.flake, x, y, z, (bounce.x + random.spread(0.6)) * speed, random.range(80, 240 + 240 * force), (bounce.z + random.spread(0.6)) * speed, FLAKE, paint);
            }
        }
    }
    /** The shell of a cannon has slid along the plate and flies on, still glowing. */
    private skip({ struck: { x, y, z }, bounce }: Impact): void {
        const { ctx: { random, particles, kit, amount }, types } = this.tools, speed = random.range(...SKIP_SPEED), wayX = bounce.x + random.spread(0.08), wayY = bounce.y + random.range(0.05, 0.25), wayZ = bounce.z + random.spread(0.08);
        particles.spawn(types.ricochet, x, y, z, wayX * speed, wayY * speed, wayZ * speed, SKIP_SIZE, -1, 1.5);
        for (let n = amount(4); n > 0; n--) {
            particles.spawn(kit.wisp, x + wayX * 26 * n, y + wayY * 26 * n, z + wayZ * 26 * n, wayX * 160, wayY * 160, wayZ * 160, 0.7);
        }
    }
    /** Crumbs of whatever is there, and loose pieces of it. */
    private throwCrumbs({ blow: { source, force, isBlocked }, struck: { x, y, z, outX, outY, outZ, point: { color } }, row, matter, level, bounce, steepness }: Impact): void {
        const { ctx: { random, particles, kit, palette, amount } } = this.tools, { chips, chipRow } = MATTERS[matter], isLight = isBullet(source);
        if (row.push <= 0 || source === HitSource.Tesla && matter !== "wood") {
            return;
        }
        const colors = palette.row(chipRow);
        for (let n = amount((isLight ? 1.5 + 3 * force : 3 + 8 * force) * chips * (isBlocked ? 0.4 : 1)); n > 0; n--) {
            const speed = random.range(90, (isLight ? 260 : 340) + 240 * force);
            // Out of the hole that it has made, not only back along its way.
            particles.spawn(kit.chip, x, y, z, (bounce.x * 0.5 + outX * 0.7 + random.spread(0.6)) * speed, (outY * 0.6 + random.range(0.05, 0.75)) * speed, (bounce.z * 0.5 + outZ * 0.7 + random.spread(0.6)) * speed,
                isLight ? CRUMB : 1, colors);
        }
        const small = isBlocked || level === Force.Graze ? undefined : this.pieces.findSmall(matter, color);
        if (small) {
            this.throwPieces(small, amount((isLight ? 0.35 * force : 1 + 3 * force) / Math.max(1, row.count * 0.6)), x, y, z, outX + bounce.x * 0.4, outY + 0.2 * steepness, outZ + bounce.z * 0.4, 130 + 170 * force);
        }
        if (matter === "earth" && level > Force.Graze) {
            particles.spawn(this.tools.types.trickle, x, y, z, outX * 20, -10, outZ * 20, 1, colors);
        }
        if (matter === "rubber" && level > Force.Graze) {
            // Air hisses out of it.
            for (let n = amount(3); n > 0; n--) {
                particles.spawn(this.tools.types.plume, x, y, z, outX * 150 + random.spread(40), 20, outZ * 150 + random.spread(40), 0.7, palette.row("steam"));
            }
        }
    }
    private raiseDust({ blow: { source, force, isBlocked, target }, struck: { x, y, z, outX, outY, outZ }, row, matter, level }: Impact): void {
        const { ctx: { random, particles, palette, weather, amount }, types } = this.tools, { dust, dustRow } = MATTERS[matter], isLight = isBullet(source);
        const wet = Math.max(weather.wetness, weather.rain), dry = isMasonry(matter) ? 1 - 0.5 * wet : 1 - (1 - WET_DUST) * wet;
        if (!dust || source === HitSource.Tesla && !isMasonry(matter)) {
            return;
        }
        // Nothing but a wall is too small for big clouds.
        const cloud = types.wallDust[isLight || level === Force.Graze || !!target.wallTrait || !target.isBuilding() ? 0 : 1], colors = palette.row(dustRow);
        for (let n = amount((isLight ? 0.8 + 1.4 * force : 1.5 + 5 * force) * dust * dry * (isBlocked ? 0.5 : 1) / Math.max(1, row.count * 0.5)); n > 0; n--) {
            particles.spawn(cloud, x + random.spread(8), y + random.spread(10), z + random.spread(8), outX * random.range(50, 170), random.range(-30, 60) + outY * 80, outZ * random.range(50, 170), 1, colors);
        }
    }
    /** Glass comes out in splinters that turn in the light and rain down along the wall. */
    private shatter(target: HitTarget, { x, y, z, outX, outZ }: Struck, level: Force, force: number, isLight: boolean): void {
        const { ctx: { random, particles, bodies, amount }, types: { debris } } = this.tools;
        for (let n = amount((isLight ? 3 + 6 * force : 8 + 14 * force) * (level === Force.Graze ? 0.4 : 1)); n > 0; n--) {
            const out = random.range(10, isLight ? 110 : 230);
            particles.spawn(debris.glass, x + random.spread(12), y + random.spread(14), z + random.spread(12), outX * out + random.spread(45), random.range(-20, isLight ? 90 : 200), outZ * out + random.spread(45),
                random.range(0.5, 1), -1, 1.2);
        }
        const frame = level === Force.Heavy && !isLight ? this.pieces.findLarge("glass", undefined, !target.isBuilding()) : undefined;
        if (frame && random.chance(0.6)) {
            bodies.spawn(frame, x + outX * 14, y, z + outZ * 14, outX * random.range(40, 130) + random.spread(30), random.range(20, 120), outZ * random.range(40, 130) + random.spread(30));
        }
    }
    private shedLeaves({ blow: { force }, struck: { x, y, z, outX, outZ } }: Impact): void {
        const { ctx: { random, particles, amount }, types: { debris } } = this.tools;
        for (let n = amount(3 + 8 * force); n > 0; n--) {
            particles.spawn(debris.leaf.green, x + random.spread(16), y + random.spread(16), z + random.spread(16), outX * 60 + random.spread(70), random.range(0, 110), outZ * 60 + random.spread(70));
        }
    }
    /** Molten metal and glass run down from the cut of a beam. */
    private drip({ blow: { force }, struck: { x, y, z, outX, outZ }, matter }: Impact): void {
        const { ctx: { random, particles, kit, amount } } = this.tools;
        for (let n = isMetal(matter) || matter === "glass" ? amount(4 + 7 * force) : 0; n > 0; n--) {
            particles.spawn(kit.spark, x + random.spread(20), y, z + random.spread(20), outX * random.range(15, 90) + random.spread(20), random.range(-30, 60), outZ * random.range(15, 90) + random.spread(20), 1, -1, 2);
        }
        kit.flash(x + outX * 20, y, z + outZ * 20, 110, "gold", 0.16, 0.7);
    }
    private fume({ blow: { force }, struck: { x, y, z, outX, outZ } }: Impact): void {
        const { ctx: { random, particles, amount }, types } = this.tools;
        for (let n = amount(2 + 5 * force); n > 0; n--) {
            particles.spawn(types.plume, x + random.spread(12), y, z + random.spread(12), outX * 40 + random.spread(26), random.range(30, 90), outZ * 40 + random.spread(26), 1, types.sickRow, 1.3);
        }
    }
    /** Smoke, oil and larger pieces after a hit that went in. */
    private breakOut({ blow: { source, force, target }, struck: { x, y, z, outX, outY, outZ, point }, row, state, matter, level, isFlat }: Impact, size: number): void {
        const { ctx: { random, particles, kit, amount }, types } = this.tools, isUnit = isMachine(target), isLight = isBullet(source);
        if (level === Force.Graze || isFlat || row.push <= 0) {
            return;
        }
        for (let n = row.heat > 0 ? amount(isLight ? 0.6 : 3) : 0; n > 0; n--) {
            particles.spawn(types.plume, x, y, z, outX * 90 + random.spread(40), 60 + outY * 60, outZ * 90 + random.spread(40));
        }
        if (isUnit && state.condition >= Condition.Damaged && isMetal(matter)) {
            kit.burst(types.oil, amount(2 + 5 * force), x, y, z, 160, 300);
        }
        if (isUnit && state.condition === Condition.Dying) {
            kit.burst(kit.ember, amount(5), x, y, z, 160, 260);
            particles.spawn(kit.blackSmoke, x, y + 10, z, outX * 60, 160, outZ * 60, 1, -1, 0.6);
        }
        const large = this.pieces.findLarge(matter, point.color, isUnit);
        const tear = row.tear * (level === Force.Heavy ? 1.6 : 1) * (1 + 0.35 * state.condition);
        if (!large || matter === "glass" || !random.chance(isUnit ? tear : tear * 1.4) || isUnit && state.lostParts >= MOST_LOST_PARTS) {
            return;
        }
        state.lostParts += isUnit ? 1 : 0;
        const count = !isUnit && !isLight ? amount((1 + 3 * force) / Math.max(1, row.count * 0.7)) : 1, paint = isMetal(matter) ? this.getPaintRow(target) : -1;
        this.throwPieces(large, count, x, y + 4, z, outX, outY + 0.35, outZ, 140 + 170 * force, paint);
        if (isUnit && isMetal(matter) && matter !== "track") {
            this.mark(target, point, MarkKind.Gap, Math.min(1.1, size), 0);
        }
    }
    private throwPieces(type: BodyType, count: number, x: number, y: number, z: number, wayX: number, wayY: number, wayZ: number, speed: number, paint = -1): void {
        const { ctx: { random, bodies } } = this.tools;
        for (let n = count; n > 0; n--) {
            const fast = speed * random.range(0.35, 1);
            bodies.spawn(type, x + wayX * 10, y + random.spread(8), z + wayZ * 10, (wayX + random.spread(0.6)) * fast, (Math.max(0, wayY) + random.range(0.05, 0.9)) * fast, (wayZ + random.spread(0.6)) * fast, -1, paint);
        }
    }
    /** A hose, a curtain or a burst pipe is left where it broke open. */
    private leaveLooseEnd(target: HitTarget, { point, outY }: Struck, state: TargetState, matter: Matter): void {
        const { ctx: { random }, surfaces } = this.tools, isBuilding = target.isBuilding(), isSmall = isBuilding && isSmallThing(target, surfaces.getFigure(target));
        if (!isBuilding && !isMachine(target) || isSmall && !isExplosive(target) || state.marks.filter(isLoose).length >= MOST_LOOSE[isBuilding ? 1 : 0] || !random.chance(LOOSE_END + 0.14 * state.condition)) {
            return;
        }
        // Nothing hangs down from a roof, and only fuel is in a barrel.
        const ends = isSmall || outY > HANGING ? [MarkKind.Leak] : isBuilding && getFabric(target) !== "steel" && !isMetal(matter) ? [MarkKind.Cable, MarkKind.Leak, MarkKind.Cloth] : [MarkKind.Cable, MarkKind.Leak];
        this.mark(target, point, random.pick(ends), 1, 0);
    }
    private getPaintRow({ owner, art }: HitTarget): number {
        const { ctx: { palette } } = this.tools, color = art?.remapable === false ? undefined : owner?.color?.asHex();
        return color === undefined ? palette.row("master") : palette.teamRow(color);
    }
}
/** Vehicles, ships and aircraft: they lose oil and burn, and no more than a few of their parts. */
function isMachine(target: HitTarget): boolean {
    return target.isVehicle() || target.isAircraft();
}
/** Something that bounces off keeps its way along the surface and loses most of its speed into it. */
function reflect({ x, y, z }: Way, { outX, outY, outZ }: Struck, into: number): Way {
    const back = -1.7 * into, wayX = x + outX * back, wayY = Math.max(viewFrame.isSolid ? -0.2 : 0.1, y + outY * back), wayZ = z + outZ * back, length = Math.hypot(wayX, wayY, wayZ) || 1;
    return { x: wayX / length, y: wayY / length, z: wayZ / length };
}
