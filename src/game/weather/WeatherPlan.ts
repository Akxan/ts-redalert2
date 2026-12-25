import type { TheaterType } from '@/engine/TheaterType';
import { fnv32a } from '@/util/math';
import { createAir, describeAir, getOutlook, getPhaseSeconds, getPinnedKind, getStrongest, isAirless, type Air } from './climate';
import { GroundWeather } from './GroundWeather';
import { MudClimate } from './MudClimate';
import { getPuddlePercent } from './puddles';
import { WeatherDice } from './WeatherDice';
import { WeatherKind } from './WeatherKind';
import { WeatherMode } from './WeatherMode';
/** Ticks for a second of the weather at the usual speed of a match. */
export const WEATHER_TICKS = 30;
/**
 * The same for the speeds that a match can begin with, slowest first. The effects of the battlefield are a bit slower than a
 * fast match and a bit faster than a slow one, and the weather goes with them.
 */
const TICKS_BY_SPEED = [19, 21, 23, 26, WEATHER_TICKS, 35, 40];
export function getWeatherTicks(gameSpeed: number): number {
    return TICKS_BY_SPEED[gameSpeed] ?? WEATHER_TICKS;
}
/** Clouds draw in and clear up over the better part of a minute. */
const CHANGE_SECONDS = [28, 50] as const;
/** How strong the first weather of a match is at its start, and seconds until it is at its full strength. */
const FIRST_STRENGTH = 0.25;
const FIRST_SECONDS = 40;
/** The player just picked something else and wants to see it. */
const PICKED_SECONDS = 8;
const SWITCHED_OFF_SECONDS = 4;
/** Percent. */
const PICKED_STRENGTH = [55, 100] as const;
const WEAKEST = 20;
const SUN_BREAK_SECONDS = 28;
/** From this point of a change on it counts as the new weather. */
const TURNING_POINT = 0.4;
/** Digits of a value of the ground that computers compare. */
const DIGITS = 1e6;
/** What the weather does at one time. */
export interface WeatherPhase {
    readonly kind: WeatherKind;
    /** Percent. */
    readonly strength: number;
    readonly startTick: number;
    /** Ticks until it is there completely. */
    readonly changeTicks: number;
    /** The next one draws in from here on. */
    readonly endTick: number;
}
/** What there is to see of the weather at one moment. */
export interface Sky {
    readonly air: Air;
    kind: WeatherKind;
    /** 0 to 1, falls and rises again while the weather changes. */
    intensity: number;
    /** 0 to 1, warm light between the clouds after rain. */
    sunBreak: number;
}
interface Stretch extends WeatherPhase {
    /** What was in the air before, and what it goes over to. */
    readonly origin: Air;
    readonly target: Air;
    readonly isOff: boolean;
}
/**
 * The weather of a match. The same for every player and in every recording: it is made of nothing but the seed, the kind of
 * map, the wish of the host and the picks of a player who is alone, and it is worked out with + - x / only.
 */
export class WeatherPlan {
    /** What lies on the ground and how soaked it is. The display shows exactly this. */
    readonly ground: GroundWeather;
    readonly soil: MudClimate;
    private readonly phases: Stretch[] = [];
    private readonly now: Sky;
    /** Seconds of the weather that have reached the ground. */
    private seconds = 0;
    private puddles = 0;
    /** @param ticksPerSecond See `getWeatherTicks` */
    constructor(readonly seed: number, private readonly theater: TheaterType, private wish: WeatherMode, readonly ticksPerSecond: number = WEATHER_TICKS) {
        const first = this.create(0, FIRST_SECONDS);
        this.phases.push({ ...first, origin: describeAir(first.kind, (first.strength / 100) * FIRST_STRENGTH, theater) });
        this.now = this.skyAt(0, createSky());
        this.ground = new GroundWeather(theater);
        this.ground.settle(this.now.air);
        this.soil = new MudClimate(this.ground.isWinter);
    }
    /** What was asked for last. */
    get mode(): WeatherMode {
        return this.wish;
    }
    /**
     * Puddles on open ground: 0 none to 100 soaked, whole numbers. Strong rain fills the first ones within a minute and soaks
     * the ground in about three and a half, the sun needs about four to dry it. Fallen snow counts when it melts, ice does
     * not, and neither does the snow that always lies on a winter map.
     */
    get wetness(): number {
        return this.puddles;
    }
    /** What is in the air, as of the last second that `advance` has seen. */
    get air(): Readonly<Air> {
        return this.now.air;
    }
    phaseAt(tick: number): WeatherPhase {
        return this.phases[this.indexAt(tick)];
    }
    /** @param sky Is filled with it, so that nothing has to be made anew for every picture */
    skyAt(tick: number, sky: Sky): Sky {
        const index = this.indexAt(tick);
        const phase = this.phases[index];
        const before = this.phases[index - 1];
        const progress = Math.min(1, (tick - phase.startTick) / phase.changeTicks);
        blend(sky.air, phase, progress);
        if (phase.isOff) {
            sky.kind = WeatherKind.Clear;
            sky.intensity = sky.sunBreak = 0;
            return sky;
        }
        const isNew = !before || progress >= TURNING_POINT;
        const { kind, strength } = isNew ? phase : before;
        const share = !before ? FIRST_STRENGTH + (1 - FIRST_STRENGTH) * ease(progress)
            : ease(isNew ? (progress - TURNING_POINT) / (1 - TURNING_POINT) : 1 - progress / TURNING_POINT);
        sky.kind = kind;
        sky.intensity = (strength / 100) * share;
        const { origin, target, startTick, changeTicks } = phase;
        const isClearing = origin.rain > 0.15 && !target.rain && !target.fog && !!before;
        const settled = Math.max(0, tick - startTick - changeTicks) / this.ticksPerSecond;
        sky.sunBreak = isClearing ? Math.max(0, 1 - settled / SUN_BREAK_SECONDS) : 0;
        return sky;
    }
    /** Somebody who plays alone has picked another weather. */
    pick(mode: WeatherMode, tick: number): void {
        if (mode !== this.wish) {
            this.wish = mode;
            const origin = this.interrupt(tick);
            this.phases.push(this.create(tick, mode === WeatherMode.Off ? SWITCHED_OFF_SECONDS : PICKED_SECONDS, origin));
        }
    }
    /** Any weather you like, for tests and the lab: it draws in from this tick on and stays. @param strength 0 to 1 */
    force(kind: WeatherKind, strength: number, seconds: number, tick: number): void {
        const origin = this.interrupt(tick);
        this.phases.push({
            kind, strength: strength * 100, startTick: tick, changeTicks: Math.max(1, seconds * this.ticksPerSecond), endTick: Infinity,
            origin, target: describeAir(kind, strength, this.theater), isOff: false,
        });
    }
    /** The same weather up to now, but whatever happens to one of them from here on is nothing to the other. */
    fork(): WeatherPlan {
        const { seed, theater, wish, ticksPerSecond, phases, ground, soil, seconds, puddles } = this;
        const copy = new WeatherPlan(seed, theater, wish, ticksPerSecond);
        copy.phases.splice(0, copy.phases.length, ...phases);
        copy.ground.copy(ground);
        copy.soil.copy(soil);
        copy.seconds = seconds;
        copy.puddles = puddles;
        return copy;
    }
    /** Called once per tick by the match: the ground gets wet and dries. */
    advance(tick: number): void {
        for (const due = Math.floor(tick / this.ticksPerSecond); this.seconds < due;) {
            this.seconds++;
            this.soakGround(1, this.skyAt(this.seconds * this.ticksPerSecond, this.now), this.ground, this.soil);
            this.puddles = this.soil.frozen ? 0 : this.countPuddles();
        }
    }
    /** The ground between two steps of the match. @param sky The one at this tick */
    readGround(tick: number, sky: Sky, ground: GroundWeather, soil: MudClimate): void {
        const seconds = Math.min(1, Math.max(0, tick / this.ticksPerSecond - this.seconds));
        this.soakGround(seconds, sky, ground.copy(this.ground), soil.copy(this.soil));
    }
    /** Makes the ground as wet as you like, for tests and the lab. It goes on from there. @param wetness 0 to 100 */
    soak(wetness: number): void {
        const { ground, soil } = this;
        Object.assign(ground, { wetness: 0, snow: 0, ice: 0, hailstones: 0, drifts: 0 });
        soil.soak(0);
        soil.thaw();
        for (this.puddles = 0; this.puddles < Math.min(100, wetness);) {
            if (ground.wetness < 1) {
                ground.wetness = Math.min(1, ground.wetness + 0.002);
            }
            else {
                soil.soak(soil.mud + 0.004);
            }
            this.puddles = this.countPuddles();
        }
    }
    getHash(): number {
        const { ground, soil, seconds, puddles, wish } = this;
        const { kind, strength, startTick, endTick } = this.phaseAt(seconds * this.ticksPerSecond);
        return fnv32a([wish, kind, strength, startTick, endTick === Infinity ? 0 : endTick, seconds, puddles,
            ...[ground.wetness, ground.snow, ground.ice, soil.mud].map((value) => Math.round(value * DIGITS))]);
    }
    debugGetState(): object {
        const { ground, soil, seconds, wetness } = this;
        const { kind, strength, startTick, changeTicks, endTick } = this.phaseAt(seconds * this.ticksPerSecond);
        return { mode: WeatherMode[this.wish], kind: WeatherKind[kind], strength, startTick, changeTicks, endTick, wetness, snow: ground.snow, mud: soil.mud };
    }
    private countPuddles(): number {
        const { wetness, snow, isWinter } = this.ground;
        const { mud } = this.soil;
        // The snow of a winter map thaws in the sun without an end. That softens the soil, but it is no rain.
        return getPuddlePercent({ wetness, snow, mud: isWinter ? Math.min(mud, wetness) : mud });
    }
    private soakGround(seconds: number, { air, kind }: Sky, ground: GroundWeather, soil: MudClimate): void {
        const { rain, snowfall, heat, wind } = air;
        ground.update(seconds, air, wind);
        soil.update(seconds, { kind, rain, snowfall, heat, snow: ground.snow }, wind);
    }
    private indexAt(tick: number): number {
        const { phases } = this;
        for (let last = phases[phases.length - 1]; tick >= last.endTick && !last.isOff; last = phases[phases.length - 1]) {
            const seconds = this.dice(phases.length).int(...CHANGE_SECONDS);
            phases.push(this.create(last.endTick, seconds, last.target));
        }
        let index = phases.length - 1;
        while (index > 0 && tick < phases[index].startTick) {
            index--;
        }
        return index;
    }
    /** The weather of now ends at this tick, whatever was to come. @returns What is in the air there */
    private interrupt(tick: number): Air {
        const { phases } = this;
        const { air } = this.skyAt(tick, createSky());
        // Who changes his mind within a tick has only picked once.
        while (phases.length > 1 && phases[phases.length - 1].startTick >= tick) {
            phases.pop();
        }
        phases[phases.length - 1] = { ...phases[phases.length - 1], endTick: tick };
        return air;
    }
    private create(startTick: number, changeSeconds: number, origin?: Air): Stretch {
        const { theater, wish, phases, ticksPerSecond } = this;
        const dice = this.dice(phases.length);
        // The first number belongs to the length of the change.
        dice.next();
        const isOff = wish === WeatherMode.Off;
        const kind = isOff ? WeatherKind.Clear : this.pickKind(dice);
        const strength = isOff ? 0 : this.pinned !== undefined ? dice.int(...PICKED_STRENGTH)
            : Math.round(dice.int(WEAKEST, 100) * getStrongest(theater, kind));
        const changeTicks = changeSeconds * ticksPerSecond;
        const target = describeAir(kind, strength / 100, theater);
        return {
            kind, strength, startTick, changeTicks, isOff, origin: origin ?? target, target,
            endTick: isOff ? Infinity : startTick + changeTicks + dice.int(...getPhaseSeconds(kind)) * ticksPerSecond,
        };
    }
    /** The kind that stays because somebody has asked for it. */
    private get pinned(): WeatherKind | undefined {
        return isAirless(this.theater) ? undefined : getPinnedKind(this.wish);
    }
    private pickKind(dice: WeatherDice): WeatherKind {
        const { theater, phases, pinned } = this;
        if (pinned !== undefined) {
            return pinned;
        }
        const outlook = getOutlook(theater, phases.map(({ kind }) => kind));
        let rest = dice.next() * outlook.reduce((sum, [, weight]) => sum + weight, 0);
        const [kind] = outlook.find(([, weight]) => (rest -= weight) < 0) ?? outlook[0];
        return kind;
    }
    private dice(turn: number): WeatherDice {
        return WeatherDice.forPhase(this.seed, turn);
    }
}
export function createSky(): Sky {
    return { air: createAir(), kind: WeatherKind.Clear, intensity: 0, sunBreak: 0 };
}
function blend(air: Air, { origin, target }: Stretch, progress: number): void {
    const share = ease(progress);
    for (const key in air) {
        air[key as keyof Air] = origin[key as keyof Air] + (target[key as keyof Air] - origin[key as keyof Air]) * share;
    }
}
function ease(t: number): number {
    return t * t * (3 - 2 * t);
}
