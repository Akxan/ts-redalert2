import { FactoryStatus } from "@/game/gameobject/trait/FactoryTrait";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { airLens } from "../air/AirLens";
import { Surface } from "../core/GroundModel";
import { NEUTRAL_TINT } from "../core/LightGrid";
import { SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext, VfxFrame } from "../core/VfxContext";
import { Exhaust, isLively } from "./buildingRoles";
import { BuildingState, getBuildingState, type BuildingLooks } from "./BuildingLooks";
import type { Point } from "./Facade";
import { getGloom } from "./gloom";
import type { GroundDust } from "./GroundDust";
import type { LifeStage } from "./LifeStage";
import type { LifeTypes } from "./LifeTypes";
import type { LifeBuilding } from "./matchTypes";
import { Blink, RunningBuilding, type Lamp, type Vent } from "./RunningBuilding";
import type { Schedule } from "./Schedule";
import { getTorn } from "./tornSmoke";
import type { Viewer } from "./Viewer";
const MAX_TRACKED = 40;
/** Reading a picture takes up to a millisecond, so newcomers share the work. */
const NEW_PER_FRAME = 2;
const FORGET_SECONDS = 1;
const WARNING_PERIOD = 1.6;
const CHASE_PERIOD = 1.3;
const ALARM_PERIOD = 0.36;
const ALARM_SECONDS = 1.7;
const PUFF_SECONDS = 0.17;
/** How much smoke the end of a plume gives compared to a chimney. */
const TAIL_OUTPUT = 0.6;
/** So much more of it there is in a gale, where every puff soon falls apart. */
const TORN_OUTPUT = 2.2;
/** Wind that is strong enough to keep smoke from rising straight up, in world units per second. */
const DRAUGHT = 150;
/** World units of hot air above an opening for each pixel of its width: half its own width, and its height. Its strength in pixels. */
const HOT_MOUTH = 2.4;
const HOT_HEIGHT = [70, 7] as const;
const HOT_AIR = 0.85;
/** Openings from this width on are cooling towers, in pixels. */
const WIDE = 28;
/** A lamp throws light around it from this gloom on. */
const DUSK = 0.4;
/** Palette rows for the halo of each lamp colour. */
const HALOS = ["blood", "gold", "electric", "toxic"];
const point: Point = { x: 0, y: 0, z: 0 };
/** Smoke, steam, arcs and lamps of all buildings on the screen. */
export class RunningBuildings {
    private tracked = new Map<LifeBuilding, RunningBuilding>();
    private newcomers: LifeBuilding[] = [];
    private alarms = new Map<LifeBuilding, number>();
    private halos: number[];
    private time = 0;
    constructor(private ctx: VfxContext, private types: LifeTypes, private stage: LifeStage, private looks: BuildingLooks,
        private dust: GroundDust, private schedule: Schedule, private getViewer: () => Viewer) {
        this.halos = HALOS.map((name) => ctx.palette.row(name));
    }
    get count(): number {
        return this.tracked.size;
    }
    /** Call it a few times per second with all buildings in use on the screen. The others are forgotten after a second. */
    watch(buildings: Iterable<LifeBuilding>): void {
        this.newcomers.length = 0;
        for (const building of buildings) {
            const known = this.tracked.get(building);
            if (known) {
                known.seenAt = this.time;
            }
            else if (isLively(building.rules)) {
                this.newcomers.push(building);
            }
        }
    }
    forget(building: LifeBuilding): void {
        this.tracked.delete(building);
        this.alarms.delete(building);
    }
    /** Lights around a place go on and off for some seconds. */
    shock(x: number, z: number, radius: number, seconds: number): void {
        for (const { flicker, facade: { site } } of this.tracked.values()) {
            const distance = Math.hypot(site.x - x, site.z - z);
            if (distance < radius) {
                flicker.shock(seconds * (1 - (0.6 * distance) / radius));
            }
        }
    }
    /** A vehicle leaves: the gate lights up, steam hisses out on both sides, dust follows. */
    openGate(building: LifeBuilding): void {
        const facade = this.tracked.get(building)?.facade;
        if (!facade) {
            return;
        }
        const { particles, random, kit } = this.ctx;
        this.alarms.set(building, this.time + ALARM_SECONDS);
        facade.placeBeforeGate(0, 80, point);
        kit.flash(point.x, point.y, point.z, 260, "gold", ALARM_SECONDS, 0.6);
        this.schedule.repeat(0, 0.05, 18, () => {
            const side = random.sign();
            if (building.isSpawned && this.ctx.amount(1)) {
                facade.placeOnGate(side * 0.9, random.range(1, 14), point);
                particles.spawn(this.types.steamJet, point.x, point.y, point.z, random.range(80, 260), random.range(10, 90), side * random.range(40, 160));
            }
        });
        this.schedule.repeat(0.7, 0.09, 8, () => {
            if (building.isSpawned && this.ctx.amount(1)) {
                facade.placeBeforeGate(random.spread(0.8), 30, point);
                this.dust.puff(point.x, point.z, random.range(60, 200), random.range(5, 50), random.spread(90), Surface.Hard);
            }
        });
    }
    update({ dt, time }: VfxFrame): void {
        this.time = time;
        if (this.ctx.quality.tier <= EffectsQuality.Minimal) {
            this.tracked.clear();
            this.alarms.clear();
            return;
        }
        for (let i = 0; i < NEW_PER_FRAME && this.tracked.size < MAX_TRACKED && this.newcomers.length; i++) {
            this.track(this.newcomers.pop()!);
        }
        for (const [building, running] of this.tracked) {
            if (!building.isSpawned || time - running.seenAt > FORGET_SECONDS) {
                this.forget(building);
            }
            else {
                this.updateBuilding(running, dt);
            }
        }
    }
    private track(building: LifeBuilding): void {
        const running = new RunningBuilding(building, this.looks, this.ctx.random);
        running.seenAt = this.time;
        this.tracked.set(building, running);
    }
    private updateBuilding(running: RunningBuilding, dt: number): void {
        const { building, flicker, role } = running;
        const state = getBuildingState(building), model = this.ctx.models.find(building);
        if (state !== running.state || model !== running.model) {
            running.look(state, model);
        }
        const status = building.factoryTrait?.status ?? FactoryStatus.Idle;
        if (status !== running.lastFactoryStatus) {
            running.lastFactoryStatus = status;
            if (status === FactoryStatus.Delivering && role.hasGate) {
                this.openGate(building);
            }
        }
        flicker.update(!building.warpedOutTrait?.isActive() && this.getViewer().showsRunning(building, role), dt);
        const { x, z } = running.facade.site;
        const gloom = running.lamps.length ? getGloom(this.ctx, x, z) : 0;
        for (const lamp of running.lamps) {
            this.drawLamp(running, lamp, gloom);
        }
        if (flicker.level > 0.5) {
            this.breathe(running, dt);
        }
    }
    private drawLamp({ building, flicker }: RunningBuilding, lamp: Lamp, gloom: number): void {
        const { x, y, z, color } = lamp;
        const { light, palette, kit } = this.ctx;
        const isOn = flicker.level > 0.3 && this.isLit(building, lamp);
        this.stage.put(this.types.sprites.lamp, color * 2 + (isOn ? 1 : 0), palette.row("master"), x, y, z, 1,
            isOn ? NEUTRAL_TINT : light.tintAt(x, z), 7);
        if (!isOn) {
            return;
        }
        const isDark = gloom > DUSK;
        this.stage.glow.add(kit.sprites.glow[isDark ? 1 : 0], 0, this.halos[color], x, y, z, 1, 0,
            flicker.level * (0.35 + 0.2 * gloom), NEUTRAL_TINT, 9);
        if (isDark && lamp.blink !== Blink.Warning) {
            this.stage.lights.add(kit.sprites.pool[0], 0, this.halos[color], x, this.ctx.ground.groundY(x, z), z, 1, 0,
                flicker.level * gloom * 0.6, NEUTRAL_TINT, 0, SpriteFlag.None);
        }
    }
    private isLit(building: LifeBuilding, { blink, phase }: Lamp): boolean {
        switch (blink) {
            case Blink.Warning:
                return (this.time / WARNING_PERIOD + phase) % 1 < 0.42;
            case Blink.Chase:
                return (this.time / CHASE_PERIOD + 1 - phase) % 1 < 0.2;
            case Blink.Alarm:
                return (this.alarms.get(building) ?? 0) > this.time && (this.time / ALARM_PERIOD + phase) % 1 < 0.5;
            default:
                return true;
        }
    }
    private breathe(running: RunningBuilding, dt: number): void {
        const { exhaust, output } = running.role;
        if (exhaust === Exhaust.Arcs) {
            if (running.model) {
                return;
            }
            running.arcClock -= dt;
            if (running.arcClock <= 0) {
                // Wet air conducts better.
                running.arcClock = this.ctx.random.range(0.5, 1.8) / (1 + this.ctx.weather.rain);
                this.strike(running);
            }
            return;
        }
        const { gale } = this.ctx.weather, torn = getTorn(gale);
        for (const vent of running.vents) {
            if (running.model && airLens.isFine) {
                airLens.warm(vent, vent.x, vent.y, vent.z, 6 + vent.width * HOT_MOUTH, HOT_HEIGHT[0] + HOT_HEIGHT[1] * vent.width, HOT_AIR);
            }
            vent.clock -= (dt * output * (vent.isTail ? TAIL_OUTPUT + (1 - TAIL_OUTPUT) * torn : 1) * (1 + TORN_OUTPUT * gale)) / PUFF_SECONDS;
            if (vent.clock <= 0) {
                vent.clock += running.state === BuildingState.Damaged ? this.ctx.random.range(0.5, 2.2) : this.ctx.random.range(0.8, 1.2);
                if (this.ctx.amount(1)) {
                    running.follow(vent);
                    this.puff(vent, running.state === BuildingState.Damaged);
                }
            }
        }
    }
    private puff({ x, y, z, width, isSteam, isTail, mouthY, mark }: Vent, isDamaged: boolean): void {
        const { particles, random, palette, weather: { gale, rain }, wind } = this.ctx;
        const { chimneySteam, chimneySmoke, towerSteam, thinSteam, thinSmoke, tornSmoke, tornSteam } = this.types;
        const isWide = width >= WIDE;
        const reach = Math.max(0, width - (isWide ? 20 : 8)) / 2 * (128 / 30);
        // Across the picture, or anywhere in the round mouth of a model.
        const shift = random.spread(reach), depth = mark ? random.spread(reach) : -shift;
        const row = isDamaged ? palette.row("oil") : -1;
        if (random.chance(getTorn(gale))) {
            const pace = random.range(0.7, 1.05);
            particles.spawn(isSteam ? tornSteam : tornSmoke, x + shift, mouthY + 6, z + depth, wind.x * pace, random.range(10, 90), wind.z * pace, 1, row);
            return;
        }
        const type = isWide ? towerSteam : isSteam ? (isTail ? thinSteam : chimneySteam) : isTail ? thinSmoke : chimneySmoke;
        const calm = Math.max(0, 1 - Math.hypot(wind.x, wind.z) / DRAUGHT);
        particles.spawn(type, x + shift, y, z + depth, 12, random.range(70, 110) * (1 + 0.8 * calm), -12, 1, row, (1 - rain * 0.5) * (1 + 0.25 * calm));
    }
    /** A short arc from the highest point to something close to it, or down its own insulator. */
    private strike({ facade, electrodes }: RunningBuilding): void {
        const { random, particles, kit } = this.ctx;
        const { outline } = facade;
        const top = outline.highest();
        const column = electrodes.length ? random.pick(electrodes) : top.x + random.sign() * 4;
        const row = electrodes.length ? outline.topAt(column) + 4 : top.y + 16;
        const dx = column - top.x;
        const dy = row - top.y - 4;
        const length = Math.hypot(dx, dy);
        const type = this.types.arcs[length < 19 ? 0 : length < 31 ? 1 : 2];
        facade.place(Math.round((top.x + column) / 2), Math.round((top.y + 4 + row) / 2), point);
        const { x, y, z } = point;
        this.schedule.repeat(0, 0.07, random.int(2, 4), () => {
            // It hardly moves, but arcs turn into the direction of their flight.
            particles.spawn(type, x, y, z, dx * 0.01, -dy * 0.016, -dx * 0.01);
        });
        kit.flash(facade.site.frontX, facade.site.y, facade.site.frontZ, 170, "electric", 0.2, 0.4);
    }
}
