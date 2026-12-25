import { airField } from "../air/AirField";
import * as THREE from "three";
import { setLate, setPreparation } from "@/engine/gfx/rehearsal/cues";
import { getVisualQuality } from "@/performance/quality/QualityManager";
import { EffectsQuality, getQualityProfile, type QualityProfile } from "@/performance/quality/VisualQuality";
import { EventType } from "@/game/event/EventType";
import type { TerrainBreachEvent } from "@/game/event/TerrainBreachEvent";
import { getFlightRecorder } from "@/engine/gfx/recovery/FlightRecorder";
import { ShroudType } from "@/game/map/MapShroud";
import { BodyPool } from "./BodyPool";
import { DecalPool } from "./DecalPool";
import { GroundModel } from "./GroundModel";
import { GroundZeros } from "./GroundZeros";
import { GroundRide } from "./GroundRide";
import type { LampBatches } from "./LampLight";
import { LightGrid } from "./LightGrid";
import { ModelPlaces } from "./ModelPlaces";
import { OpenWater } from "./OpenWater";
import { ParticlePool } from "./ParticlePool";
import { PieceMaker } from "./pieces/PieceMaker";
import { SceneScan } from "./SceneScan";
import { SpriteBank } from "./SpriteBank";
import { BatchMode, SpriteBatch } from "./SpriteBatch";
import { Terrain } from "./Terrain";
import { Turns } from "./Turns";
import type { VfxContext, VfxFrame, VfxModule, VfxSource, VfxWorld } from "./VfxContext";
import { VfxKit } from "./VfxKit";
import { VfxPalette } from "./VfxPalette";
import { VfxRandom } from "./VfxRandom";
import { VfxSignals } from "./VfxSignals";
import { viewFrame } from "./ViewFrame";
import { ViewWindow } from "./ViewWindow";
import { WeatherKind } from "../WeatherInfo";
import { LiveOreField } from "@/engine/view3d/ground/ore/LiveOreField";
const USUAL_SPEED = 2;
const MAX_STEP = 0.05;
const GLOW_CAPACITY = 1500;
/** Times as many lights in the 3D view, where each of them is a small lamp and not a picture that covers half the screen. */
const SOLID_LAMPS = 3;
interface Slot {
    module: VfxModule;
    failed: boolean;
    cleanups: (() => void)[];
    /** What has passed since the last turn of its small things. */
    owed: { dt: number; time: number; realDt: number };
}
/** Groups of `Turns`: what flies and falls by the rules of the core, and what the modules move. */
const BODIES = 0;
const LOOSE = 1;
export type MatchView = Omit<VfxWorld, "on" | "guard" | "onDispose" | "isRevealed" | "scan">;
/**
 * Runs all effects of the battlefield. It only ever reads from the match, and an
 * error in a module switches that module off instead of ending the match.
 */
export class VfxSystem {
    readonly ctx: VfxContext;
    private root = new THREE.Object3D();
    private slots: Slot[] = [];
    private solid: SpriteBatch;
    private glow: SpriteBatch;
    private lights: SpriteBatch;
    private marks: SpriteBatch;
    private bank = new SpriteBank();
    private palette = new VfxPalette();
    private ground: GroundModel;
    private ore: LiveOreField;
    private light: LightGrid;
    private view: ViewWindow;
    private particles: ParticlePool;
    private bodies: BodyPool;
    private decals: DecalPool;
    private quality = getVisualQuality();
    private lastTime?: number;
    /** Time of a frame whose camera still has to move. */
    private due?: number;
    /** The clock of the match: `time` and `dt` in seconds stand still while it is paused, `realDt` goes on. */
    readonly frame = { dt: 0, time: 0, realDt: 0 };
    private readonly turns = new Turns();
    /** Seconds that bodies and particles have still to go. */
    private owed = 0;
    private failed = false;
    private world?: MatchView;
    private scan?: SceneScan;
    private signals = new VfxSignals();
    private zeros = new GroundZeros();
    private canvas?: HTMLCanvasElement;
    private readonly forget: () => void;
    private stopReshaping?: () => void;
    /** What stands on breaking ground. */
    private ride?: GroundRide;
    constructor(private source: VfxSource) {
        const random = new VfxRandom();
        const { bank, palette } = this;
        bank.isOpening = true;
        this.root.name = "vfx";
        this.root.matrixAutoUpdate = false;
        setPreparation(this.root, () => this.slots.forEach((slot) => this.furnish(slot, () => slot.module.rehearse?.())));
        // Sized for a good device, so that the level can go up during a match.
        const room = getQualityProfile(this.quality.profile.value.tier === EffectsQuality.Ultra
            ? EffectsQuality.Ultra : EffectsQuality.High);
        this.solid = new SpriteBatch(room.maxParticles * 2 + room.maxBodies * 2, bank, palette, BatchMode.Solid, 3);
        this.solid.expectShadows();
        this.glow = new SpriteBatch(GLOW_CAPACITY, bank, palette, BatchMode.Glow, 8);
        const lamps: LampBatches = new Set();
        this.lights = new SpriteBatch(room.groundLights * SOLID_LAMPS, bank, palette, BatchMode.Light, 6, { depthTest: false, lamps });
        this.marks = new SpriteBatch(room.maxDecals, bank, palette, BatchMode.Solid, -0.5, { depthWrite: false });
        for (const batch of [this.solid, this.glow, this.lights, this.marks]) {
            this.root.add(batch.mesh);
        }
        this.ground = new GroundModel(source.map, source.theater);
        this.ore = new LiveOreField(source.map, this.ground.width, this.ground.height);
        this.light = new LightGrid(this.ground.width, this.ground.height, source.map.tiles, source.lighting);
        this.view = new ViewWindow(source.scene);
        const wind = { x: 0, z: 0 };
        this.particles = new ParticlePool(room.maxParticles, this.ground, this.light, this.view, wind, random, this.palette);
        const models = new ModelPlaces(), terrain = new Terrain(), maker = new PieceMaker(models, palette, random);
        this.decals = new DecalPool(this.marks, this.light, this.ground, maker, terrain);
        const kit = new VfxKit(bank, palette, this.particles, random, terrain, source.settings.gore);
        this.bodies = new BodyPool(room.maxBodies, this.ground, this.light, this.view, this.particles, this.decals, random,
            kit.shadow, palette.row("master"), maker, terrain);
        this.bodies.onSplash = (x, y, z, speed, radius) => {
            const size = Math.min(3, (speed * radius) / 6000 + 0.5);
            kit.splash(x, y, z, size);
            this.signals.splash.emit({ x, y, z, size });
        };
        this.forget = getFlightRecorder().describe("effects", () => {
            const { frame, particles, bodies, solid, glow, lights, marks, ctx: { weather } } = this;
            return { time: frame.time, speed: source.speed.value, weather, particles: particles.count, bodies: bodies.count,
                drawn: [solid.count, glow.count, lights.count, marks.count], failed: this.slots.filter((slot) => slot.failed).map((slot) => slot.module.name) };
        });
        const quality = this.quality;
        this.ctx = {
            source, random, palette, sprites: bank, ground: this.ground, ore: this.ore, terrain, water: new OpenWater(), light: this.light, lamps,
            view: this.view, wind, air: airField,
            particles: this.particles, bodies: this.bodies, decals: this.decals, kit, root: this.root,
            models, pieces: maker, traction: new Map(), signals: this.signals, zeros: this.zeros,
            weather: { kind: WeatherKind.Clear, intensity: 0, rain: 0, snowfall: 0, wetness: 0, snow: 0, hail: 0, ice: 0, heat: 0, parched: 0, gale: 0 },
            weatherPoses: new Map(),
            get quality() {
                return quality.profile.value;
            },
            amount: (count) => random.round(count * getDetail(quality.profile.value) * quality.load),
        };
        this.applyQuality(this.quality.profile.value);
        this.quality.profile.onChange.subscribe(this.applyQuality);
        source.scene.onCameraUpdate?.subscribe(this.handleCamera);
    }
    add(module: VfxModule): void {
        const slot: Slot = { module, failed: false, cleanups: [], owed: { dt: 0, time: 0, realDt: 0 } };
        this.slots.push(slot);
        this.furnish(slot, () => module.init(this.ctx));
    }
    /** Takes note of what a module hangs into the picture meanwhile, if that is for later. */
    private furnish(slot: Slot, action: () => void): void {
        if (!slot.module.comesLate) {
            this.run(slot, action);
            return;
        }
        const { stage } = viewFrame, places = stage ? [this.root, stage.water, stage.late] : [this.root];
        const before = places.map(({ children }) => new Set(children));
        this.run(slot, action);
        places.forEach(({ children }, i) => children.forEach((child) => before[i].has(child) || child.traverse((object) => setLate(object, true))));
    }
    /** Hands the match to all modules added so far. */
    connect(match: MatchView): void {
        this.world = match;
        this.canvas = match.renderer?.getCanvas?.();
        this.canvas?.addEventListener("webglcontextrestored", this.handleContextRestored);
        const getLocalPlayer = () => this.world?.localPlayer;
        // Before all modules, so that each of them finds the new ground when it hears that it has moved.
        const ride = this.ride = new GroundRide(this.ground, match.game.map, match.renderableManager);
        this.stopReshaping = match.game.events.subscribe(EventType.TerrainBreach, (event: TerrainBreachEvent) => {
            this.ground.reshape(event.cells.map(({ tile }) => tile), event.cause);
            ride.begin(event);
        });
        const allObjects = match.game.getWorld();
        const scan = (this.scan = new SceneScan(() => allObjects.getAllObjects(), this.view, this.isRevealed));
        for (const slot of this.slots) {
            const guard = <T extends unknown[], R>(handler: (...args: T) => R) => (...args: T) =>
                this.run(slot, () => handler(...args));
            const world: VfxWorld = {
                ...match,
                get localPlayer() {
                    return getLocalPlayer();
                },
                scan,
                on: (type, handler) => {
                    slot.cleanups.push(match.game.events.subscribe(type, guard(handler)));
                },
                guard,
                onDispose: (cleanup) => slot.cleanups.push(cleanup),
                isRevealed: this.isRevealed,
            };
            this.run(slot, () => slot.module.connect?.(world));
        }
        this.bank.isOpening = false;
    }
    /** A module that runs, by its name. */
    find(name: string): VfxModule | undefined {
        return this.slots.find((slot) => !slot.failed && slot.module.name === name)?.module;
    }
    changeLocalPlayer(player: any): void {
        if (this.world) {
            this.world = { ...this.world, localPlayer: player };
        }
    }
    create3DObject(): void { }
    get3DObject(): THREE.Object3D {
        return this.root;
    }
    /**
     * The scene updates everything in it before it moves its camera. The effects have to wait for the camera: with the
     * place and the direction of the last frame all of them would slide over the ground while the view moves or turns.
     */
    update(time: number): void {
        if (this.source.scene.onCameraUpdate) {
            this.due = time;
        }
        else {
            this.advance(time);
        }
    }
    private readonly handleCamera = (): void => {
        const { due } = this;
        if (due !== undefined) {
            this.due = undefined;
            this.advance(due);
        }
    };
    private advance(time: number): void {
        if (this.failed) {
            return;
        }
        try {
            this.step(time);
        }
        catch (error) {
            this.failed = true;
            this.root.visible = false;
            console.error("Battlefield effects were switched off after an error", error);
            // Sounds end and the original effects come back.
            this.closeAll();
        }
    }
    dispose(): void {
        this.source.scene.onCameraUpdate?.unsubscribe(this.handleCamera);
        this.quality.profile.onChange.unsubscribe(this.applyQuality);
        this.canvas?.removeEventListener("webglcontextrestored", this.handleContextRestored);
        this.closeAll();
        this.forget();
        this.stopReshaping?.();
        airField.clear();
        this.signals.clear();
        this.zeros.clear();
        for (const batch of [this.solid, this.glow, this.lights, this.marks]) {
            batch.dispose();
        }
        this.ground.dispose();
        this.ore.dispose();
        this.light.dispose();
        this.bank.dispose();
        this.palette.dispose();
    }
    private step(time: number): void {
        const realDt = this.lastTime === undefined ? 0 : Math.min(0.25, Math.max(0, (time - this.lastTime) / 1000));
        this.lastTime = time;
        const { frame } = this;
        frame.realDt = realDt;
        frame.dt = Math.min(MAX_STEP, realDt) * getEffectRate(this.source.speed.value);
        frame.time += frame.dt;
        const { motion } = this.ground, { turns } = this;
        motion.advance(frame.dt);
        // Whatever lies on ground that has moved in this frame has to know it at once.
        turns.advance(realDt, motion.touched.length > 0 || motion.turned.length > 0);
        this.light.forget(motion.turned);
        this.ride?.update();
        this.view.update();
        this.scan?.update(realDt);
        airField.update(frame.dt, this.ctx);
        this.ore.update(frame.dt);
        if (frame.dt > 0) {
            this.particles.startFrame();
        }
        for (const slot of this.slots) {
            if (!slot.failed) {
                this.updateSlot(slot, frame);
            }
        }
        this.zeros.update(frame.dt);
        if (frame.dt > 0) {
            const { weather } = this.ctx;
            this.decals.weather.snowfall = weather.snowfall;
            this.decals.weather.snow = this.ground.isSnowy ? 1 : weather.snow;
            this.owed += frame.dt;
            if (turns.has(BODIES)) {
                this.bodies.update(this.owed, turns.share(BODIES) < 1);
                this.particles.update(this.owed);
                this.decals.update(this.owed);
                this.owed = 0;
            }
        }
        this.solid.begin();
        this.glow.begin();
        this.lights.begin();
        this.lights.limit = this.quality.profile.value.groundLights * (viewFrame.isSolid ? SOLID_LAMPS : 1);
        this.bodies.draw(this.solid, turns.share(BODIES));
        this.particles.draw(this.solid, this.glow, this.lights, this.owed);
        this.solid.end();
        this.glow.end();
        this.lights.end();
    }
    private updateSlot(slot: Slot, frame: VfxFrame): void {
        const { module, owed } = slot;
        try {
            module.update?.(frame);
            if (module.later) {
                owed.dt += frame.dt;
                owed.realDt += frame.realDt;
                owed.time = frame.time;
                if (this.turns.has(LOOSE)) {
                    module.later(owed);
                    owed.dt = owed.realDt = 0;
                }
                module.between?.(this.turns.share(LOOSE));
            }
        }
        catch (error) {
            this.giveUp(slot, error);
        }
    }
    private run<R>(slot: Slot, action: () => R): R | undefined {
        if (slot.failed) {
            return undefined;
        }
        try {
            return action();
        }
        catch (error) {
            this.giveUp(slot, error);
            return undefined;
        }
    }
    private giveUp(slot: Slot, error: unknown): void {
        slot.failed = true;
        console.error(`The effect module "${slot.module.name}" was switched off after an error`, error);
        this.close(slot);
    }
    private closeAll(): void {
        for (const slot of this.slots.splice(0)) {
            if (!slot.failed) {
                slot.failed = true;
                this.close(slot);
            }
        }
    }
    private close(slot: Slot): void {
        for (const cleanup of slot.cleanups.splice(0)) {
            try {
                cleanup();
            }
            catch (error) {
                console.error(error);
            }
        }
        try {
            slot.module.dispose?.();
        }
        catch (error) {
            console.error(error);
        }
    }
    private applyQuality = (profile: QualityProfile): void => {
        this.particles.setLimit(profile.maxParticles);
        this.bodies.setLimit(profile.maxBodies);
        this.bodies.collisions = profile.tier >= EffectsQuality.Medium;
        this.decals.setLimit(profile.maxDecals);
        for (const slot of this.slots) {
            this.run(slot, () => slot.module.onQualityChange?.(profile));
        }
    };
    private handleContextRestored = (): void => {
        this.bank.invalidate();
        this.palette.texture.needsUpdate = true;
        this.ground.motion.invalidate();
        for (const slot of this.slots) {
            this.run(slot, () => slot.module.onContextRestored?.());
        }
    };
    private isRevealed = (x: number, z: number): boolean => {
        const player = this.world?.localPlayer;
        if (!player || player.isObserver) {
            return true;
        }
        const shroud = this.world!.game.mapShroudTrait.getPlayerShroud(player);
        const tile = this.world!.game.map.tiles.getByMapCoords(Math.floor(x / 256), Math.floor(z / 256));
        return !shroud || !tile || shroud.getShroudType(tile) !== ShroudType.Unexplored;
    };
}
/** Share of the full amount of particles that suits a quality level. */
function getDetail(profile: QualityProfile): number {
    return Math.min(1.5, Math.max(0.15, Math.sqrt(profile.maxParticles / 5000)));
}
/** Effects follow the match speed, but less than in proportion, so that fast matches stay readable. */
function getEffectRate(speed: number): number {
    return speed < 0.01 ? 0 : Math.min(1.8, Math.max(0.5, Math.pow(speed / USUAL_SPEED, 0.6)));
}
