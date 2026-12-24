import { weathering } from "@/engine/gfx/weathering/weathering";
import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { LocalAir } from "../LocalAir";
import type { OutdoorsStage } from "../OutdoorsStage";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import { LUMP_SIZES } from "../sprites/snowSprites";
import { LUMP_COLUMNS, type House } from "./House";
import type { Shock } from "./Shocks";
/** Seconds of the heaviest snowfall until the cornices are as large as they get. */
const GROWING_SECONDS = 70;
/** Snow on the ground from which it also hangs over the edges. */
const FIRST_SNOW = 0.22;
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
const spot: Point = { x: 0, y: 0, z: 0 };
interface Falling {
    seconds: number;
    house: House;
    lump: number;
}
/** Snow hangs over the edges of roofs, breaks off in the thaw, in wind and next to explosions, and blows away as white dust. */
export class RoofSnow {
    private falling: Falling[] = [];
    private lastSnow = 0;
    private drawn = 0;
    /** Size from which on they are drawn now. */
    private smallest = SMALLEST;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes) { }
    update(dt: number, houses: readonly House[]): void {
        const { ctx: { weather, random, quality } } = this;
        const isThawing = (this.lastSnow - weather.snow) / dt > THAW;
        this.lastSnow = weather.snow;
        const cover = Math.max(0, (weather.snow - FIRST_SNOW) / (1 - FIRST_SNOW));
        const most = MOST[quality.tier], step = this.drawn > most ? GIVING_WAY : this.drawn < most * 0.8 ? -GIVING_WAY : 0;
        this.smallest = Math.min(1, Math.max(SMALLEST, this.smallest + step * dt));
        this.drawn = 0;
        for (const house of houses) {
            const { shape, memory, wear, warmth } = house;
            if (warmth) {
                wear.y = Math.max(wear.y, weathering.clock.value.z - 1 + MELTED * warmth);
            }
            if (!shape || (!cover && !memory.overhang.length)) {
                continue;
            }
            if (memory.overhang.length !== countLumps(house)) {
                memory.overhang = new Float32Array(countLumps(house)).map((_, i) => this.fullSize(house, i, cover) * 0.9);
            }
            const gale = this.air.galeAt(house.building.position.worldPosition.x, house.building.position.worldPosition.z);
            this.hang(house, cover, dt, LOOSE + LOOSE_IN_WIND * gale + (isThawing ? LOOSE_IN_THAW : 0));
            if (gale > 0.05 && cover > 0.1) {
                for (let i = random.round(SPINDRIFT * quality.weatherDensity * gale * cover * dt); i > 0; i--) {
                    this.blowOff(house);
                }
            }
        }
        this.falling = this.falling.filter((fall) => {
            fall.seconds -= dt;
            if (fall.seconds <= 0) {
                this.drop(fall.house, fall.lump);
            }
            return fall.seconds > 0;
        });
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
    private hang(house: House, cover: number, dt: number, looseness: number): void {
        const { ctx: { weather, random, palette }, stage, types: { snow: { lump: sprite } } } = this;
        const { overhang } = house.memory;
        const row = palette.row("snow");
        const growth = ((weather.snowfall + 0.05) / GROWING_SECONDS) * dt;
        let lump = 0;
        for (const eave of house.shape!.eaves) {
            for (let index = 0; index < eave.rows.length; index += LUMP_COLUMNS, lump++) {
                const full = this.fullSize(house, lump, cover);
                const size = overhang[lump];
                overhang[lump] = size < full ? Math.min(full, size + growth) : Math.max(full, size - dt / 40);
                if (size < this.smallest) {
                    continue;
                }
                this.drawn++;
                if (random.chance(looseness * size * dt)) {
                    this.drop(house, lump);
                    continue;
                }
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
        return Math.max(0, Math.min(1, cover * (0.62 + 0.3 * wave) * (1 - SMALLER * warmth)));
    }
    private drop(house: House, lump: number): void {
        const { ctx: { random, particles, kit, amount }, types: { slab, powder } } = this;
        const size = house.memory.overhang[lump];
        if (!size) {
            return;
        }
        house.memory.overhang[lump] = 0;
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
function countLumps({ shape }: House): number {
    return shape!.eaves.reduce((sum, { rows }) => sum + Math.ceil(rows.length / LUMP_COLUMNS), 0);
}
