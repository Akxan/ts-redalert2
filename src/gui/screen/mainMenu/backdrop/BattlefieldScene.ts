import { WeatherKind } from "@/engine/vfx/WeatherInfo";
import { createArmy } from "./Army";
import { DayTime, getHour, getLook, type Look } from "./Atmosphere";
import { Battle, type Support } from "./Battle";
import { Bitmap } from "./Bitmap";
import { Crows } from "./Crows";
import { Effects } from "./Effects";
import { Fixtures } from "./Fixtures";
import { paintForeground } from "./Foreground";
import { Frame } from "./Frame";
import { Garrison } from "./Garrison";
import { Ground } from "./Ground";
import { Nest } from "./Nest";
import { Noise } from "./Noise";
import { BANK_SHIFT, BAYER8, Bank, CLEAR, type Rgb } from "./Palette";
import { Random } from "./Random";
import { paintRuins } from "./Ruins";
import type { SceneEvents } from "./SceneEvents";
import { SceneSurvey } from "./SceneSurvey";
import { SnowCover, edgeTurn } from "./SnowCover";
import { paintClouds, paintSky, type DiscPlace } from "./Sky";
import { paintSkyline, type Scenery } from "./Skyline";
import { LaneId, Stage } from "./Stage";
import { PuffArt } from "./sprites/PuffArt";
import { paintTrench, type TrenchArt } from "./Trench";
import { Water } from "./Water";
import { Weather } from "./Weather";
import { World } from "./World";
/** One simulation step. 30, 20, 15 and 10 pictures per second are all whole multiples of it. */
export const TICK = 1 / 60;
const CLOUD_WIDTH = 512;
const DISSOLVE_SECONDS = 11;
const AIR_STEPS = 16;
export interface SceneOptions {
    readonly width: number;
    readonly height: number;
    readonly seed: number;
    readonly weather?: WeatherKind;
    readonly time?: DayTime;
    /** Keeps the weather, only the hour moves on. */
    readonly pinned?: boolean;
    /** Share of particles, 0..1 */
    readonly detail: number;
    /** Share of rain and snow, 0..1 */
    readonly precipitation: number;
    /** Most particles of all kinds the device should get at once. */
    readonly maxParticles: number;
    readonly gore: boolean;
    readonly shake: boolean;
}
interface Sky {
    readonly back: Bitmap;
    readonly clouds: Bitmap;
    look: Look;
}
const FOLLOWS: Partial<Record<WeatherKind, readonly WeatherKind[]>> = {
    [WeatherKind.Clear]: [WeatherKind.Cloudy, WeatherKind.Fog, WeatherKind.Sand, WeatherKind.Rain, WeatherKind.Heat],
    [WeatherKind.Cloudy]: [WeatherKind.Rain, WeatherKind.Clear, WeatherKind.Snow, WeatherKind.Storm, WeatherKind.Gale],
    [WeatherKind.Rain]: [WeatherKind.Storm, WeatherKind.Clear, WeatherKind.Fog, WeatherKind.SunShower],
    [WeatherKind.Storm]: [WeatherKind.Rain, WeatherKind.Rain, WeatherKind.Clear, WeatherKind.Hail, WeatherKind.Tornado],
    [WeatherKind.Fog]: [WeatherKind.Clear, WeatherKind.Cloudy, WeatherKind.Rain],
    [WeatherKind.Snow]: [WeatherKind.Cloudy, WeatherKind.Clear, WeatherKind.Blizzard, WeatherKind.Aurora],
    [WeatherKind.Sand]: [WeatherKind.Clear, WeatherKind.Cloudy],
    [WeatherKind.Gale]: [WeatherKind.Cloudy, WeatherKind.Rain, WeatherKind.Storm],
    [WeatherKind.Hail]: [WeatherKind.Rain, WeatherKind.Storm, WeatherKind.SunShower],
    [WeatherKind.Blizzard]: [WeatherKind.Snow, WeatherKind.Snow, WeatherKind.Aurora],
    [WeatherKind.FreezingRain]: [WeatherKind.Snow, WeatherKind.Cloudy],
    [WeatherKind.Heat]: [WeatherKind.Clear, WeatherKind.Storm],
    [WeatherKind.SunShower]: [WeatherKind.Clear],
    [WeatherKind.Tornado]: [WeatherKind.Rain, WeatherKind.Storm],
    [WeatherKind.Aurora]: [WeatherKind.Clear, WeatherKind.Snow],
};
const FIRST: readonly WeatherKind[] = [
    WeatherKind.Clear, WeatherKind.Clear, WeatherKind.Cloudy, WeatherKind.Rain, WeatherKind.Rain, WeatherKind.Storm, WeatherKind.Storm,
    WeatherKind.Fog, WeatherKind.Snow, WeatherKind.Snow, WeatherKind.Sand, WeatherKind.Gale, WeatherKind.Blizzard, WeatherKind.SunShower, WeatherKind.Tornado,
    WeatherKind.Aurora,
];
/** Share of the ground that is white when the curtain rises. */
const SNOWY: Partial<Record<WeatherKind, readonly [number, number]>> = {
    [WeatherKind.Snow]: [0.55, 0.8],
    [WeatherKind.Blizzard]: [0.75, 0.9],
    [WeatherKind.FreezingRain]: [0.2, 0.35],
    [WeatherKind.Aurora]: [0.7, 0.9],
};
/**
 * A small war on a stage of a few hundred pixels. It needs no DOM: `build` prepares it in slices, `advance`
 * runs the clock in fixed steps, `render` writes one picture. The same seed always gives the same battle.
 */
export class BattlefieldScene {
    readonly width: number;
    readonly height: number;
    weather: WeatherKind;
    time: DayTime;
    ready = false;
    private readonly random: Random;
    private readonly stage: Stage;
    private readonly frame: Frame;
    private readonly noise: Noise;
    private readonly base: Uint8Array;
    private readonly job: Generator<void>;
    private readonly light: 1 | -1;
    private readonly discX: number;
    private readonly river: boolean;
    private world!: World;
    private fx!: Effects;
    private battle!: Battle;
    private sky!: Sky;
    private nextSky: Sky | undefined;
    private skyJob: Generator<void> | undefined;
    /** 0..1 of the way to the next sky, -1 = no change under way. */
    private dissolve = -1;
    private airStep = 0;
    private city!: Scenery;
    private ruins!: Scenery;
    private ground!: Ground;
    private trench: TrenchArt | undefined;
    private foreground!: Scenery;
    private garrison: Garrison | undefined;
    private nest!: Nest;
    private climate!: Weather;
    private water!: Water;
    private fixtures!: Fixtures;
    private crows!: Crows;
    private snow: SnowCover[] = [];
    private rest = 0;
    private frameTime = 0;
    private nextLook = 0;
    private focus = 0;
    private view = 0;
    private shake: boolean;
    private pinned: boolean;
    /** The weather was changed from outside and the sky has to follow. */
    private lookPending = false;
    private readonly found = new SceneSurvey();
    /** Where the viewer wants the next shells. */
    private target: number | undefined;
    private lastRevision = -1;
    private lastKey = -1;
    private lastDissolve = -1;
    constructor(private readonly options: SceneOptions) {
        this.width = options.width;
        this.height = options.height;
        this.random = new Random(options.seed);
        this.shake = options.shake;
        this.pinned = options.pinned ?? false;
        this.weather = options.weather ?? this.random.pick(FIRST);
        this.time = options.time ?? this.random.pick([DayTime.Dawn, DayTime.Day, DayTime.Dusk, DayTime.Dusk, DayTime.Night, DayTime.Night]);
        this.stage = new Stage(options.width, options.height);
        this.frame = new Frame(options.width, options.height);
        this.base = new Uint8Array(options.width * options.height);
        this.noise = new Noise(this.random.fork());
        this.discX = Math.round(options.width * (this.random.chance(0.5) ? this.random.range(0.27, 0.36) : this.random.range(0.62, 0.72)));
        this.light = this.discX > options.width / 2 ? 1 : -1;
        this.river = this.random.chance(0.58);
        this.job = this.prepare();
    }
    /** Runs the preparation for about `budget` milliseconds. Returns true once the scene can be drawn. */
    build(budget: number, now: () => number): boolean {
        const end = now() + budget;
        while (!this.ready) {
            if (this.job.next().done) {
                this.ready = true;
            }
            else if (now() >= end) {
                break;
            }
        }
        return this.ready;
    }
    private *prepare(): Generator<void> {
        const { stage, random, light, options } = this;
        const look = getLook(this.weather, this.time);
        this.frame.setAir(look.ambient, look.haze, look.hazeAmount);
        yield;
        this.sky = { back: this.paintBackdrop(look), clouds: new Bitmap(CLOUD_WIDTH, Math.round(this.height * 0.53)), look };
        yield* paintClouds(this.sky.clouds, look, this.noise, light);
        this.city = paintSkyline(stage, random.fork(), light, this.discX);
        yield;
        this.ruins = paintRuins(stage, random.fork(), light, this.discX);
        yield;
        this.ground = new Ground(stage, random.fork(), this.noise, light, this.river);
        yield* this.ground.paint();
        const heavy = this.discX > stage.width / 2 ? -1 : 1;
        const foreground = paintForeground(stage, random.fork(), heavy);
        this.foreground = foreground;
        if (!this.river) {
            this.trench = paintTrench(stage, random.fork(), light);
        }
        yield;
        const armies = [createArmy(0), createArmy(1)] as const;
        const puffs = new PuffArt(random.fork(), light);
        yield* puffs.build();
        this.world = new World(stage, random.fork(), this.frame, this.ground);
        this.world.gore = options.gore;
        this.world.detail = options.detail;
        this.world.darkness = look.darkness;
        const { detail } = options;
        const grit = 90 + 360 * detail;
        const clouds = 44 + 110 * detail;
        const drops = 330 * options.precipitation;
        const share = Math.min(1, options.maxParticles / (grit + clouds + drops));
        this.fx = new Effects(this.world, puffs, this.noise, {
            particles: Math.floor(grit * share),
            puffs: Math.floor(clouds * share),
            debris: Math.round(12 + 26 * detail),
            lights: Math.round(7 + 13 * detail),
        });
        this.climate = new Weather(this.world, this.fx, Math.floor(drops * share));
        this.climate.paint(this.noise);
        this.climate.set(this.weather, "once");
        yield;
        yield* this.prepareSnow();
        this.water = new Water(stage, this.ground);
        this.fixtures = new Fixtures(this.world, this.fx, [{ scenery: this.city, lane: LaneId.City }, { scenery: this.ruins, lane: LaneId.Ruins }]);
        this.battle = new Battle(this.world, this.fx, armies, { support: this.pickSupport() }, light);
        this.crows = new Crows(this.world);
        this.nest = new Nest(this.battle, foreground.gun);
        if (this.trench) {
            this.garrison = new Garrison(this.battle, this.trench, this.nest.side);
        }
        this.nextLook = random.range(70, 110);
        this.view = this.driftAt(0);
        this.world.setCamera(this.view);
        // The curtain rises in the middle of the fight, not on an empty field.
        for (let i = 0; i < 15 / TICK; i++) {
            this.tick();
            if (i % 60 === 59) {
                yield;
            }
        }
        this.world.events.clear();
    }
    private pickSupport(): [Support, Support] {
        const { random } = this;
        return random.pick<[Support, Support]>([
            ["tower", "tower"], ["howitzer", "tower"], ["tower", "howitzer"], ["howitzer", "both"], ["both", "howitzer"], ["none", "tower"], ["tower", "none"],
        ]);
    }
    private discPlace(time: DayTime): DiscPlace {
        const { height } = this;
        const high = time === DayTime.Day || time === DayTime.Night;
        return {
            x: this.discX,
            y: Math.round(height * (high ? 0.15 : time === DayTime.Dawn ? 0.47 : 0.45)),
            radius: Math.round(height * (time === DayTime.Night ? 0.053 : high ? 0.035 : 0.084)),
        };
    }
    private paintBackdrop(look: Look): Bitmap {
        const back = new Bitmap(this.width, this.stage.horizon + 10);
        paintSky(back, look, this.discPlace(getHour(this.weather, this.time)), this.random.fork());
        return back;
    }
    private *prepareSnow(): Generator<void> {
        const { ground, noise } = this;
        const width = ground.bitmap.width;
        const plain = ground.plain - ground.top;
        const dither = (x: number, y: number): number => BAYER8[(((y - plain) & 7) << 3) | (x & 7)];
        this.snow = [
            new SnowCover(ground.bitmap, (x, y) => {
                if (ground.depth[y * width + x] === 1) {
                    return 255;
                }
                const field = noise.fbm(x / 34, (y - plain) / 10, 2) * 300 - 40;
                return Math.min(254, Math.max(0, Math.floor(field + dither(x, y) * 0.9)));
            }, (x, y) => {
                // Drifts with blue hollows. The slopes of the soil still show through.
                const shine = noise.at(x / 15 + 9, (y - plain) / 4.2) * 2.6 + ground.toneAt(y * width + x) * 0.3 + dither(x, y) / 90;
                return shine > 2.9 ? 4 : shine > 2 ? 3 : shine > 1.15 ? 2 : 1;
            }),
        ];
        yield;
        this.snow.push(new SnowCover(this.ruins.bitmap, edgeTurn(this.ruins.bitmap, 2), () => 3));
        yield;
        this.snow.push(new SnowCover(this.foreground.bitmap, edgeTurn(this.foreground.bitmap, 2), () => 3));
        this.snow.push(new SnowCover(this.city.bitmap, edgeTurn(this.city.bitmap, 1), () => 3));
        if (this.trench) {
            this.snow.push(new SnowCover(this.trench.bitmap, edgeTurn(this.trench.bitmap, 2), () => 3), new SnowCover(this.trench.parapet, edgeTurn(this.trench.parapet, 2), () => 3));
        }
        const white = SNOWY[this.weather];
        if (white) {
            this.world.snow = this.random.range(...white);
            this.snow.forEach((cover) => cover.set(this.world.snow));
        }
        yield;
    }
    /** Lets the scene look a little to the side the pointer is on. -1 .. 1 */
    lookAt(side: number): void {
        this.focus = Math.max(-1, Math.min(1, side));
    }
    /** Artillery strike at a screen column. The guns answer with the next step, so that its events tell of it. */
    strike(x: number): void {
        if (this.ready) {
            this.target = x + this.world.shift[LaneId.Front];
        }
    }
    /** Applies settings that may change while the scene runs. */
    adjust(settings: { gore: boolean; shake: boolean; detail: number }): void {
        this.shake = settings.shake;
        if (this.ready) {
            this.world.gore = settings.gore;
            this.world.detail = Math.min(this.options.detail, settings.detail);
        }
    }
    /** Fixes the weather, or lets it wander again when `kind` is undefined. */
    pin(kind: WeatherKind | undefined): void {
        this.pinned = kind !== undefined;
        if (kind !== undefined && kind !== this.weather && this.ready) {
            this.weather = kind;
            this.climate.set(kind, "slowly");
            this.nextLook = this.world.time;
            this.lookPending = true;
        }
    }
    /** Most particles of all kinds that can be in the air at once. */
    get particleLimit(): number {
        return this.fx.particles.capacity + this.fx.puffs.capacity + this.climate.capacity;
    }
    /** How much is going on, 0..1. Used to choose a good still picture. */
    get drama(): number {
        return this.ready ? this.fx.drama : 0;
    }
    /** What happened during the last `advance`. Only once the scene is ready. */
    get events(): SceneEvents {
        return this.world.events;
    }
    /** What goes on right now. The answer is reused, read it at once. Only once the scene is ready. */
    survey(): SceneSurvey {
        const { found, world, climate, battle } = this;
        found.rain = climate.rain;
        found.snowfall = climate.snowfall;
        found.dust = climate.dust;
        found.fog = climate.fog;
        found.storm = climate.storm;
        found.searchlights = climate.searchlights;
        found.wind = world.wind;
        found.wet = world.wet;
        found.darkness = world.darkness;
        found.river = this.river;
        found.begin();
        this.fixtures.survey(found);
        this.crows.survey(found);
        battle.vehicles.survey(found);
        battle.air.survey(found);
        found.end();
        return found;
    }
    /** Moves the clock on. Time that does not fill a whole step is kept for the next call. */
    advance(seconds: number): void {
        if (!this.ready) {
            return;
        }
        this.rest += Math.min(0.25, seconds);
        this.frameTime = 0;
        this.world.events.clear();
        if (this.target !== undefined) {
            this.battle.strike(this.target);
            this.target = undefined;
        }
        while (this.rest >= TICK - 1e-9) {
            this.rest -= TICK;
            this.frameTime += TICK;
            this.tick();
        }
    }
    /** Slow pan of the camera. The place of the sun is random, so every visit starts it somewhere else. */
    private driftAt(time: number): number {
        return this.stage.cameraRange * (0.62 * Math.sin(time * 0.047 + this.discX) + this.focus * 0.36);
    }
    private tick(): void {
        const { world } = this;
        world.time += TICK;
        this.view += (this.driftAt(world.time) - this.view) * TICK * 1.6;
        const shake = this.shake && world.shake > 0.15 ? Math.sin(world.time * 71) * world.shake : 0;
        world.setCamera(this.view + shake);
        this.climate.update(TICK);
        this.fixtures.update(TICK);
        this.crows.update(TICK, this.fx.drama, this.climate.roughness);
        this.battle.update(TICK);
        this.nest.update(TICK);
        this.garrison?.update(TICK);
        this.fx.update(TICK);
        const falling = this.climate.snowfall;
        world.snow = Math.max(0, Math.min(1, world.snow + (falling > 0.3 ? 0.011 * falling : SNOWY[this.weather] ? 0 : -0.02) * TICK));
        this.changeLook();
    }
    /** Every minute or two the hour or the weather moves on. */
    private changeLook(): void {
        const { world, random } = this;
        if (this.skyJob) {
            if (this.skyJob.next().done) {
                this.skyJob = undefined;
                this.dissolve = 0;
                this.airStep = 0;
            }
            return;
        }
        if (this.dissolve >= 0 && this.nextSky) {
            this.dissolve += TICK / DISSOLVE_SECONDS;
            const step = Math.floor(this.dissolve * AIR_STEPS);
            if (step !== this.airStep) {
                this.airStep = step;
                this.mixAir(this.sky.look, this.nextSky.look, Math.min(1, this.dissolve));
            }
            if (this.dissolve >= 1) {
                this.sky = this.nextSky;
                this.nextSky = undefined;
                this.dissolve = -1;
            }
            return;
        }
        if (world.time < this.nextLook) {
            return;
        }
        this.nextLook = world.time + random.range(75, 125);
        if (this.lookPending) {
            this.lookPending = false;
        }
        else if (this.pinned || random.chance(0.5)) {
            this.time = ((this.time + 1) % 4) as DayTime;
        }
        else {
            this.weather = random.pick((FOLLOWS[this.weather] ?? [WeatherKind.Clear]));
            this.climate.set(this.weather, "slowly");
        }
        this.skyJob = this.paintNextSky();
    }
    private *paintNextSky(): Generator<void> {
        const look = getLook(this.weather, this.time);
        const clouds = new Bitmap(CLOUD_WIDTH, this.sky.clouds.height);
        yield;
        const back = this.paintBackdrop(look);
        yield;
        yield* paintClouds(clouds, look, this.noise, this.light);
        this.nextSky = { back, clouds, look };
    }
    private mixAir(from: Look, to: Look, share: number): void {
        const mix = (a: Rgb, b: Rgb): [number, number, number] => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
        this.frame.setAir(mix(from.ambient, to.ambient), mix(from.haze, to.haze), mix(from.hazeAmount, to.hazeAmount));
        this.world.darkness = from.darkness + (to.darkness - from.darkness) * share;
    }
    /** Draws the current moment as RGBA words. */
    render(out: Uint32Array): void {
        if (!this.ready) {
            return;
        }
        const { frame, world, battle, fx, climate, fixtures } = this;
        this.compose();
        frame.pixels.set(this.base);
        frame.clearLight();
        climate.drawSky();
        battle.air.draw(false);
        this.crows.draw();
        fixtures.draw(LaneId.City, this.frameTime);
        fx.draw(LaneId.City);
        climate.draw(0);
        fixtures.draw(LaneId.Ruins, this.frameTime);
        fx.draw(LaneId.Ruins);
        battle.draw(LaneId.Back, this.frameTime);
        fx.draw(LaneId.Back);
        battle.air.draw(true);
        climate.draw(1);
        battle.draw(LaneId.Front, this.frameTime);
        fx.draw(LaneId.Front);
        this.garrison?.draw();
        this.nest.draw();
        frame.draw(this.foreground.bitmap, this.foreground.left - world.shift[LaneId.Close], this.foreground.top, Bank.Near);
        fx.draw(LaneId.Close);
        climate.draw(2);
        battle.shots.light();
        fx.lights.draw();
        climate.drawFog();
        frame.resolve();
        const { darkness } = world;
        this.water.draw(frame, this.base, world.camera, world.time, world.wet * (1 - Math.min(1, world.snow * 1.3)), 0.85 - darkness * 0.45);
        frame.present(out);
    }
    /** Repaints the still parts, but only when one of them has moved or changed. */
    private compose(): void {
        const { world, ground, stage } = this;
        let snowed = false;
        for (let i = 0; i < this.snow.length; i++) {
            snowed = this.snow[i].set(world.snow, 260) || snowed;
        }
        const clouds = Math.floor(world.time * (1.4 + Math.abs(world.wind) * 0.07) * Math.sign(world.wind || 1));
        const dissolve = this.dissolve < 0 ? -1 : Math.floor(this.dissolve * 64);
        const key = Math.round(world.camera * stage.factorAt(this.height) * 2) * 4096 + (clouds & 4095);
        if (!snowed && key === this.lastKey && dissolve === this.lastDissolve && ground.revision === this.lastRevision) {
            return;
        }
        this.lastKey = key;
        this.lastDissolve = dissolve;
        this.lastRevision = ground.revision;
        const { base, width } = this;
        this.composeSky(clouds, dissolve);
        this.composeLayer(this.city, LaneId.City);
        this.composeLayer(this.ruins, LaneId.Ruins);
        ground.draw(base, world.camera);
        if (this.trench) {
            blit(base, width, this.height, this.trench.bitmap, this.trench.left - Math.round(world.camera * this.trench.factor), this.trench.top, Bank.Near);
        }
    }
    private composeLayer(layer: Scenery, lane: LaneId): void {
        const { base, world, stage } = this;
        blit(base, this.width, this.height, layer.bitmap, layer.left - world.shift[lane], layer.top, stage.lanes[lane].bank);
    }
    private composeSky(shift: number, dissolve: number): void {
        const { base, width, sky, nextSky } = this;
        const rows = sky.back.height;
        const deep = sky.clouds.height;
        for (let y = 0; y < rows; y++) {
            const row = y * width;
            const cloudRow = y * CLOUD_WIDTH;
            for (let x = 0; x < width; x++) {
                const turned = nextSky && dissolve > BAYER8[(((y + 5) & 7) << 3) | ((x + 3) & 7)] ? nextSky : sky;
                const cloud = y < deep ? turned.clouds.data[cloudRow + ((x + shift) & (CLOUD_WIDTH - 1))] : CLEAR;
                base[row + x] = cloud !== CLEAR ? cloud : turned.back.data[row + x];
            }
        }
    }
}
function blit(target: Uint8Array, width: number, height: number, source: Bitmap, x: number, y: number, bank: Bank): void {
    const bits = bank << BANK_SHIFT;
    for (let sy = Math.max(0, -y); sy < Math.min(source.height, height - y); sy++) {
        const from = sy * source.width;
        const to = (y + sy) * width + x;
        for (let sx = Math.max(0, -x); sx < Math.min(source.width, width - x); sx++) {
            const color = source.data[from + sx];
            if (color !== CLEAR) {
                target[to + sx] = bits | color;
            }
        }
    }
}
