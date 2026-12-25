import * as THREE from "three";
import { EventType } from "@/game/event/EventType";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { Demise } from "../core/Terrain";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import type { Blast } from "../core/VfxSignals";
import { getGloom } from "../life/gloom";
import { LifeStage } from "../life/LifeStage";
import { toPlace } from "../weather/places";
import { Alarm } from "./base/Alarm";
import { Bases } from "./base/Bases";
import { Crows } from "./base/Crows";
import { Searchlights } from "./base/Searchlights";
import { Tremor } from "./base/Tremor";
import { Cinders } from "./Cinders";
import { FarGuns } from "./front/FarGuns";
import { Flares } from "./front/Flares";
import { Horizon } from "./front/Horizon";
import { Overflight } from "./front/Overflight";
import { Tracers } from "./front/Tracers";
import { GroundScars } from "./ground/GroundScars";
import { OldFields } from "./ground/OldFields";
import { Relics } from "./ground/Relics";
import { HeatHaze } from "./HeatHaze";
import { BurningHouses } from "./smoke/BurningHouses";
import { SmokeColumns } from "./smoke/SmokeColumns";
import { WarLight } from "./WarLight";
import { Trace, WarMap } from "./WarMap";
import { defineWarSprites } from "./warSprites";
/** Explosions from this power on light up more than the ground around them. */
const FAR_LIGHT = 1.3;
/** Damage of the smallest gun whose barrel gets hot, and of one whose shot shakes everything like the explosion of a tank. */
const HEAVY_DAMAGE = 60;
const SHAKING_DAMAGE = 150;
/** How dark the smoke of houses and trees is. */
const HOUSE_SOOT: readonly [number, number] = [0.45, 0.8];
const FIRE_LIGHT = new THREE.Vector3(1, 0.62, 0.26);
/** Darkness from which on star shells and tracers can be seen. */
const DUSK = 0.32;
/** How often a barrage at the front comes with a star shell or with anti-aircraft fire. */
const FLARE_CHANCE = 0.6;
const TRACER_CHANCE = 0.7;
/** The atmosphere of war: what many small fights add up to, and the war beyond the edge of the map. */
export class WarModule implements VfxModule {
    readonly name = "war";
    readonly canWait = true;
    map!: WarMap;
    columns!: SmokeColumns;
    houses!: BurningHouses;
    light!: WarLight;
    cinders!: Cinders;
    haze!: HeatHaze;
    scars!: GroundScars;
    relics!: Relics;
    fields!: OldFields;
    guns!: FarGuns;
    flares!: Flares;
    tracers!: Tracers;
    overflight!: Overflight;
    alarm!: Alarm;
    searchlights!: Searchlights;
    tremor!: Tremor;
    crows!: Crows;
    private ctx!: VfxContext;
    private stage!: LifeStage;
    private bases = new Bases();
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        const sprites = defineWarSprites(ctx.sprites);
        const isGentle = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const horizon = new Horizon(ctx);
        this.map = new WarMap(ctx.ground.width, ctx.ground.height);
        this.stage = new LifeStage(ctx);
        this.columns = new SmokeColumns(ctx);
        this.houses = new BurningHouses(this.columns, this.bases, ctx.air);
        this.light = new WarLight(ctx, this.map);
        this.scars = new GroundScars(ctx, this.map);
        this.cinders = new Cinders(ctx, this.map, sprites);
        this.haze = new HeatHaze(ctx);
        this.relics = new Relics(ctx, this.stage, sprites);
        this.fields = new OldFields(ctx, this.map, this.columns, this.relics);
        this.guns = new FarGuns(ctx, this.light, horizon, isGentle);
        this.flares = new Flares(ctx, this.light, this.stage, horizon, sprites);
        this.tracers = new Tracers(ctx, horizon, sprites);
        this.overflight = new Overflight(ctx, horizon);
        this.tremor = new Tremor(ctx, this.bases);
        this.alarm = new Alarm(ctx, this.stage, this.bases, this.tremor);
        this.searchlights = new Searchlights(ctx, this.stage, this.bases, this.tremor);
        this.crows = new Crows(ctx, this.stage, this.map);
        this.onQualityChange(ctx.quality);
        ctx.signals.blast.on((blast) => this.blast(blast));
        ctx.signals.fire.on(({ x, y, z, size, seconds, isOily }) => {
            const isAtSea = ctx.ground.isWater(x, z, y);
            this.columns.add({ x, y, z, size, seconds, soot: isOily || isAtSea ? 1 : ctx.random.range(...HOUSE_SOOT), isAtSea });
            this.cinders.add(x, y, z, size, seconds);
        });
    }
    connect(world: VfxWorld): void {
        for (const part of [this.columns, this.bases, this.relics, this.fields]) {
            part.connect(world);
        }
        world.on(EventType.WeaponFire, ({ gameObject, weapon }) => {
            const { x, y, z } = gameObject.position.worldPosition;
            if (world.isRevealed(x, z)) {
                this.map.add(Trace.Heat, x, z, 0.004, 700);
                this.map.add(Trace.Litter, x, z, 0.006, 500);
                if (weapon.rules.damage >= HEAVY_DAMAGE && gameObject.isVehicle()) {
                    const strength = Math.min(1, weapon.rules.damage / SHAKING_DAMAGE);
                    this.haze.heat(x, y, z);
                    this.tremor.shake(x, y, z, strength);
                    this.ctx.signals.shock.emit({ x, y, z, strength });
                }
            }
        });
        world.on(EventType.InflictDamage, ({ target, attacker, prevHealth, currentHealth }) => {
            if (attacker?.player && attacker.player !== target.owner && target.isBuilding?.() && this.bases.isCombatant(target.owner)) {
                const { x, z } = target.position.worldPosition;
                this.alarm.raise(target.owner, x, z, prevHealth - currentHealth);
            }
        });
    }
    update({ dt, time, realDt }: VfxFrame): void {
        const { ctx, map, stage } = this;
        const { x, z } = toPlace(ctx.view.centerX, ctx.view.centerY);
        const gloom = getGloom(ctx, x, z);
        const { tension } = map;
        const isRich = ctx.quality.tier > EffectsQuality.Minimal;
        map.update(dt, ctx.weather.rain);
        stage.begin();
        this.houses.update(dt);
        this.columns.update(dt, time, realDt);
        this.cinders.update(dt);
        if (isRich) {
            if (this.guns.update(dt, tension, gloom) && gloom > DUSK) {
                if (ctx.random.chance(FLARE_CHANCE)) {
                    this.flares.launch();
                }
                if (ctx.random.chance(TRACER_CHANCE)) {
                    this.tracers.open(ctx.random.int(1, 3));
                }
            }
            this.alarm.update(dt);
        }
        this.flares.update(dt);
        this.tracers.update(dt);
        this.overflight.update(dt, tension, ctx.quality.tier > EffectsQuality.Low);
        this.searchlights.update(dt, gloom);
        this.tremor.update(dt);
        this.crows.update(dt);
        this.relics.update(dt);
        stage.end();
        this.haze.update(dt, time, realDt, this.cinders.fires);
        this.light.update(dt);
        this.scars.update(isRich);
        this.fields.update(isRich);
    }
    onQualityChange(profile: QualityProfile): void {
        this.columns.setQuality(profile);
        this.stage.applyQuality(profile);
    }
    dispose(): void {
        for (const part of [this.columns, this.haze, this.overflight, this.searchlights, this.light, this.scars, this.stage, this.map]) {
            part?.dispose();
        }
    }
    private blast({ x, y, z, power, kind }: Blast): void {
        const { map } = this;
        const force = Math.sqrt(power);
        this.crows.startle(x, z, power);
        this.tremor.shake(x, y, z, power);
        this.relics.blast(x, y, z, power);
        this.columns.push(x, y, z, power);
        map.add(Trace.Heat, x, z, Math.min(0.5, 0.075 * power), 900 + 500 * force);
        map.add(Trace.Litter, x, z, Math.min(0.6, 0.12 * power), 500 + 200 * force);
        if (kind !== "electric" && kind !== "toxic") {
            // What bursts high in the air, such as the shells of flak, does not reach the ground with its heat.
            const reach = 420 + 260 * force, near = Math.min(1, Math.max(0, 1 - (y - this.ctx.ground.mapY(x, z)) / reach));
            if (near > 0) {
                map.add(Trace.Burn, x, z, Math.min(0.7, 0.14 * power) * near, reach);
                // Heat and splinters: under fire for long a meadow dies far beyond the craters.
                this.ctx.terrain.killTurf(x, z, reach, Math.min(0.3, 0.05 * power) * near, Demise.Withered);
            }
            this.cinders.burst(x, y, z, power);
            if (power >= FAR_LIGHT) {
                this.light.flash(x, z, Math.min(4200, 900 + 900 * force), FIRE_LIGHT, 0.4 + 0.3 * force, Math.min(0.75, 0.24 + 0.1 * power));
            }
        }
    }
}
