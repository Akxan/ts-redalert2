import { EventType } from "@/game/event/EventType";
import { SuperWeaponStatus } from "@/game/SuperWeapon";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { LampBatches, LampSink } from "../core/LampLight";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { makesWeapon } from "../energy/makesWeapon";
import { DeepLamps } from "../glow/DeepLamps";
import { GlowStrokes } from "../glow/GlowStrokes";
import { SurfaceMarks } from "../marks/SurfaceMarks";
import { CloudDeck } from "./CloudDeck";
import { growCloudNoise } from "./cloudNoise";
import { Downpour } from "./Downpour";
import { findGoal, type Goal } from "./highest";
import { StormDust } from "./stormDust";
import { Tempest, type TempestStage } from "./Tempest";
import { WeatherMachine, type WeatherMachineState } from "./WeatherMachine";
const TILE = 256;
const TICKS_PER_SECOND = 15;
const MOST_STORMS = 3;
/** Machines whose own small cloud is drawn at the same time. */
const MOST_CLOUDS = 2;
/** By quality level from Auto to Ultra: looks into the clouds, drops, and lines of light. */
const STEPS = [0, 6, 8, 11, 14, 20];
/** The clouds of a storm and the small one above a machine are painted in so many pixels. */
const CANVAS = [[0, 0], [220, 160], [260, 190], [340, 250], [420, 300], [420, 320]] as const;
const SMALL_CANVAS = [140, 112] as const;
/** World units per pixel of these. */
const PIXEL = 9;
const SMALL_PIXEL = 5;
const DROPS = [0, 0, 260, 900, 1900, 3000];
const STROKES = [0, 500, 1000, 1800, 2800, 3600];
const MARKS = 40;
/** Its clouds are at least so high above the ground that they do not hide the goal from a viewer. */
const LEAST_HEIGHT = 2050;
/** How dark it gets everywhere while the storm is on its way, and when it is there. */
const WARNING = 0.5;
/** Seconds in which that comes and goes. */
const DARKENS = 5;
const CLEARS = 7;
/** Seconds between two flashes behind the horizon before it breaks loose. */
const FAR_FLASH = [0.9, 2.6] as const;
/**
 * The lightning storm of the match in the 3D view: it announces itself with a dark sky over the whole map, gathers over its goal,
 * strikes and breaks up. The classic view keeps the storm of `energy/superWeapons.ts`.
 */
export class StormModule implements VfxModule {
    readonly name = "storm";
    readonly comesLate = true;
    private ctx!: VfxContext;
    private world?: VfxWorld;
    private dust!: StormDust;
    private storms: Tempest[] = [];
    private stage?: typeof viewFrame.stage;
    private decks: CloudDeck[] = [];
    private smallDecks: CloudDeck[] = [];
    /** The buildings that make storms, as far as one has seen them. */
    private machines = new Map<any, WeatherMachine>();
    private readonly deep = new DeepLamps();
    private readonly state: WeatherMachineState = { hasPower: false, charge: 0, isReady: false };
    private rains: Downpour[] = [];
    private strokes?: GlowStrokes;
    private marks?: SurfaceMarks;
    /** Somebody has a machine that makes storms. */
    private isWanted = false;
    /** Seconds until the storm that is on its way breaks loose. */
    private warning = 0;
    private gloom = 0;
    /** Light of flashes behind the horizon. */
    private far = 0;
    private pause = 1;
    /** Ticks of the match per second of the effects. */
    private pace = 2 * TICKS_PER_SECOND;
    /** Nothing of it is in the picture. */
    private isAsleep = true;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.dust = new StormDust(ctx);
        (ctx as VfxContext & { lamps: LampBatches }).lamps.add({ light: (lamps: LampSink) => this.shine(lamps) } as never);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const { game } = world, objects = game.getWorld(), look = world.guard((thing: any) => {
            this.isWanted ||= makesWeapon(thing, SuperWeaponType.LightningStorm, game.rules);
        });
        objects.getAllObjects().forEach(look);
        objects.onObjectSpawned.subscribe(look);
        world.onDispose(() => objects.onObjectSpawned.unsubscribe(look));
        world.on(EventType.SuperWeaponActivate, ({ target: type, owner }: { target: SuperWeaponType; owner: any }) => {
            if (type === SuperWeaponType.LightningStorm) {
                this.warning = Math.max(this.warning, this.toSeconds(game.rules.general.lightningStorm.deferment));
                this.machines.forEach((machine, building) => building.owner === owner && machine.fire());
            }
        });
        world.on(EventType.LightningStormManifest, ({ target }: any) => {
            if (viewFrame.isSolid && target) {
                this.open(target);
            }
        });
        world.on(EventType.LightningStormCloud, ({ position: { x, z } }: any) => {
            if (viewFrame.isSolid) {
                this.stormAt(x, z)?.announce(this.goalAt(x, z), this.toSeconds(this.getCloudTicks() / 2), world.isRevealed(x, z));
            }
        });
        world.on(EventType.WarheadDetonate, ({ position, isLightningStrike }: any) => {
            if (isLightningStrike && viewFrame.isSolid) {
                const { x, z } = position, isSeen = world.isRevealed(x, z);
                this.stormAt(x, z)?.strike(this.goalAt(x, z), isSeen ? this.dust : undefined, isSeen);
                this.ctx.signals.lightning.emit({ x, z, strength: 1, isMade: true });
                if (isSeen) {
                    this.ctx.signals.surge.emit({ x, z, radius: 5 * TILE, seconds: 0.5 });
                }
            }
        });
    }
    update({ dt, time, realDt }: VfxFrame): void {
        const ticks = dt > 0 ? realDt * TICKS_PER_SECOND * this.ctx.source.speed.value : 0;
        if (ticks) {
            this.pace = Math.min(90, Math.max(5, ticks / dt));
        }
        if (!this.follow()) {
            this.passUnseen(dt, ticks);
            return;
        }
        const { storms, ctx, decks, rains, strokes, marks, dust, stage } = this, { lightState } = stage!, wasAsleep = this.isAsleep;
        this.darken(dt);
        this.isAsleep = !this.findMachines() && !storms.length && this.gloom <= 0 && this.far <= 0;
        if (this.isAsleep && wasAsleep) {
            return;
        }
        this.far = Math.max(0, this.far - dt * 3.2);
        let light = this.far;
        decks.forEach((deck) => deck.hide());
        this.smallDecks.forEach((deck) => deck.hide());
        rains.forEach((rain) => rain.hide());
        strokes!.begin();
        marks?.begin();
        let slot = 0;
        for (let i = storms.length - 1; i >= 0; i--) {
            const storm = storms[i], index = storm.isGone ? -1 : slot++;
            storm.update(dt, ticks);
            storm.look(this.isAnyRevealed(storm), dt);
            light = Math.max(light, storm.light * (this.world?.isRevealed(storm.x, storm.z) ? 0.3 : 0.15));
            storm.draw({ deck: this.deckOf(index), rain: this.rainOf(index), strokes, marks, dust } as TempestStage, dt, 1 - 0.55 * this.gloom);
            if (storm.isOver) {
                storms.splice(i, 1);
            }
        }
        this.runMachines(strokes!, dt);
        strokes!.end(ctx);
        marks?.end();
        lightState.gloom = this.gloom;
        lightState.flash = Math.min(0.6, light);
        // Trees bend, flags stretch and smoke flies away before it.
        const { wind } = ctx, strength = Math.hypot(wind.x, wind.z) || 1, gust = 1 + 0.45 * Math.sin(time * 1.9) * Math.sin(time * 0.7 + 1), wanted = 430 * this.gloom * gust;
        if (strength < wanted) {
            wind.x *= wanted / strength;
            wind.z *= wanted / strength;
        }
    }
    onQualityChange(): void {
        this.drop();
    }
    /** The classic view shows none of it, but what is over in the match must not come back with the 3D view. */
    private passUnseen(dt: number, ticks: number): void {
        const { storms } = this;
        this.warning = Math.max(0, this.warning - dt);
        this.gloom = Math.max(0, this.gloom - dt / CLEARS);
        for (let i = storms.length - 1; i >= 0; i--) {
            storms[i].update(dt, ticks);
            if (storms[i].isOver) {
                storms.splice(i, 1);
            }
        }
    }
    dispose(): void {
        this.drop();
        this.storms.length = 0;
    }
    /** How dark it is, as a share of the full storm. */
    private darken(dt: number): void {
        const { random, signals, view } = this.ctx, rages = this.storms.some(({ isGone }) => !isGone);
        this.warning = Math.max(0, this.warning - dt);
        const strongest = this.storms.reduce((most, { strength }) => Math.max(most, strength), 0), wanted = rages ? WARNING + (1 - WARNING) * strongest : this.warning > 0 ? WARNING : 0;
        const step = dt / (wanted > this.gloom ? DARKENS * (rages ? 0.4 : 1) : CLEARS);
        this.gloom += Math.min(step, Math.max(-step, wanted - this.gloom));
        if (this.warning > 0 && !rages && dt > 0) {
            this.pause -= dt;
            if (this.pause <= 0) {
                this.pause = random.range(...FAR_FLASH);
                // It says that it comes, but not where to.
                this.far = random.range(0.12, 0.26) * (0.4 + this.gloom);
                const angle = random.next() * Math.PI * 2, { x, z } = viewFrame.toPlace(view.centerX, view.centerY, { x: 0, z: 0 });
                signals.lightning.emit({ x: x + Math.cos(angle) * 60 * TILE, z: z + Math.sin(angle) * 60 * TILE, strength: 0.35, isMade: true });
            }
        }
    }
    /** @returns Whether one of them may be on the screen */
    private findMachines(): boolean {
        const { machines, world, ctx } = this;
        let isNear = false;
        for (const building of world?.scan.buildings ?? []) {
            if (machines.has(building)) {
                isNear = true;
            }
            else if (makesWeapon(building, SuperWeaponType.LightningStorm, world!.game.rules)) {
                machines.set(building, new WeatherMachine(ctx));
                isNear = true;
            }
        }
        return isNear;
    }
    /** The buildings themselves: they gather a small storm and let it go. */
    private runMachines(strokes: GlowStrokes, dt: number): void {
        const { machines, state, world, ctx } = this, { models } = ctx as VfxContext & { models: ModelPlaces };
        let clouds = 0;
        machines.forEach((machine, building) => {
            if (!building.isSpawned) {
                machines.delete(building);
                return;
            }
            const figure = models.find(building), weapon = building.superWeaponTrait.getSuperWeapon(building), { x, z } = building.position.worldPosition;
            if (this.isAsleep || !figure?.isInView || !weapon || !world!.isRevealed(x, z)) {
                machine.hide();
                return;
            }
            state.hasPower = figure.hasPower && figure.built === 1 && !building.warpedOutTrait?.isActive();
            state.charge = weapon.getChargeProgress();
            state.isReady = weapon.status === SuperWeaponStatus.Ready;
            const deck = this.smallDeckOf(clouds);
            clouds += deck ? 1 : 0;
            machine.draw(strokes, deck, figure, state, dt, 1 - 0.55 * this.gloom);
        });
    }
    private shine(sink: LampSink): void {
        const lamps = this.deep.over(sink);
        this.storms.forEach((storm) => storm.shine(lamps));
        this.machines.forEach((machine) => machine.shine(lamps));
    }
    private open(tile: { rx: number; ry: number }): void {
        const { storms, world } = this, { lightningStorm, flightLevel } = world!.game.rules.general, x = (tile.rx + 0.5) * TILE, z = (tile.ry + 0.5) * TILE;
        if (storms.length >= MOST_STORMS) {
            storms.shift();
        }
        this.warning = 0;
        storms.push(new Tempest(this.ctx, x, this.floorAt(x, z), z, Math.max(LEAST_HEIGHT, flightLevel), Math.max(3, lightningStorm.cellSpread / 2) * TILE, lightningStorm.duration));
    }
    /** @returns Whether one knows some of the land below its clouds */
    private isAnyRevealed({ x, z, deckRadius }: Tempest): boolean {
        const { world } = this, far = deckRadius * 0.6;
        return world!.isRevealed(x, z) || world!.isRevealed(x + far, z) || world!.isRevealed(x - far, z) || world!.isRevealed(x, z + far) || world!.isRevealed(x, z - far);
    }
    private stormAt(x: number, z: number): Tempest | undefined {
        const { storms } = this;
        for (let i = storms.length - 1; i >= 0; i--) {
            if (storms[i].covers(x, z)) {
                return storms[i];
            }
        }
        return storms[storms.length - 1];
    }
    private goalAt(x: number, z: number): Goal {
        const { ctx, world } = this, y = this.floorAt(x, z);
        return world!.isRevealed(x, z) && ctx.view.contains(x, y, z, 260) ? findGoal(ctx, world!.game.map, x, y, z) : { x, y, z, floor: y, girth: 0, footX: x, footZ: z };
    }
    private floorAt(x: number, z: number): number {
        return this.ctx.ground.floorY(x, z, Infinity);
    }
    private toSeconds(ticks: number): number {
        return ticks / this.pace;
    }
    /** All clouds of the match live equally long, and the bolt comes in the middle of that time. */
    private getCloudTicks(): number {
        const { rules, art } = this.world!.game, [name] = rules.audioVisual.weatherConClouds, rate = name ? art.getAnimation(name).art.getNumber("Rate", 60 * TICKS_PER_SECOND) / 60 : TICKS_PER_SECOND;
        return TICKS_PER_SECOND / Math.max(0.01, rate) * 60;
    }
    rehearse(): void {
        while (!growCloudNoise()) {
            // In the match it grows bit by bit.
        }
        if (this.follow(true)) {
            this.smallDeckOf(0);
        }
    }
    /**
     * Everything of ours in the 3D view comes and goes with it.
     * @param isWanted There is something to show, or will be
     * @returns False in the classic view
     */
    private follow(isWanted = this.isWanted || this.storms.length > 0 || this.warning > 0 || this.gloom > 0): boolean {
        const { stage, surfaces } = viewFrame;
        if (stage !== this.stage) {
            this.drop();
            this.stage = stage;
        }
        if (!stage || !surfaces || !isWanted) {
            return false;
        }
        if (!this.strokes) {
            const { tier } = this.ctx.quality;
            this.strokes = new GlowStrokes(stage, surfaces, STROKES[tier] || 1000);
            this.marks = tier >= EffectsQuality.Low ? new SurfaceMarks(stage, surfaces, MARKS) : undefined;
            this.rainOf(0);
            stage.prepareShaders();
        }
        if (!this.decks.length && this.deckOf(0)) {
            stage.prepareShaders();
        }
        return true;
    }
    private deckOf(index: number): CloudDeck | undefined {
        const { decks, stage, ctx: { quality: { tier } } } = this, { surfaces } = viewFrame, noise = growCloudNoise();
        if (index < 0 || !stage || !surfaces || !noise) {
            return undefined;
        }
        const [width, height] = CANVAS[tier || EffectsQuality.Medium];
        return decks[index] ??= new CloudDeck(stage, surfaces, noise, { steps: STEPS[tier] || 9, width, height, pixel: PIXEL });
    }
    /** Clouds over a machine that makes storms. They glow less deep than the big ones. */
    private smallDeckOf(index: number): CloudDeck | undefined {
        const { smallDecks, stage, ctx: { quality: { tier } } } = this, { surfaces } = viewFrame, noise = growCloudNoise(), [width, height] = SMALL_CANVAS;
        if (index >= MOST_CLOUDS || !stage || !surfaces || !noise) {
            return undefined;
        }
        return smallDecks[index] ??= new CloudDeck(stage, surfaces, noise, { steps: Math.max(6, (STEPS[tier] || 9) - 4), width, height, pixel: SMALL_PIXEL });
    }
    private rainOf(index: number): Downpour | undefined {
        const { rains, stage, ctx: { quality: { tier } } } = this, { surfaces } = viewFrame;
        if (index < 0 || !stage || !surfaces || !DROPS[tier]) {
            return undefined;
        }
        return rains[index] ??= new Downpour(stage, surfaces, DROPS[tier]);
    }
    private drop(): void {
        const { decks, smallDecks, rains, strokes, marks, stage } = this;
        [...decks.splice(0), ...smallDecks.splice(0), ...rains.splice(0)].forEach((part) => part.dispose());
        this.machines.clear();
        strokes?.dispose();
        marks?.dispose();
        if (stage) {
            stage.lightState.gloom = stage.lightState.flash = 0;
        }
        this.strokes = this.marks = this.stage = undefined;
        this.isAsleep = true;
    }
}
