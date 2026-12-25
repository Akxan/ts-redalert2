import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { getFabric } from "../../wreck/match/describe";
import { strikeArc } from "../arcs";
import { Condition, getCondition, MarkKind, type HitMark, type TargetState } from "../HitState";
import { HitSource } from "../HitSource";
import type { Struck } from "../HitSurfaces";
import type { HitRow } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { Blow } from "../MatchBlows";
import { isMetal } from "../matter";
import type { MatterHits } from "../MatterHits";
import { GlassRain } from "./GlassRain";
import { HouseFires } from "./HouseFires";
import { isExplosive, isSmallThing } from "./smallThings";
/** How hard a blow has to be so that panes break beside its place. */
const RATTLE = 0.22;
/** Places at which the wall gives way when a building gets into a worse condition, by that condition. */
const BREAKS = [0, 1, 3, 4] as const;
/** World units around the last hit in which that happens. */
const AROUND = 190;
/** Of the clouds of dust that hide how the walls change. */
const DUST = [0, 5, 14, 20] as const;
/** Places at which one sees that somebody works when a building gets into a better condition. */
const WORKPLACES = 5;
/** Arcs per second in a power plant that is damaged, and while the current of a hit still runs through anything. */
const SHORTS = 0.35;
const SHOCKED_SHORTS = 5;
/** World units that an arc jumps at most, and around a short circuit in which lights flicker. */
const LEAP = 230;
const FLICKERING = { radius: 900, seconds: 0.7 };
/** The same around the post of a lamp. */
const LAMPLIGHT = { radius: 260, seconds: 0.9 };
/** What a hit does to a building of the 3D view beyond the place where it lands: panes rain down, current jumps over, walls give way step by step, fires begin. */
export class HouseDamage {
    private readonly glass: GlassRain;
    private readonly fires: HouseFires;
    /** Condition in which each building was seen last. */
    private readonly seen = new WeakMap<TargetState, Condition>();
    constructor(private readonly tools: HitTools, private readonly matter: MatterHits) {
        this.glass = new GlassRain(tools, matter);
        this.fires = new HouseFires(tools);
    }
    /** Call it for every shot that has landed, after its own traces. */
    strike(blow: Blow, row: HitRow, struck: Struck, state: TargetState): void {
        const { target, force, source, before, health, isBlocked } = blow;
        const push = row.push * force, figure = this.tools.surfaces.getFigure(target);
        if (isBlocked) {
            return;
        }
        if (isSmallThing(target, figure)) {
            this.rattle(target, struck, push, blow);
            return;
        }
        if (push > RATTLE) {
            this.glass.start(target, state, struck, Math.min(1, push * 1.3), 0);
        }
        if (isElectric(target) && (push > RATTLE || source === HitSource.Tesla)) {
            state.shocked = Math.max(state.shocked, 0.5 + 1.5 * force);
            this.short(target, state, struck);
            this.tools.ctx.signals.surge.emit({ x: struck.x, z: struck.z, ...FLICKERING });
        }
        const condition = getCondition(health);
        // A shell of a whole salvo tells it too, the first one has done it.
        if (condition > getCondition(before) && condition > (this.seen.get(state) ?? Condition.Healthy)) {
            this.seen.set(state, condition);
            this.giveWay(target, state, struck, condition);
        }
    }
    /** Call it once per frame. */
    update(target: HitTarget, figure: Figure, state: TargetState, dt: number): void {
        if (dt <= 0 || isSmallThing(target, figure)) {
            if (dt > 0 && isExplosive(target)) {
                this.fires.update(target, figure, state, dt);
            }
            return;
        }
        const { condition } = state, known = this.seen.get(state) ?? condition, { ctx: { random } } = this.tools;
        if (known !== condition) {
            this.seen.set(state, condition);
            if (condition < known) {
                this.rebuild(target);
            }
        }
        this.fires.update(target, figure, state, dt);
        const shorts = state.shocked > 0 ? SHOCKED_SHORTS * Math.min(1, state.shocked) : condition >= Condition.Damaged && isElectric(target) && !isDark(target) ? SHORTS * (condition - 1) : 0;
        if (shorts && state.marks.length && random.chance(shorts * dt)) {
            const struck = this.tools.surfaces.show(target, random.pick(state.marks));
            struck && this.short(target, state, struck);
        }
    }
    /** Lamps go out for a moment, whatever stands on a post swings with the blow. */
    private rattle(target: HitTarget, { x, z }: Struck, push: number, { dx, dz }: Blow): void {
        const { ctx: { models, kit, signals, amount }, types, surfaces } = this.tools, figure = surfaces.getFigure(target), lamp = push > RATTLE ? figure?.locate("lamp", new THREE.Vector3()) : undefined;
        models.shake?.(target, dx, dz, push);
        if (lamp) {
            kit.burst(types.crackle, amount(4 + 6 * push), lamp.x, lamp.y, lamp.z, 120, 60);
            kit.flash(lamp.x, lamp.y, lamp.z, 150, "electric", 0.12, 0.5);
            signals.surge.emit({ x, z, ...LAMPLIGHT });
        }
    }
    /** Current jumps from a wound to whatever is near: a loose cable, another wound, the ground. */
    private short(target: HitTarget, { marks }: TargetState, { x, y, z, outX, outY, outZ }: Struck): void {
        const { ctx: { random }, surfaces, hangings } = this.tools, from = { x: x + outX * 4, y: y + outY * 4, z: z + outZ * 4 };
        const near: { x: number; y: number; z: number }[] = [];
        for (const mark of marks) {
            const place = hangings.findTip(mark) ?? (isConductive(mark) ? surfaces.show(target, mark) : undefined);
            if (place && near.length < 4) {
                const far = Math.hypot(place.x - x, place.y - y, place.z - z);
                if (far > 20 && far < LEAP) {
                    near.push({ x: place.x, y: place.y, z: place.z });
                }
            }
        }
        strikeArc(this.tools, from, near.length ? random.pick(near) : { x: x + outX * 30 + outZ * random.spread(110), y: Math.max(target.position.worldPosition.y, y - random.range(30, 120)), z: z + outZ * 30 - outX * random.spread(110) });
    }
    /** Parts of the wall come down around the last hit, behind so much dust that nobody sees the building change. */
    private giveWay(target: HitTarget, state: TargetState, struck: Struck, condition: Condition): void {
        const { ctx: { random, signals, amount }, timeline } = this.tools, { x, y, z } = struck;
        const breaks = amount(BREAKS[condition]);
        for (let i = 0; i < breaks; i++) {
            timeline.after(0.08 + i * random.range(0.09, 0.2), () => {
                const place = i ? this.findBeside(target, struck) : struck;
                if (place && target.isSpawned) {
                    this.matter.tearDown(target, state, place, 0.55 + 0.15 * condition);
                }
            });
        }
        this.raiseDust(target, amount(DUST[condition]));
        if (condition >= Condition.Damaged) {
            signals.creak.emit({ x, y, z, size: 3, fabric: getFabric(target) });
        }
    }
    /** Another place on the same side. */
    private findBeside(target: HitTarget, { x, y, z, outX, outZ }: Struck): Struck | undefined {
        const { ctx: { random }, surfaces } = this.tools, across = Math.hypot(outX, outZ), shot = {}, isWall = across > 0.3, angle = random.next() * Math.PI * 2;
        const dx = isWall ? -outX / across : Math.cos(angle), dz = isWall ? -outZ / across : Math.sin(angle), side = random.spread(AROUND);
        surfaces.remember(shot, { x: x - dz * side, y: Math.max(target.position.worldPosition.y + 20, y + random.range(-90, 70)), z: z + dx * side });
        return surfaces.find(target, { dx, dz, fromAbove: false, shot });
    }
    private rebuild(target: HitTarget): void {
        const { ctx: { random, kit, signals, amount }, types, surfaces, timeline } = this.tools;
        this.raiseDust(target, amount(6));
        for (let i = 0; i < WORKPLACES; i++) {
            timeline.after(i * 0.16, () => {
                const angle = random.next() * Math.PI * 2, place = target.isSpawned ? surfaces.find(target, { dx: Math.cos(angle), dz: Math.sin(angle), fromAbove: random.chance(0.4) }, i) : undefined;
                if (place) {
                    const { x, y, z, point: { matter = "concrete" } } = place, isWelded = isMetal(matter);
                    kit.burst(isWelded ? types.crackle : kit.chip, amount(5), x, y, z, 130, 150);
                    signals.mend.emit({ x, y, z, material: isWelded ? "metal" : "wood" });
                }
            });
        }
    }
    /** Around the whole building, out of its walls and along the ground. */
    private raiseDust(target: HitTarget, count: number): void {
        const { ctx: { random, particles, weather }, types, surfaces } = this.tools, row = types.getCloudRow(getFabric(target)), wet = Math.max(weather.wetness, weather.rain);
        for (let i = Math.round(count * (1 - 0.5 * wet)); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, place = surfaces.find(target, { dx: Math.cos(angle), dz: Math.sin(angle), fromAbove: false }, i);
            if (place) {
                const { x, y, z, outX, outZ } = place;
                particles.spawn(types.wallDust[1], x + outX * 12, y, z + outZ * 12, outX * random.range(40, 130), random.range(-60, 40), outZ * random.range(40, 130), 2, row, 1.6);
                particles.spawn(types.trickle, x + outX * 6, y + 20, z + outZ * 6, outX * 20, -40, outZ * 20, 1.5, row);
            }
        }
    }
}
/** Generators, switchgear and coils. */
function isElectric({ rules, armedTrait }: HitTarget): boolean {
    return (rules?.power ?? 0) > 0 || !!armedTrait?.primaryWeapon?.rules?.isElectricBolt;
}
/** The current is off. */
function isDark(target: HitTarget): boolean {
    return target.poweredTrait?.isPoweredOn?.() === false;
}
/** Whether an arc finds metal at a mark: where something was torn open, there always is some. */
function isConductive({ kind, matter }: HitMark): boolean {
    return kind === MarkKind.Hole || kind === MarkKind.Gap || !!matter && isMetal(matter);
}
