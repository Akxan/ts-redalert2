import { WeatherKind } from "@/engine/vfx/WeatherInfo";
import type { Effects } from "./Effects";
import type { Noise } from "./Noise";
import { Bank, BLUE, EARTH, SNOW } from "./Palette";
import { Grit } from "./Particles";
import { Phenomena } from "./Phenomena";
import { DISTANCES, LaneId } from "./Stage";
import type { World } from "./World";
interface Air {
    readonly rain: number;
    readonly snow: number;
    readonly hail: number;
    readonly dust: number;
    readonly fog: number;
    readonly storm: number;
    readonly wind: number;
    readonly rainbow: number;
    readonly aurora: number;
    readonly tornado: number;
}
const CALM: Air = { rain: 0, snow: 0, hail: 0, dust: 0, fog: 0, storm: 0, wind: 7, rainbow: 0, aurora: 0, tornado: 0 };
const AIR: Partial<Record<WeatherKind, Air>> = {
    [WeatherKind.Cloudy]: { ...CALM, wind: 12 },
    [WeatherKind.Rain]: { ...CALM, rain: 0.75, fog: 0.12, storm: 0.12, wind: 18 },
    [WeatherKind.Storm]: { ...CALM, rain: 1, fog: 0.1, storm: 1, wind: 34 },
    [WeatherKind.Fog]: { ...CALM, fog: 1, wind: 5 },
    [WeatherKind.Snow]: { ...CALM, snow: 1, fog: 0.16, wind: 9 },
    [WeatherKind.Sand]: { ...CALM, dust: 1, fog: 0.72, wind: 58 },
    [WeatherKind.Gale]: { ...CALM, dust: 0.3, wind: 66 },
    [WeatherKind.Hail]: { ...CALM, hail: 0.8, fog: 0.08, storm: 0.3, wind: 24 },
    [WeatherKind.Blizzard]: { ...CALM, snow: 1, fog: 0.3, wind: 62 },
    [WeatherKind.FreezingRain]: { ...CALM, rain: 0.6, fog: 0.2, wind: 12 },
    [WeatherKind.Heat]: { ...CALM, fog: 0.1, wind: 3 },
    [WeatherKind.SunShower]: { ...CALM, rain: 0.4, wind: 9, rainbow: 1 },
    [WeatherKind.Tornado]: { ...CALM, dust: 0.25, storm: 0.7, wind: 44, tornado: 1 },
    [WeatherKind.Aurora]: { ...CALM, wind: 3, aurora: 1 },
};
const FOG_WIDTH = 256;
const FOG_HEIGHT = 128;
const BOLT_POINTS = 26;
/** Three depths: behind the ruins, over the field, right in front of the viewer. */
const DEPTHS = [
    { bank: Bank.Far, speed: 0.55, length: 3, share: 0.34 },
    { bank: Bank.Mid, speed: 0.8, length: 5, share: 0.4 },
    { bank: Bank.Near, speed: 1.2, length: 8, share: 0.26 },
] as const;
/** What falls, drifts and flashes. All amounts glide from one weather to the next. */
export class Weather {
    rain = 0;
    snowfall = 0;
    hail = 0;
    dust = 0;
    fog = 0;
    storm = 0;
    private rainbow = 0;
    private aurora = 0;
    private tornado = 0;
    private aim: Air = CALM;
    private phenomena: Phenomena | undefined;
    private readonly x: Float32Array;
    private readonly y: Float32Array;
    private readonly phase: Float32Array;
    private readonly fogMap = new Uint8Array(FOG_WIDTH * FOG_HEIGHT);
    private fogDrift = 0;
    private nextBolt = 2;
    private flash = 0;
    private flashPower = 0;
    private readonly bolt = new Float32Array(BOLT_POINTS * 2);
    private readonly branch = new Float32Array(BOLT_POINTS * 2);
    private boltNear = false;
    private readonly beams: readonly [number, number];
    private readonly direction: 1 | -1;
    constructor(private readonly world: World, private readonly fx: Effects, readonly capacity: number) {
        const { random, stage } = world;
        this.x = new Float32Array(capacity);
        this.y = new Float32Array(capacity);
        this.phase = new Float32Array(capacity);
        for (let i = 0; i < capacity; i++) {
            this.x[i] = random.next() * stage.width;
            this.y[i] = random.next() * stage.height;
            this.phase[i] = random.next();
        }
        this.beams = [random.range(0.24, 0.42) * stage.width, random.range(0.56, 0.78) * stage.width];
        this.direction = random.sign();
    }
    /** Weather that keeps birds on the ground, 0..1 */
    get roughness(): number {
        return Math.max(this.rain, this.snowfall * 0.6, this.hail, this.dust, this.storm);
    }
    /** How bright the searchlights over the city are, 0..1. */
    get searchlights(): number {
        const visible = this.world.darkness * (1 - this.storm) * (1 - this.dust) * (1 - this.fog * 0.35);
        return visible > 0.45 ? visible : 0;
    }
    paint(noise: Noise): void {
        this.phenomena = new Phenomena(this.world, noise);
        for (let y = 0; y < FOG_HEIGHT; y++) {
            for (let x = 0; x < FOG_WIDTH; x++) {
                const value = noise.fbm((x / FOG_WIDTH) * 8, (y / FOG_HEIGHT) * 7, 3, 8);
                this.fogMap[y * FOG_WIDTH + x] = Math.max(0, Math.min(255, (value - 0.32) * 640));
            }
        }
    }
    set(kind: WeatherKind, at: "once" | "slowly"): void {
        this.aim = AIR[kind] ?? CALM;
        if (at === "once") {
            this.approach(1);
            this.world.wet = this.rain > 0 ? 0.35 + this.rain * 0.45 : 0;
        }
    }
    private approach(share: number): void {
        const { aim, world } = this;
        this.rain += (aim.rain - this.rain) * share;
        this.snowfall += (aim.snow - this.snowfall) * share;
        this.hail += (aim.hail - this.hail) * share;
        this.dust += (aim.dust - this.dust) * share;
        this.fog += (aim.fog - this.fog) * share;
        this.storm += (aim.storm - this.storm) * share;
        this.rainbow += (aim.rainbow - this.rainbow) * share;
        this.aurora += (aim.aurora - this.aurora) * share;
        this.tornado += (aim.tornado - this.tornado) * share;
        world.wind += (aim.wind * this.direction - world.wind) * share;
    }
    update(dt: number): void {
        const { world, fx } = this;
        const { random, stage } = world;
        this.approach(Math.min(1, dt * 0.22));
        world.wet = Math.max(0, Math.min(0.92, world.wet + (this.rain > 0.2 ? this.rain * 0.022 : -0.012) * dt));
        this.fogDrift += world.wind * dt * 0.55;
        this.fall(dt);
        this.flash = Math.max(0, this.flash - dt);
        if (this.storm > 0.08) {
            this.nextBolt -= dt * (0.25 + this.storm);
            if (this.nextBolt <= 0) {
                this.nextBolt = random.range(2.6, 9);
                this.strike();
            }
        }
        if (this.rain > 0.3 && random.next() < 5 * dt * world.detail) {
            // Water drips off the ruins.
            fx.particles.add(Grit.Drop, LaneId.Ruins, random.range(0, 1) < 0.5 ? random.range(0, 70) : random.range(stage.width - 70, stage.width), stage.ruins.ground - random.range(20, 70), 0, 0, 1.2, stage.ruins.ground);
        }
    }
    /** Only one thing falls at a time: whatever there is most of. */
    private get falling(): { kind: "rain" | "snow" | "hail" | "dust"; amount: number } {
        const { rain, snowfall, hail, dust } = this;
        const amount = Math.max(rain, snowfall, hail, dust);
        return { kind: amount === rain ? "rain" : amount === snowfall ? "snow" : amount === hail ? "hail" : "dust", amount };
    }
    private fall(dt: number): void {
        const { x, y, phase, world, capacity } = this;
        const { width, height } = world.stage;
        const wind = world.wind;
        const { kind } = this.falling;
        for (let i = 0; i < capacity; i++) {
            const { speed } = DEPTHS[i % 3];
            if (kind === "rain" || kind === "hail") {
                y[i] += (330 + phase[i] * 90) * speed * dt;
                x[i] += wind * 2.6 * speed * dt;
            }
            else if (kind === "snow") {
                y[i] += (17 + phase[i] * 15) * speed * dt;
                x[i] += (wind * 0.9 + Math.sin(world.time * 1.3 + phase[i] * 40) * 9) * speed * dt;
            }
            else {
                y[i] += Math.sin(world.time * 2 + phase[i] * 20) * 14 * dt;
                x[i] += wind * (3.4 + phase[i] * 3) * speed * dt;
            }
            if (y[i] > height) {
                y[i] -= height + 10;
                x[i] = world.random.next() * width;
            }
            else if (y[i] < -12) {
                y[i] += height;
            }
            if (x[i] < -14) {
                x[i] += width + 28;
            }
            else if (x[i] > width + 14) {
                x[i] -= width + 28;
            }
        }
    }
    private strike(): void {
        const { random, stage } = this.world;
        this.flash = 0.55;
        this.flashPower = random.range(0.6, 1) * Math.min(1, this.storm + 0.3);
        this.boltNear = random.chance(0.3 * this.storm);
        const x = random.range(30, stage.width - 30);
        const bottom = this.boltNear ? stage.ruins.ground : stage.horizon;
        this.trace(this.bolt, x + random.range(-40, 40), -4, x, bottom, 13);
        const from = random.int(6, 14);
        const bx = this.bolt[from * 2];
        const by = this.bolt[from * 2 + 1];
        this.trace(this.branch, bx, by, bx + random.sign() * random.range(24, 60), by + random.range(30, 70), 8);
        if (this.boltNear) {
            const column = x + this.world.shift[LaneId.Ruins];
            this.fx.particles.burst(Grit.Arc, LaneId.Ruins, column, bottom - 2, 12, -Math.PI / 2, 1.4, 40, 120, 0.8, bottom);
            this.fx.explode(LaneId.Ruins, column, bottom - 1, 0.7);
        }
        this.world.events.add("lightning", (x / stage.width) * 2 - 1, DISTANCES[this.boltNear ? LaneId.Ruins : LaneId.City], this.flashPower);
        this.fx.drama = Math.min(1, this.fx.drama + 0.4);
    }
    private trace(out: Float32Array, x0: number, y0: number, x1: number, y1: number, jitter: number): void {
        const { random } = this.world;
        let offset = 0;
        for (let i = 0; i < BOLT_POINTS; i++) {
            const t = i / (BOLT_POINTS - 1);
            offset = (offset + random.range(-jitter, jitter)) * 0.86;
            out[i * 2] = x0 + (x1 - x0) * t + offset * Math.sin(t * Math.PI);
            out[i * 2 + 1] = y0 + (y1 - y0) * t;
        }
    }
    /** Lightning brightness right now: a hard first stroke, then two weaker ones. */
    private get glare(): number {
        const t = 0.55 - this.flash;
        if (this.flash <= 0) {
            return 0;
        }
        return this.flashPower * (t < 0.07 ? 1 : t < 0.13 ? 0.25 : t < 0.2 ? 0.8 : Math.max(0, 0.5 - (t - 0.2) * 1.6));
    }
    /** Bolt and searchlights, behind the ruins. */
    drawSky(): void {
        const { world, glare } = this;
        const { frame, stage, time } = world;
        if (glare > 0.2) {
            const bank = this.boltNear ? Bank.Mid : Bank.Far;
            this.drawBolt(this.bolt, bank, true);
            this.drawBolt(this.branch, bank, false);
        }
        this.phenomena?.draw(this.rainbow, this.aurora * world.darkness, this.tornado);
        if (glare > 0) {
            frame.flood(glare * 0.95);
        }
        const visible = this.searchlights;
        if (visible > 0) {
            for (let i = 0; i < 2; i++) {
                const x = this.beams[i] - world.shift[LaneId.City];
                // The place of the lamp is random and gives every visit its own sweep.
                const aim = Math.sin(time * (0.23 + i * 0.07) + this.beams[i] * 0.4) * 0.75 + (i === 0 ? 0.25 : -0.25);
                const reach = stage.horizon * 1.25;
                frame.beam(x, stage.horizon - 6, 0, aim, 1.2, 1.2, 0.052, visible * 0.451, reach);
                frame.beam(x, stage.horizon - 6, 0, aim, 0.54, 0.54, 0.0234, visible * 0.369, reach);
            }
        }
    }
    private drawBolt(points: Float32Array, bank: Bank, main: boolean): void {
        const { frame } = this.world;
        for (let i = 0; i + 1 < BOLT_POINTS; i++) {
            const x0 = points[i * 2];
            const y0 = points[i * 2 + 1];
            const x1 = points[i * 2 + 2];
            const y1 = points[i * 2 + 3];
            const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
            for (let s = 0; s < steps; s++) {
                const x = Math.round(x0 + ((x1 - x0) * s) / steps);
                const y = Math.round(y0 + ((y1 - y0) * s) / steps);
                frame.glow(x, y, SNOW + 4, bank);
                if (main) {
                    frame.glow(x + 1, y, SNOW + 4, bank);
                    frame.glow(x - 1, y, BLUE + 5, bank);
                    frame.glow(x + 2, y, BLUE + 5, bank);
                }
            }
        }
    }
    /** Falling things of one depth. @param depth 0 far .. 2 near */
    draw(depth: 0 | 1 | 2): void {
        const { kind, amount } = this.falling;
        if (amount < 0.05) {
            return;
        }
        const { x, y, phase, world, capacity } = this;
        const { frame } = world;
        const { bank, length } = DEPTHS[depth];
        const slant = (world.wind * 2.6) / 370;
        const blown = Math.abs(world.wind) > 40 ? depth + 2 : 0;
        const shown = capacity * amount;
        for (let i = depth; i < shown; i += 3) {
            const px = Math.round(x[i]);
            const py = Math.round(y[i]);
            if (kind === "rain") {
                const reach = length + Math.floor(phase[i] * 3);
                for (let j = 0; j < reach; j++) {
                    frame.plot(Math.round(px - slant * j), py - j, j === 0 && depth === 2 ? SNOW + 3 : j < reach / 2 ? SNOW + 1 : SNOW, bank);
                }
            }
            else if (kind === "hail") {
                frame.plot(Math.round(px - slant * 3), py - 3, SNOW, bank);
                frame.plot(px, py, depth === 0 ? SNOW + 2 : SNOW + 4, bank);
                if (depth === 2 && phase[i] > 0.4) {
                    frame.plot(px + 1, py, SNOW + 3, bank);
                    frame.plot(px, py + 1, SNOW + 3, bank);
                    frame.plot(px + 1, py + 1, SNOW + 1, bank);
                }
            }
            else if (kind === "snow") {
                frame.plot(px, py, depth === 0 ? SNOW + 2 : SNOW + 4, bank);
                for (let j = 1; j < blown; j++) {
                    frame.plot(px - j * this.direction, py - (j >> 1), SNOW + 2, bank);
                }
                if (depth === 2) {
                    frame.plot(px + 1, py, SNOW + 4, bank);
                    if (phase[i] > 0.45) {
                        frame.plot(px, py + 1, SNOW + 3, bank);
                        frame.plot(px + 1, py + 1, SNOW + 3, bank);
                    }
                }
            }
            else {
                const reach = (length + phase[i] * 9) * 1.4;
                for (let j = 0; j < reach; j++) {
                    if (((px + j) & 1) === 0 || depth === 2) {
                        frame.plot(px + j, py + (j > reach / 2 ? 1 : 0), depth === 2 ? EARTH + 4 : EARTH + 5, bank);
                    }
                }
            }
        }
        if ((kind === "rain" || kind === "hail") && depth > 0) {
            this.splash(depth, amount, kind === "hail" ? SNOW + 4 : SNOW + 2);
        }
    }
    /** Rain or hail hits the ground: a dot and two flying pixels that live for one frame. */
    private splash(depth: number, amount: number, color: number): void {
        const { frame, random, stage, detail } = this.world;
        const from = depth === 1 ? stage.ruins.ground : stage.back.ground + 14;
        const to = depth === 1 ? stage.back.ground + 14 : stage.height;
        const bank = depth === 1 ? Bank.Mid : Bank.Near;
        for (let i = Math.round(amount * detail * (depth === 1 ? 22 : 30)); i > 0; i--) {
            const x = random.int(1, stage.width - 2);
            const y = random.int(from, to - 1);
            frame.plot(x, y, color, bank);
            if (depth === 2 && random.chance(0.6)) {
                frame.plot(x - 1, y - 1, color - 1, bank);
                frame.plot(x + 1, y - 1 - random.int(0, 1), color - 1, bank);
            }
        }
    }
    /** Fog banks that drift through the picture in two layers. */
    drawFog(): void {
        const { world, fogMap } = this;
        const { frame, stage } = world;
        frame.mistActive = this.fog > 0.04;
        if (!frame.mistActive) {
            return;
        }
        const { width, height, mist } = frame;
        const slow = Math.floor(this.fogDrift);
        const quick = Math.floor(this.fogDrift * 1.9);
        const lift = Math.floor(world.time * 0.6);
        for (let y = 0; y < height; y += 2) {
            // Thickest where the field meets the city.
            const away = Math.abs(y - stage.horizon - 14) / (y < stage.horizon + 14 ? stage.horizon * 0.95 : stage.height * 0.52);
            const strength = Math.round(this.fog * 236 * Math.max(0, 1 - away * away));
            const rowA = (((y >> 1) + lift) & (FOG_HEIGHT - 1)) * FOG_WIDTH;
            const rowB = ((y - lift) & (FOG_HEIGHT - 1)) * FOG_WIDTH;
            const at = y * width;
            const next = y + 1 < height ? width : 0;
            for (let x = 0; x < width; x += 2) {
                const a = fogMap[rowA + (((x >> 1) + slow) & (FOG_WIDTH - 1))];
                const b = fogMap[rowB + ((x + quick) & (FOG_WIDTH - 1))];
                const value = (((a + b) >> 1) * strength) >> 8;
                mist[at + x] = value;
                mist[at + x + 1] = value;
                mist[at + next + x] = value;
                mist[at + next + x + 1] = value;
            }
        }
    }
}
