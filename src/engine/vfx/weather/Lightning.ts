import { Coords } from "@/game/Coords";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { BoltLayer } from "./layers/BoltLayer";
import { toPlace, type Place } from "./places";
const TILE = Coords.LEPTONS_PER_TILE;
/** A bolt never comes closer than this to a unit or building: it must not look like the weapon of the game. */
const SAFE_DISTANCE = 6 * TILE;
const PLACE_ATTEMPTS = 10;
/** Share of the flashes in which the bolt itself is seen. */
const BOLT_SHARE = 0.45;
/** Shortest match time between two flashes. */
const SHORTEST_PAUSE = 4;
/** Pixels. A bolt always starts above the view. */
const BOLT_HEIGHT = 560;
/** Real seconds of a step. A bolt feels its way down first, then it flares up twice and fades. */
const STEP_SECONDS = 0.055;
const FLASH = [0.08, 1, 0.35, 0.8, 0.5, 0.25, 0.1];
const BOLT = [0.4, 1, 0.55, 1, 0.6, 0.3, 0.12];
const GLOW = [1, 6, 3, 5, 2, 1, 0];
/** For people who asked for less motion: one soft light instead of flicker. */
const GENTLE_FLASH = [0.1, 0.2, 0.25, 0.25, 0.2, 0.15, 0.1];
/** Sheet lightning behind the horizon starts this many tiles away. */
const HORIZON = [35, 70] as const;
const MAX_FIRES = 4;
const FIRE_SECONDS = 3.5;
/** Share of this time with flames, after it there is only smoke. */
const FLAMES_SHARE = 0.6;
/** Compared to a burning tank. */
const FIRE_SIZE = 0.3;
interface Fire {
    x: number;
    y: number;
    z: number;
    age: number;
    clock: number;
}
/** Flashes and bolts of a thunderstorm. They hit empty ground only and hurt nobody. */
export class Lightning {
    /** 0 to 1, how bright the sky is right now. */
    flash = 0;
    private world?: VfxWorld;
    private pause = SHORTEST_PAUSE;
    /** What is left of the random wait after the pause, 1 = average. Counts down faster the more often it flashes. */
    private wait = 1;
    /** Real seconds since the last flash. */
    private age = Infinity;
    private strength = 0;
    private hasBolt = false;
    private impact?: Place;
    /** Where the bolt stands. */
    private foot?: { x: number; y: number; z: number };
    private fires: Fire[] = [];
    /** @param isGentle No flicker */
    constructor(private ctx: VfxContext, private bolt: BoltLayer, private isGentle: boolean) { }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    /**
     * @param seconds Match time, 0 while paused
     * @param realSeconds A flash goes on in a paused match, or it would light up the menu
     * @param perMinute How often it flashes
     */
    update(seconds: number, realSeconds: number, perMinute: number): void {
        const { random } = this.ctx;
        if (perMinute > 0) {
            this.pause -= seconds;
            if (this.pause <= 0) {
                this.wait -= seconds / Math.max(1, 60 / perMinute - SHORTEST_PAUSE);
            }
            if (this.wait <= 0) {
                this.pause = SHORTEST_PAUSE;
                this.wait = -Math.log(1 - random.next());
                const place = random.chance(BOLT_SHARE) ? this.findPlace() : undefined;
                place ? this.strike(place.x, place.z, random.range(0.75, 1)) : this.flicker(random.range(0.3, 0.7));
            }
        }
        this.age += realSeconds;
        this.drawFlash();
        this.updateFires(seconds);
    }
    /** A bolt hits the ground. @param strength 0 to 1 */
    strike(x: number, z: number, strength: number = 1): void {
        const { ground, view, random } = this.ctx;
        const y = ground.groundY(x, z);
        const footX = view.toScreenX(x, z);
        const footY = view.toScreenY(x, y, z);
        this.bolt.grow(random, footX, footY, Math.max(BOLT_HEIGHT, footY - view.centerY + view.halfHeight + 60), viewFrame.isSolid);
        this.start(strength, true);
        this.impact = { x, z };
        this.foot = { x, y, z };
    }
    /** Lightning behind the horizon: light without a bolt. @param strength 0 to 1 */
    flicker(strength: number): void {
        this.start(strength, false);
        const { x, z } = this.findHorizon();
        this.ctx.signals.lightning.emit({ x, z, strength });
    }
    /** An empty place in the view, undefined if there is none. */
    findPlace(): Place | undefined {
        const { view, random, ground } = this.ctx;
        for (let attempt = 0; attempt < PLACE_ATTEMPTS; attempt++) {
            const { x, z } = toPlace(view.centerX + random.spread(view.halfWidth * 0.9), view.centerY + random.range(-0.4, 0.9) * view.halfHeight);
            if (ground.indexAt(x, z) >= 0 && (this.world?.isRevealed(x, z) ?? true) && this.isEmpty(x, z)) {
                return { x, z };
            }
        }
        return undefined;
    }
    private isEmpty(x: number, z: number): boolean {
        const { ground } = this.ctx;
        for (let dz = -4; dz <= 4; dz += 2) {
            for (let dx = -4; dx <= 4; dx += 2) {
                if (ground.hasRoof(x + dx * TILE, z + dz * TILE)) {
                    return false;
                }
            }
        }
        if (ground.floorY(x, z, Infinity) !== ground.groundY(x, z)) {
            return false;
        }
        const { scan } = this.world ?? {};
        return !scan || ![scan.vehicles, scan.infantry, scan.aircraft, scan.buildings].some((list) => list.some((object) => {
            const { x: ox, z: oz } = object.position.worldPosition;
            return Math.hypot(ox - x, oz - z) < SAFE_DISTANCE;
        }));
    }
    /** Far away in the open, never at a place the player has not explored. */
    private findHorizon(): Place {
        const { view, random } = this.ctx;
        const { x, z } = toPlace(view.centerX, view.centerY);
        const angle = random.next() * Math.PI * 2;
        let far = random.range(...HORIZON) * TILE;
        const place = () => ({ x: x + Math.cos(angle) * far, z: z + Math.sin(angle) * far });
        for (let i = 0; i < 4 && this.world && !this.world.isRevealed(place().x, place().z); i++) {
            far *= 1.6;
        }
        return place();
    }
    private start(strength: number, hasBolt: boolean): void {
        this.age = 0;
        this.strength = strength;
        this.hasBolt = hasBolt;
        this.impact = undefined;
    }
    private drawFlash(): void {
        const step = Math.floor(this.age / STEP_SECONDS);
        const { foot, ctx: { view } } = this;
        this.flash = this.strength * readFlash(this.isGentle ? GENTLE_FLASH : FLASH, this.age, viewFrame.isSolid);
        if (foot && viewFrame.isSolid) {
            this.bolt.move(view.toScreenX(foot.x, foot.z), view.toScreenY(foot.x, foot.y, foot.z));
        }
        this.bolt.draw(step ? 1 : this.age / STEP_SECONDS, GLOW[step] ?? 0, this.hasBolt ? readFlash(BOLT, this.age, viewFrame.isSolid) : 0);
        if (this.impact && step) {
            const { x, z } = this.impact;
            this.impact = undefined;
            this.hit(x, z);
        }
    }
    private hit(x: number, z: number): void {
        const { ctx, strength } = this;
        const { kit, ground, terrain, particles, random } = ctx;
        const y = ground.groundY(x, z);
        kit.flash(x, y, z, 3 * TILE, "electric", 0.4, strength * 0.6);
        if (ground.isWater(x, z) || terrain.waterAt(x, z) > 2) {
            kit.splash(x, y, z, 2.2);
            kit.burst(kit.steam, ctx.amount(9), x, y + 10, z, 160, 160);
        }
        else {
            terrain.scorch(x, z, 95, 0.9);
            kit.burst(kit.spark, ctx.amount(18), x, y + 6, z, 420, 520, 1, ctx.palette.row("electric"));
            kit.burst(kit.chip, ctx.amount(9), x, y + 6, z, 260, 480, 1, kit.surfaceRow(ground.surfaceAt(x, z)));
            kit.burst(kit.steam, ctx.amount(7), x, y + 8, z, 130, 110);
            for (let i = ctx.amount(4); i > 0; i--) {
                particles.spawn(kit.flame, x + random.spread(40), y, z + random.spread(40));
            }
            if (this.fires.length >= MAX_FIRES) {
                this.fires.shift();
            }
            this.fires.push({ x, y, z, age: 0, clock: 0 });
            ctx.signals.fire.emit({ x, y, z, seconds: FIRE_SECONDS * FLAMES_SHARE, size: FIRE_SIZE });
        }
        ctx.signals.lightning.emit({ x, z, strength });
    }
    /** What was hit burns for a moment, until the rain has put it out: first steam, then thin smoke. */
    private updateFires(seconds: number): void {
        const { ctx, fires } = this;
        const { kit, particles, random, weather } = ctx;
        for (const fire of fires) {
            fire.age += seconds * (1 + weather.rain);
            fire.clock += seconds * 9;
            while (fire.clock >= 1) {
                fire.clock -= 1;
                const type = fire.age > FIRE_SECONDS * FLAMES_SHARE ? kit.wisp : random.chance(0.4 + weather.rain * 0.4) ? kit.steam : kit.flame;
                particles.spawn(type, fire.x + random.spread(45), fire.y + 4, fire.z + random.spread(45), 0, type === kit.flame ? 0 : 60, 0, 1, -1, 0.7);
            }
        }
        this.fires = fires.filter(({ age }) => age < FIRE_SECONDS);
    }
}
/** Brightness at a time in seconds, 0 after the last step. The classic view flickers in steps, the 3D view goes from one to the next. */
export function readFlash(steps: readonly number[], seconds: number, isSmooth: boolean): number {
    const at = seconds / STEP_SECONDS, step = Math.floor(at), light = steps[step] ?? 0;
    return isSmooth && step < steps.length ? light + ((steps[step + 1] ?? 0) - light) * (at - step) : light;
}
