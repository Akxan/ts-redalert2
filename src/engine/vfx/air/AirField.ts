import type { VfxContext } from "../core/VfxContext";
import { landAir, type Blower, type Flow } from "../terrain/paint/LandAir";
import { describeAir } from "../weather/climate";
import { toPlace, type Place } from "../weather/places";
import type { WeatherKind } from "../WeatherInfo";
import { AirKind, AirSource, MOST } from "./AirSource";
import { advanceFront, blowFront, getShock, startFront, type Skyline } from "./front";
import { advanceWash, blowWash, USUAL_DISC } from "./rotor";
import { clamp } from "./shapes";
import { SourceMap } from "./SourceMap";
import { advanceTrail, blowHeat, blowJet, blowTrail, blowWhirl, BOUNDS, getHotRise, getJetReach, getTrailReach, HEAT_REACH, writeBounds } from "./streams";
import { WindGrid, type HasTree, type SteadyWind } from "./WindGrid";
import { airShade } from "./airShader";
export { AirKind, type AirSource, type Blower, type Flow };
const MOST_SOURCES = Object.values(MOST).reduce((sum, most) => sum + most, 0);
/** Gust that the wind has without its ups and downs, see `WindModel`. */
const MEAN_GUST = 0.2;
const INTENSITY_STEP = 0.15;
/** Air in the wall of the strongest tornado and how fast it rises there. A weak one (EF0) has 30 m/s in life as this one, but all of it is eight times smaller here. */
export const WHIRL_SPEED = 1700;
export const WHIRL_RISE = 1500;
/** Radius of the wall as a share of the reach, and world units up to where it carries things. */
export const WHIRL_WALL = 0.22;
export const WHIRL_TOP = 2600;
/** The same for a dust devil or a whirl in a corner, and how fast it rises compared with its turning. */
const SMALL_WALL = 0.45;
const SMALL_RISE = 0.5;
/** Its height in reaches. */
const SMALL_TOP = 2.4;
/** Seconds without a word from its source after which it dies down. */
const PATIENCE = 0.12;
const HOT_PATIENCE = 0.5;
/** Seconds in which each kind builds up and dies down. A trail does that by itself. */
const BUILDING: Readonly<Record<AirKind, number>> = {
    [AirKind.Wash]: 0.5, [AirKind.Blast]: 0, [AirKind.Jet]: 0.08, [AirKind.Wake]: 0.1, [AirKind.Heat]: 0.8, [AirKind.Whirl]: 0.7,
};
const CALMING: Readonly<Record<AirKind, number>> = {
    [AirKind.Wash]: 0.75, [AirKind.Blast]: 0, [AirKind.Jet]: 0.2, [AirKind.Wake]: 0.5, [AirKind.Heat]: 0.9, [AirKind.Whirl]: 0.8,
};
/** What is left when it counts as gone. */
const GONE = 0.01;
/** Nothing moves faster than this from one frame to the next, it has been put there. World units per second. */
const FASTEST = 9000;
/** Many explosions at once do not add up beyond this, 137 m/s. */
const MOST_SPEED = 7000;
/** Wind that nothing notices, world units per second. */
const STILL = 14;
/** World units per second on the ground that count as full strength for shaders and `forEachSource`: a storm of 32 m/s. */
const STORM = 1650;
const WHIRL_FORCES = [WHIRL_SPEED, WHIRL_RISE, WHIRL_WALL, WHIRL_TOP] as const;
type Visit = (x: number, z: number, reach: number, strength: number, kind: AirKind, before: number, y: number) => void;
/**
 * The air of the battlefield. Whatever moves air tells it here, whatever is moved by air asks here: the wind of the weather with
 * its gusts, the tornado, rotors, the exhaust of engines, the blast of explosions, what passes at speed, and fires that draw air in.
 * Only for the eye: the match knows nothing of it. All lengths in world units (51.2 are a metre), all speeds in units per second
 * (500 = a fresh breeze of 35 km/h, 1650 = a storm of 115 km/h).
 */
export class AirField {
    /** Seconds of the match since it began to blow. */
    time = 0;
    private readonly named = new Map<object, AirSource>();
    /** All that blow. The map keeps their places in this list. */
    private readonly live: AirSource[] = [];
    private readonly spare: AirSource[] = [];
    private readonly counts = [0, 0, 0, 0, 0, 0];
    private readonly map = new SourceMap();
    /** How far each of them reaches, see `writeBounds`. */
    private readonly bounds = new Float64Array(MOST_SOURCES * BOUNDS);
    private ctx?: VfxContext;
    private kind?: WeatherKind;
    private intensity = 0;
    private gusts = 0;
    /** How much stronger or weaker than the steady wind it is in the middle of the view: `ctx.wind` contains that already. */
    private middleForce = 1;
    private readonly center: Place = { x: 0, z: 0 };
    /** The wind of the weather around the view with everything that stands in its way. */
    private grid?: WindGrid;
    private hasTree?: HasTree;
    private readonly steady: SteadyWind = { x: 0, z: 0, gusts: 0 };
    private readonly land: Skyline = {
        topY: (x, z) => {
            const { ground } = this.ctx!;
            return Math.max(ground.mapY(x, z), ground.roofY(x, z));
        },
    };
    constructor() {
        landAir.connect(this);
    }
    // ---- sources. All of them may be called at any time of a frame.
    /** A rotor or the cushion of a hovercraft. Call it in every frame in which it blows, with one source for each rotor. */
    wash(source: object, blower: Readonly<Blower>): void {
        const { x, y, z, floor, radius, power, speed = USUAL_DISC } = blower;
        const one = this.tell(source, AirKind.Wash, x, y, z, radius, PATIENCE);
        if (one) {
            one.floor = floor;
            one.speed = speed;
            one.power = clamp(power);
        }
    }
    /**
     * The pressure of an explosion: a front that runs out, throws everything away from it, and a weaker pull back behind it. Walls,
     * houses and cliffs keep most of it away from what is behind them.
     * @param radius Of its fireball: hand grenade 40, tank shell 90, heavy bomb 250, nuclear bomb 1500 and more
     * @param pull How much longer than its push it pulls back, usually by its size
     */
    blast(x: number, y: number, z: number, radius: number, pull?: number): void {
        if (!(radius > 0) || !Number.isFinite(x + y + z)) {
            return;
        }
        const one = this.take(AirKind.Blast) ?? this.takeWeakest(radius);
        if (one) {
            one.x = x;
            one.y = y;
            one.z = z;
            one.strength = one.power = 1;
            startFront(one, radius, pull);
        }
    }
    /**
     * Gas that leaves an engine, a muzzle or the back of a rocket launcher. (dirX, dirY, dirZ) has the length 1, `radius` is that of the
     * nozzle. Call it as long as it blows.
     * @param seconds So long it goes on without another word, for a single shot
     */
    jet(source: object, x: number, y: number, z: number, dirX: number, dirY: number, dirZ: number, speed: number, radius: number, seconds = PATIENCE): void {
        const one = Number.isFinite(dirX + dirY + dirZ + speed) ? this.tell(source, AirKind.Jet, x, y, z, radius, seconds) : undefined;
        if (one) {
            one.dirX = dirX;
            one.dirY = dirY;
            one.dirZ = dirZ;
            one.speed = speed;
            one.power = 1;
            one.reach = getJetReach(speed, radius);
        }
    }
    /**
     * Something that passes at speed and drags the air along. Call it in every frame.
     * @param span Distance between the tips of its wings: the air turns behind each of them
     * @param lift How strong these two whirls are, world units² per second. A plane of 8 t with wings of 9 m makes 58 m²/s at 200 m/s, and more the slower it is
     */
    pass(source: object, x: number, y: number, z: number, vx: number, vy: number, vz: number, radius: number, span = 0, lift = 0): void {
        const one = Number.isFinite(vx + vy + vz) ? this.tell(source, AirKind.Wake, x, y, z, radius, PATIENCE) : undefined;
        if (one) {
            one.dirX = vx;
            one.dirY = vy;
            one.dirZ = vz;
            one.power = 1;
            one.span = span;
            one.lift = lift;
            one.floor = this.ctx?.ground.groundY(x, z) ?? 0;
        }
    }
    /**
     * Hot air above a fire. Call it as long as it burns, every few frames are enough.
     * @param power 0..1, 1 = a burning building, 0.15 = a burning car
     * @param seconds So long it burns on without another word
     */
    heat(source: object, x: number, y: number, z: number, radius: number, power: number, seconds = HOT_PATIENCE): void {
        const one = this.tell(source, AirKind.Heat, x, y, z, radius, seconds);
        if (one) {
            one.speed = getHotRise(power);
            one.power = 1;
            one.reach = radius * HEAT_REACH;
        }
    }
    /**
     * A small whirl: a dust devil, or air that turns in a corner. The tornado comes from the weather.
     * @param radius Up to where it is felt
     * @param speed World units per second where it turns fastest, above 0 against the clock seen from above
     */
    whirl(source: object, x: number, y: number, z: number, radius: number, speed: number): void {
        const one = this.tell(source, AirKind.Whirl, x, y, z, radius * SMALL_WALL, PATIENCE);
        if (one) {
            one.speed = speed;
            one.power = 1;
            one.reach = radius;
        }
    }
    // ---- questions
    /** The whole wind at a place. Writes to `flow` and returns it. */
    at(x: number, y: number, z: number, flow: Flow): Flow {
        this.extraAt(x, y, z, flow);
        const { ctx } = this;
        if (ctx) {
            flow.x += ctx.wind.x;
            flow.z += ctx.wind.z;
        }
        return flow;
    }
    /**
     * What there is besides `ctx.wind`, the wind in the open in the middle of the view that every particle follows already: gusts that are
     * elsewhere on the map, the lee of houses and woods, the tornado and all sources. @returns False if that is nothing, `flow` is 0 then
     * @param isHot For what rises by its own heat already, smoke and flames: fires do not lift it once more
     */
    extraAt(x: number, y: number, z: number, flow: Flow, isHot = false): boolean {
        flow.x = flow.y = flow.z = 0;
        const { ctx } = this;
        let isFelt = false;
        if (ctx) {
            const { wind, weather: { gustAt, whirl } } = ctx;
            if (this.grid?.read(x, y, z, flow)) {
                flow.x -= wind.x;
                flow.z -= wind.z;
                isFelt = true;
            }
            else if (gustAt && this.gusts) {
                const share = (1 + this.gusts * (gustAt(x, z) - MEAN_GUST)) / this.middleForce - 1;
                flow.x = wind.x * share;
                flow.z = wind.z * share;
                isFelt = true;
            }
            if (whirl) {
                const high = Math.max(0, y - ctx.ground.mapY(whirl.x, whirl.z));
                isFelt = blowWhirl(x - whirl.x, z - whirl.z, high, whirl.radius * WHIRL_WALL, whirl.radius, WHIRL_SPEED * whirl.strength,
                    WHIRL_RISE * whirl.strength, WHIRL_TOP, flow) || isFelt;
            }
        }
        return this.sourcesAt(x, y, z, flow, isHot) || isFelt;
    }
    /**
     * Adds what rotors, explosions, jets, trails, fires and small whirls do there. The weather is not in it. @returns False if none of them is felt
     * @param isHot See `extraAt`
     * @param isSteady Without the fronts of explosions, for whoever follows these on their way over the land
     */
    sourcesAt(x: number, y: number, z: number, flow: Flow, isHot = false, isSteady = false): boolean {
        const { map, live, time, bounds } = this;
        let link = map.first(x, z);
        if (link < 0) {
            return false;
        }
        let isFelt = false;
        for (; link >= 0; link = map.next(link)) {
            const owner = map.owner(link), at = owner * BOUNDS;
            if (y < bounds[at + 7] || y > bounds[at + 8]) {
                continue;
            }
            let dx = x - bounds[at], dz = z - bounds[at + 1];
            const along = dx * bounds[at + 2] + dz * bounds[at + 3], share = along > 0 ? along < 1 ? along : 1 : 0;
            dx -= bounds[at + 4] * share;
            dz -= bounds[at + 5] * share;
            if (dx * dx + dz * dz >= bounds[at + 6]) {
                continue;
            }
            const one = live[owner];
            switch (one.kind) {
                case AirKind.Wash:
                    isFelt = blowWash(one, x, y, z, time, flow) || isFelt;
                    break;
                case AirKind.Blast:
                    isFelt = !isSteady && blowFront(one, x, y, z, flow) || isFelt;
                    break;
                case AirKind.Jet:
                    isFelt = blowJet(one, x, y, z, flow) || isFelt;
                    break;
                case AirKind.Wake:
                    isFelt = blowTrail(one, x, y, z, flow) || isFelt;
                    break;
                case AirKind.Heat:
                    isFelt = !isHot && blowHeat(one, x, y, z, this.ctx?.wind.x ?? 0, this.ctx?.wind.z ?? 0, flow) || isFelt;
                    break;
                default:
                    isFelt = blowWhirl(x - one.x, z - one.z, Math.max(0, y - one.y), one.radius, one.reach, one.speed * one.strength,
                        Math.abs(one.speed) * SMALL_RISE * one.strength, one.reach * SMALL_TOP, flow) || isFelt;
            }
        }
        const speed = flow.x * flow.x + flow.y * flow.y + flow.z * flow.z;
        if (speed > MOST_SPEED * MOST_SPEED) {
            const share = MOST_SPEED / Math.sqrt(speed);
            flow.x *= share;
            flow.y *= share;
            flow.z *= share;
        }
        return isFelt;
    }
    /** The quick question for many things: does no rotor, explosion, jet, trail, fire or whirl reach this neighbourhood? It says nothing about the wind of the weather. */
    isCalm(x: number, z: number): boolean {
        return this.map.isEmpty(x, z);
    }
    /** Whether no air moves anywhere on the battlefield: then nobody needs to ask. */
    get isStill(): boolean {
        const { ctx } = this;
        return !this.live.length && !(ctx && (ctx.weather.whirl || ctx.wind.x * ctx.wind.x + ctx.wind.z * ctx.wind.z > STILL * STILL));
    }
    /** 0..1, the front of an explosion that passes right now: for what answers with a jolt (leaves and drops fall, flames go out, doors swing). */
    shockAt(x: number, y: number, z: number): number {
        const { map, live } = this;
        let most = 0;
        for (let link = map.first(x, z); link >= 0; link = map.next(link)) {
            const one = live[map.owner(link)];
            if (one.kind === AirKind.Blast) {
                most = Math.max(most, getShock(one, x, y, z));
            }
        }
        return most;
    }
    /**
     * For what sleeps and has to be woken: everything that blows besides the weather. `strength` is 0..1, 1 = a storm. For an explosion
     * `reach` is how far its front has come and `before` how far it was in the last frame: what lies between the two is hit just now.
     */
    forEachSource(visit: Visit): void {
        for (const one of this.live) {
            const { kind, x, y, z, reach, strength } = one;
            switch (kind) {
                case AirKind.Wash:
                    if (one.rush > STORM * GONE) {
                        visit(x + one.lagX, z + one.lagZ, reach, Math.min(1, one.rush / STORM), kind, 0, one.floor);
                    }
                    break;
                case AirKind.Blast:
                    visit(x, z, one.front, strength, kind, one.before, y);
                    break;
                case AirKind.Wake:
                    visit(x, z, getTrailReach(one), strength, kind, 0, y);
                    break;
                default:
                    visit(x, z, reach, strength, kind, 0, y);
            }
        }
    }
    /** Every source of one kind with all that is known of it: the same object in every frame, only to be looked at. It costs nothing when there is none. */
    forEachOf(kind: AirKind, visit: (source: Readonly<AirSource>) => void): void {
        if (!this.counts[kind]) {
            return;
        }
        for (const one of this.live) {
            if (one.kind === kind && one.strength > GONE) {
                visit(one);
            }
        }
    }
    /** Every rotor that blows, for what falls through its air: where its blades are, how fast the air comes down, how fast it runs over the ground, and where. */
    forEachWash(visit: (wash: Readonly<AirSource>) => void): void {
        this.forEachOf(AirKind.Wash, visit);
    }
    /** Every explosion whose front is still on its way: `front` tells how far it has come and `before` how far it was in the last frame. */
    forEachBlast(visit: (blast: Readonly<AirSource>) => void): void {
        this.forEachOf(AirKind.Blast, visit);
    }
    /** Whether a tornado stands somewhere on the battlefield. */
    get hasTornado(): boolean {
        return !!this.ctx?.weather.whirl;
    }
    /** Whether any rotor blows. */
    get hasWash(): boolean {
        return this.counts[AirKind.Wash] > 0;
    }
    /** Whether the front of any explosion is still on its way. */
    get isShaken(): boolean {
        return this.counts[AirKind.Blast] > 0;
    }
    /** How many of a kind there are, for who can do without. */
    countOf(kind: AirKind): number {
        return this.counts[kind];
    }
    /**
     * Speed of the wind of the weather in the open at a place: with its gust, but without what stands in its way there. In the middle of the
     * view it is that of `ctx.wind`. For who wants to know where a gust is and when it will arrive.
     */
    openAt(x: number, z: number): number {
        const { x: windX, z: windZ, gusts, gustAt } = this.steady;
        return Math.hypot(windX, windZ) * (gustAt && gusts ? 1 + gusts * (gustAt(x, z) - MEAN_GUST) : 1);
    }
    /** @param dt Seconds at match speed */
    update(dt: number, ctx: VfxContext): void {
        this.ctx = ctx;
        this.time += dt;
        this.readWeather(dt, ctx);
        const { live, map, land } = this, { wind, weather: { whirl } } = ctx;
        for (let i = live.length - 1; i >= 0; i--) {
            const one = live[i];
            if (!advance(one, dt, wind.x, wind.z, land)) {
                this.drop(one, i);
            }
        }
        map.begin();
        for (let i = 0; i < live.length; i++) {
            map.add(live[i], i, wind.x, wind.z);
            writeBounds(live[i], wind.x, wind.z, this.bounds, i);
        }
        if (whirl) {
            map.mark(whirl.x, whirl.z, whirl.radius);
        }
        this.tellLand();
        airShade.update(this.grid, Math.hypot(this.steady.x, this.steady.z), whirl, whirl ? ctx.ground.mapY(whirl.x, whirl.z) : 0, WHIRL_FORCES);
    }
    /** The woods of a match: the wind is slower in and behind them. Call it again with nothing changed when a tree has fallen. */
    plant(hasTree?: HasTree): void {
        if (this.hasTree === hasTree) {
            this.grid?.refresh();
            return;
        }
        this.hasTree = hasTree;
        this.grid = undefined;
    }
    clear(): void {
        for (const one of this.live.splice(0)) {
            this.release(one);
        }
        this.named.clear();
        this.map.begin();
        landAir.begin();
        this.ctx = this.kind = this.grid = this.hasTree = this.steady.gustAt = undefined;
        this.steady.x = this.steady.z = this.steady.gusts = 0;
        this.time = 0;
    }
    private readWeather(dt: number, { view, weather, source, wind, ground }: VfxContext): void {
        const { center, steady } = this;
        if (weather.kind !== this.kind || Math.abs(weather.intensity - this.intensity) > INTENSITY_STEP) {
            this.kind = weather.kind;
            this.intensity = weather.intensity;
            this.gusts = describeAir(weather.kind, weather.intensity, source.theater).gusts;
        }
        toPlace(view.centerX, view.centerY, center);
        this.middleForce = weather.gustAt ? 1 + this.gusts * (weather.gustAt(center.x, center.z) - MEAN_GUST) : 1;
        steady.x = wind.x / this.middleForce;
        steady.z = wind.z / this.middleForce;
        steady.gusts = this.gusts;
        steady.gustAt = weather.gustAt;
        if (this.grid?.ground !== ground) {
            this.grid = new WindGrid(ground, this.hasTree);
        }
        this.grid.update(dt, view, steady);
    }
    /** The shaders of land and water draw the same rotors and explosions. */
    private tellLand(): void {
        landAir.begin();
        for (const one of this.live) {
            if (one.kind === AirKind.Blast || (one.kind === AirKind.Wash && one.strength > GONE)) {
                landAir.add(one, one.kind === AirKind.Blast);
            }
        }
    }
    /** What a source has to say. Undefined if there are too many of its kind, or if it makes no sense. */
    private tell(key: object, kind: AirKind, x: number, y: number, z: number, radius: number, patience: number): AirSource | undefined {
        if (!(radius > 0) || !Number.isFinite(x + y + z)) {
            return undefined;
        }
        let one = this.named.get(key);
        if (one && one.kind !== kind) {
            // It goes on as it was until it has died down, and nobody speaks for it any more.
            one.key = undefined;
            this.named.delete(key);
            one = undefined;
        }
        if (!one) {
            one = this.take(kind);
            if (!one) {
                return undefined;
            }
            one.key = key;
            one.lastX = x;
            one.lastZ = z;
            this.named.set(key, one);
        }
        one.x = x;
        one.y = y;
        one.z = z;
        one.radius = radius;
        one.patience = patience;
        return one;
    }
    private take(kind: AirKind): AirSource | undefined {
        if (this.counts[kind] >= MOST[kind]) {
            return undefined;
        }
        const one = this.spare.pop() ?? new AirSource();
        one.kind = kind;
        one.strength = one.age = one.count = one.span = one.lift = one.front = one.before = 0;
        one.lagX = one.lagZ = one.driftX = one.driftZ = one.dirX = one.dirY = one.dirZ = one.column = one.rush = one.reach = 0;
        this.counts[kind]++;
        this.live.push(one);
        return one;
    }
    /** When there are too many explosions a new one takes the place of what is hardly felt any more. */
    private takeWeakest(radius: number): AirSource | undefined {
        let weakest: AirSource | undefined;
        for (const one of this.live) {
            if (one.kind === AirKind.Blast && one.radius * one.strength < (weakest ? weakest.radius * weakest.strength : radius)) {
                weakest = one;
            }
        }
        return weakest;
    }
    private drop(one: AirSource, index: number): void {
        const last = this.live.pop()!;
        if (last !== one) {
            this.live[index] = last;
        }
        if (one.key) {
            this.named.delete(one.key);
        }
        this.release(one);
    }
    private release(one: AirSource): void {
        one.key = undefined;
        this.counts[one.kind]--;
        this.spare.push(one);
    }
}
/** Moves one source on. @returns False when it is over */
function advance(one: AirSource, dt: number, windX: number, windZ: number, land: Skyline): boolean {
    one.age += dt;
    if (one.kind === AirKind.Blast) {
        return advanceFront(one, dt, land);
    }
    one.patience -= dt;
    const isTold = one.patience > 0, goal = isTold ? one.power : 0;
    one.strength += (goal - one.strength) * (1 - Math.exp(-dt / (goal > one.strength ? BUILDING[one.kind] : CALMING[one.kind])));
    if (one.kind === AirKind.Wake) {
        return advanceTrail(one, dt, isTold);
    }
    if (one.kind === AirKind.Wash) {
        if (dt > 0) {
            const vx = (one.x - one.lastX) / dt, vz = (one.z - one.lastZ) / dt, isPut = Math.hypot(vx, vz) > FASTEST;
            one.dirX = isPut || !isTold ? 0 : vx;
            one.dirZ = isPut || !isTold ? 0 : vz;
            one.lastX = one.x;
            one.lastZ = one.z;
        }
        advanceWash(one, dt, windX, windZ);
    }
    return isTold || one.strength > GONE;
}
/** One battlefield at a time, so one air. `VfxSystem` moves it on in every frame before all modules. */
export const airField = new AirField();
