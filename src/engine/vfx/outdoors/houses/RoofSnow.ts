import { weathering } from "@/engine/gfx/weathering/weathering";
import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { LocalAir } from "../LocalAir";
import type { OutdoorsStage } from "../OutdoorsStage";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import { LUMP_SIZES } from "../sprites/snowSprites";
import { LUMP_COLUMNS, type House } from "./House";
import type { Shock } from "./Shocks";
import { SnowEdges } from "./SnowEdges";
/** Seconds of the heaviest snowfall until the cornices are as large as they get. */
const GROWING_SECONDS = 70;
/** Snow on the ground from which it also hangs over the edges. A model must be white on top by then. */
const FIRST_SNOW = 0.22;
const FIRST_ON_MODELS = 0.45;
/** Smaller ones are not drawn. */
const SMALLEST = 0.14;
/** Cornices at once by quality level from Minimal to Ultra, and how fast smaller ones give way when there are more. */
const MOST = [0, 0, 90, 340, 700, 1100];
const GIVING_WAY = 0.5;
/** Share of the cornices that fall by themselves in a second, in hard frost, in wind and while it thaws. */
const LOOSE = 0.0006;
const LOOSE_IN_WIND = 0.006;
const LOOSE_IN_THAW = 0.03;
const THAW = 1 / 4000;
/** Share of the snow on the roof itself that comes down with the cornices. */
const ROOF_SHARE = 0.4;
/** Clouds of snow that the wind blows off a roof in a second. */
const SPINDRIFT = 7;
/** Snow that the warmest roof melts, and how much smaller the cornices are there. */
const MELTED = 0.82;
const SMALLER = 0.65;
/** Usual share of the thickest snow at an edge, see `fullSize`. */
const USUAL = 0.62;
/** What hangs on models is laid out anew after so many seconds. */
const STILL_SECONDS = 0.3;
/** The same while something is about to fall: it has to be gone from the edge when it does. */
const SLIDE_SECONDS = 0.1;
/** What comes down takes the snow next to it along with this chance, and that the next. */
const SLIDES_ALONG = 0.55;
/** Share of the snow on a whole roof that comes down when all of its edges do, however many there are. */
const HOLDS = 0.22;
/** Pieces that fall at once from a house that is blown up or taken down. */
const MOST_LET_GO = 24;
/** Seconds until icicles are as long as they get, and until they are gone. */
const ICICLE_SECONDS = [45, 30] as const;
/** How long they are in lasting cold where nothing melts, and what a warm roof adds. */
const IN_FROST = 0.38;
const WARM = 0.5;
/** Icicles that fall from a house in a second of the thaw. */
const FALLING = 0.7;
const spot: Point = { x: 0, y: 0, z: 0 };
interface Falling {
    seconds: number;
    house: House;
    lump: number;
    /** To which side it takes others along, any if undefined. */
    way?: number;
}
/** Snow hangs over the edges of roofs, breaks off in the thaw, in wind and next to explosions, and blows away as white dust. */
export class RoofSnow {
    private falling: Falling[] = [];
    private lastSnow = 0;
    private drawn = 0;
    /** Size from which on they are drawn now. */
    private smallest = SMALLEST;
    private time = 0;
    /** Seconds since what hangs on models was laid out, and the houses there were. */
    private waited = 0;
    private readonly laid: House[] = [];
    private readonly edges: SnowEdges;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes) {
        this.edges = new SnowEdges(ctx);
    }
    update(dt: number, houses: readonly House[]): void {
        const { edges, laid } = this, seconds = (this.waited += dt), areSame = isSame(laid, houses);
        this.time += dt;
        // Nothing that hangs on a model moves, so there is no need to do it in every frame.
        if (this.ctx.models.isShown && areSame && seconds < (this.falling.length ? SLIDE_SECONDS : STILL_SECONDS)) {
            return;
        }
        this.waited = 0;
        if (!areSame) {
            for (const house of laid) {
                if (!house.isStanding) {
                    this.letGo(house);
                }
            }
            laid.length = 0;
            laid.push(...houses);
        }
        const before = this.falling;
        this.falling = [];
        for (const fall of before) {
            fall.seconds -= seconds;
            if (fall.seconds > 0) {
                this.falling.push(fall);
            }
            else {
                this.drop(fall.house, fall.lump, fall.way);
            }
        }
        edges.begin(seconds);
        this.lay(seconds, houses);
        edges.end();
    }
    private lay(dt: number, houses: readonly House[]): void {
        const { ctx: { weather, random, quality }, time } = this;
        const isThawing = (this.lastSnow - weather.snow) / dt > THAW;
        this.lastSnow = weather.snow;
        const most = MOST[quality.tier], step = this.drawn > most ? GIVING_WAY : this.drawn < most * 0.8 ? -GIVING_WAY : 0;
        this.smallest = Math.min(1, Math.max(SMALLEST, this.smallest + step * dt));
        this.drawn = 0;
        for (const house of houses) {
            const { shape, memory, wear, warmth, isSolid } = house;
            if (warmth) {
                wear.y = Math.max(wear.y, weathering.clock.value.z - 1 + MELTED * warmth);
            }
            if (!shape) {
                continue;
            }
            const snow = house.getSnow(weather.snow), first = isSolid ? FIRST_ON_MODELS : FIRST_SNOW, cover = Math.max(0, (snow - first) / (1 - first));
            // On a model it also grew and melted while nobody looked.
            const away = isSolid ? time - memory.hungAt : dt;
            memory.hungAt = time;
            if (cover || memory.overhang.length) {
                this.recount(house, cover);
                const gale = this.air.galeOver(house.building.position.worldPosition.x, house.building.position.worldPosition.z);
                this.hang(house, cover, dt, away, LOOSE + LOOSE_IN_WIND * gale + (isThawing ? LOOSE_IN_THAW : 0));
                if (gale > 0.05 && cover > 0.1) {
                    for (let i = random.round(SPINDRIFT * quality.weatherDensity * gale * cover * dt); i > 0; i--) {
                        this.blowOff(house);
                    }
                }
            }
            if (isSolid) {
                this.freeze(house, snow, isThawing, dt, away);
                this.edges.add(house);
            }
        }
    }
    /** Another picture or state of a house has other edges. On a model as much of the snow stays there as there was. */
    private recount(house: House, cover: number): void {
        const { memory, warmth, isSolid } = house, { overhang } = memory, count = countLumps(house);
        if (overhang.length !== count) {
            const usual = cover * USUAL * (1 - SMALLER * warmth), before = overhang.reduce((sum, size) => sum + size, 0) / overhang.length;
            const share = isSolid && before >= 0 && usual ? Math.min(1, before / usual) : 0.9;
            memory.overhang = new Float32Array(count).map((_, i) => this.fullSize(house, i, cover) * share);
        }
    }
    /** Water that runs down from below the snow freezes at the edges of a model, and in the thaw it breaks off. */
    private freeze(house: House, snow: number, isThawing: boolean, dt: number, away: number): void {
        const { ctx: { random, particles, quality }, types: { icicle } } = this, { memory } = house;
        const goal = Math.max(house.getIce(weathering.frost.value.y), Math.min(1, snow * 2.2) * (isThawing ? 1 : IN_FROST + WARM * house.warmth));
        memory.icicles = goal > memory.icicles ? Math.min(goal, memory.icicles + away / ICICLE_SECONDS[0]) : Math.max(goal, memory.icicles - away / ICICLE_SECONDS[1]);
        if (isThawing && random.chance(FALLING * quality.weatherDensity * memory.icicles * dt)) {
            const edge = house.pickEdge(random);
            if (edge) {
                const { x, y, z } = house.placeAtEdge(edge, 3, spot);
                particles.spawn(icicle, x, y, z, 0, 0, 0);
            }
        }
    }
    /** The snow on the edges comes down, and some of what lies behind them. */
    shake({ house, share, seconds }: Shock): void {
        const { random } = this.ctx;
        house.memory.overhang.forEach((size, lump) => {
            if (size > SMALLEST && random.chance(share)) {
                this.falling.push({ seconds: seconds + random.next() * 0.45, house, lump });
            }
        });
        house.shaken += (1 - house.shaken) * share * ROOF_SHARE;
    }
    /** @param away Seconds since the house was looked after the last time */
    private hang(house: House, cover: number, dt: number, away: number, looseness: number): void {
        const { ctx: { weather, random, palette }, stage, types: { snow: { lump: sprite } } } = this;
        const { isSolid, memory: { overhang } } = house;
        const row = palette.row("snow");
        const growth = ((weather.snowfall + 0.05) / GROWING_SECONDS) * away;
        let lump = 0;
        for (const eave of house.shape!.eaves) {
            for (let index = 0; index < eave.rows.length; index += LUMP_COLUMNS, lump++) {
                const full = this.fullSize(house, lump, cover);
                const size = overhang[lump];
                overhang[lump] = size < full ? Math.min(full, size + growth) : Math.max(full, size - away / 40);
                if (size < this.smallest) {
                    continue;
                }
                if (random.chance(looseness * size * dt)) {
                    this.drop(house, lump);
                    continue;
                }
                if (isSolid) {
                    continue;
                }
                this.drawn++;
                const middle = Math.min(eave.rows.length - 1, index + LUMP_COLUMNS / 2);
                house.placeAtEdge({ eave, index: middle }, 0, spot);
                const frame = Math.min(LUMP_SIZES - 1, Math.floor(size * LUMP_SIZES));
                stage.stick(sprite, ((lump * 7 + Math.floor(house.chance * 90)) % sprite.variants) * sprite.frames + frame, spot, 4, { row });
            }
        }
    }
    /** How large a cornice gets at a place, in groups that differ. */
    private fullSize({ chance, warmth }: House, lump: number, cover: number): number {
        const wave = Math.sin(lump * 0.55 + chance * 40) + 0.6 * Math.sin(lump * 1.37 + chance * 90);
        return Math.max(0, Math.min(1, cover * (USUAL + 0.3 * wave) * (1 - SMALLER * warmth)));
    }
    private drop(house: House, lump: number, way = this.ctx.random.chance(0.5) ? 1 : -1): void {
        const { ctx: { random, particles, kit, amount }, types: { slab, powder } } = this;
        const size = house.memory.overhang[lump];
        if (!size) {
            return;
        }
        house.memory.overhang[lump] = 0;
        if (house.isSolid) {
            this.ctx.covers?.get(house.building)?.shake(HOLDS * size / house.memory.overhang.length);
            if (house.memory.overhang[lump + way] > SMALLEST && random.chance(SLIDES_ALONG)) {
                this.falling.push({ seconds: random.range(0.02, 0.2), house, lump: lump + way, way });
            }
        }
        let first = 0;
        for (const eave of house.shape?.eaves ?? []) {
            const lumps = Math.ceil(eave.rows.length / LUMP_COLUMNS);
            if (lump < first + lumps) {
                const { x, y, z } = house.placeAtEdge({ eave, index: Math.min(eave.rows.length - 1, (lump - first) * LUMP_COLUMNS + 2) }, 2, spot);
                particles.spawn(slab, x, y, z, random.spread(20), 0, random.spread(20));
                kit.burst(powder, amount(size), x, y, z, 60, 20);
                return;
            }
            first += lumps;
        }
    }
    /** All that hangs on it comes down at once. */
    private letGo(house: House): void {
        const { memory } = house, { overhang } = memory, share = MOST_LET_GO / Math.max(1, overhang.length);
        for (let lump = 0; lump < overhang.length; lump++) {
            if (overhang[lump] > SMALLEST && this.ctx.random.chance(share)) {
                this.drop(house, lump);
            }
        }
        overhang.fill(0);
        memory.icicles = 0;
    }
    private blowOff(house: House): void {
        const { ctx: { random, particles }, air, types: { spindrift } } = this;
        const edge = house.pickEdge(random);
        if (edge) {
            const { x, y, z } = house.placeAtEdge(edge, -random.range(1, 5), spot);
            const wind = air.at(x, z);
            particles.spawn(spindrift, x, y, z, wind.x * 0.6, random.range(0, 90), wind.z * 0.6);
        }
    }
}
function isSame(before: readonly House[], houses: readonly House[]): boolean {
    for (let i = 0; i < houses.length; i++) {
        if (houses[i] !== before[i]) {
            return false;
        }
    }
    return houses.length === before.length;
}
function countLumps({ shape }: House): number {
    return shape!.eaves.reduce((sum, { rows }) => sum + Math.ceil(rows.length / LUMP_COLUMNS), 0);
}
