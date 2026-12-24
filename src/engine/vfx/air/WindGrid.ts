import { Surface, type GroundModel } from "../core/GroundModel";
import type { ViewBox } from "../core/ViewWindow";
import type { Flow } from "../terrain/paint/LandAir";
import { toPlace } from "../weather/places";
import { clamp, soft } from "./shapes";
import { TownFlow, type Turned } from "./TownFlow";
/** World units per place, and places per side: a power of two. The grid lies still on the map and repeats itself, the camera only decides which part of it is kept up to date. */
const TILE = 256;
export const WIND_CELLS = 64;
const MASK = WIND_CELLS - 1;
const FURTHEST = WIND_CELLS / 2 - 2;
/** Pixels around the view, and world units per pixel at zoom 1. */
const MARGIN = 260;
const UNITS_PER_PIXEL = 256 / 30;
/** Numbers per place: wind along x and z near the ground, along x and z ten metres up, upwards, the height of the ground, and the speed of the wind in the open there with its gusts. */
export const WIND_ITEMS = 7;
/** The first five of them are shares of the last one. */
const SHARES = 5;
/** `ctx.wind` is what a person feels in the open: two metres above a meadow. Ten metres up, where weather stations measure, it is a third faster. */
const TOP = 512;
/**
 * Wind right above the ground and ten metres up, compared with that. In life it follows (height / 2 m) ^ a, with a = 0.1 over water, where
 * nothing slows it down, 0.16 over a meadow and 0.33 in a town.
 */
const PROFILES: Readonly<Record<Surface, readonly [low: number, high: number]>> = {
    [Surface.Water]: [0.92, 1.42], [Surface.Snow]: [0.66, 1.33], [Surface.Sand]: [0.62, 1.33], [Surface.Hard]: [0.62, 1.33],
    [Surface.Soil]: [0.58, 1.33], [Surface.Rock]: [0.54, 1.33], [Surface.Grass]: [0.55, 1.33],
};
const TOWN = [0.42, 1.12] as const;
const WOODS = [0.22, 0.9] as const;
/** Further up it grows no more than that, so that a meadow and the free wind above it fit together. */
export const MOST_HEIGHT = 1.12;
/** Up there houses and hills matter less and less: from where on it blows freely again, and how fast compared with a person in the open. */
const FREE_HEIGHT = 1200;
const FREE = 1.42;
/** In a hole there is less and less of it: world units below the map where only a rest is left. */
const HOLE = 220;
const HOLE_REST = 0.25;
/** Tiles against the wind in which something can keep it off, and heights of a wall behind it at which the wind is as it was. */
const UPWIND = 12;
const LEE = 11;
/** Share of these tiles up to which it is looked at fully: a long lee must not end with a step. */
const FULL_LOOK = 0.55;
/** Right behind a wall hardly anything is left of it, and very close to a high one it turns back. */
const SHELTER = 0.86;
const TURNED_BACK = 1.12;
/** Lower than this nothing keeps it off, and what is this high does it as well as a house. */
const FLAT = 24;
const STEEP = 90;
/** Each tile of wood on the way takes a share of the wind, but never all of it. */
const TREE_SHARE = 0.26;
const MOST_TREES = 0.62;
/** Tiles away where the land is compared: who stands higher gets more wind, up to these shares. */
const AROUND = 4;
const RIDGE = 0.0021;
const RIDGE_RANGE = [-0.3, 0.55] as const;
/** On a roof and at its edge the wind is squeezed together. */
const ROOF = 1.22;
/** The wind goes up where the land does, and only a part of it comes down behind it. */
const LEAVING = 0.35;
const CLIMB = [-0.5, 0.9] as const;
/** Radians that the wind has to turn until all places are looked at anew, and how many of them are looked at in one frame: known and new ones. */
const TURN = 0.06;
const SURVEYS = 90;
const NEW_SURVEYS = 900;
/** The rows take turns: every place gets its gust again after so many frames. */
const TURNS = 4;
/** Seconds in which a place goes over to what a new house makes of its wind. */
const CHANGE_SECONDS = 1.4;
/** World units per second below which it is calm. */
const STILL = 14;
/** Usual strength of a gust, see `WindModel`. */
const MEAN_GUST = 0.2;
/** No tile has this number. */
const NOWHERE = 0x7fffffff;
/** What the weather says about its wind. */
export interface SteadyWind {
    /** World units per second without gusts. */
    x: number;
    z: number;
    /** How much stronger it gets in a gust, 0 to 1. */
    gusts: number;
    gustAt?: (x: number, z: number) => number;
}
export type HasTree = (column: number, row: number) => boolean;
const turned: Turned = { xx: 1, xz: 0, zx: 0, zz: 1 };
const middle = { x: 0, z: 0 };
/**
 * The wind of the weather at every place around the view: its gusts, slower near the ground, in the lee of houses and cliffs and in woods,
 * faster through streets, on hills and roofs and over water. Filled once per frame, thousands of things read it.
 */
export class WindGrid {
    /** Which tile a place shows at the moment. */
    private readonly tiles = new Int32Array(WIND_CELLS * WIND_CELLS).fill(NOWHERE);
    /** When it was looked at. */
    private readonly seasons = new Int32Array(WIND_CELLS * WIND_CELLS);
    private readonly goals = new Float32Array(WIND_CELLS * WIND_CELLS * SHARES);
    private readonly shares = new Float32Array(WIND_CELLS * WIND_CELLS * SHARES);
    /** What is read, see `WIND_ITEMS`. */
    readonly winds = new Float32Array(WIND_CELLS * WIND_CELLS * WIND_ITEMS);
    private readonly town: TownFlow;
    private season = 1;
    private townSeason = 0;
    /** The direction for which all places were looked at, and that of right now. */
    private dirX = 0;
    private dirZ = 0;
    private nowX = 0;
    private nowZ = 0;
    private turn = 0;
    /** The part of the map that is up to date, in tiles. */
    private left = 0;
    private top = 0;
    private right = -1;
    private bottom = -1;
    /** @param hasTree Whether there is a tree on a tile */
    constructor(readonly ground: GroundModel, private readonly hasTree?: HasTree) {
        this.town = new TownFlow(ground);
    }
    /** False while there is no wind. */
    get isBlowing(): boolean {
        return this.right > this.left;
    }
    /** Something other than a building has changed: a wood has burnt down. */
    refresh(): void {
        this.season++;
    }
    /** @param dt Seconds at match speed */
    update(dt: number, view: ViewBox, wind: SteadyWind): void {
        const speed = Math.hypot(wind.x, wind.z);
        if (!(speed >= STILL)) {
            this.right = this.left - 1;
            return;
        }
        const dirX = (this.nowX = wind.x / speed), dirZ = (this.nowZ = wind.z / speed), { town, tiles, seasons } = this;
        town.update();
        if (dirX * this.dirX + dirZ * this.dirZ < Math.cos(TURN) || town.season !== this.townSeason) {
            this.dirX = dirX;
            this.dirZ = dirZ;
            this.townSeason = town.season;
            this.season++;
        }
        toPlace(view.centerX, view.centerY, middle);
        const reach = Math.min(FURTHEST, Math.ceil(((view.halfWidth / 2 + view.halfHeight + MARGIN) * UNITS_PER_PIXEL) / TILE));
        const left = Math.floor(middle.x / TILE) - reach, top = Math.floor(middle.z / TILE) - reach, right = left + 2 * reach, bottom = top + 2 * reach;
        this.turn = (this.turn + 1) % TURNS;
        const near = 1 - Math.exp((-dt * TURNS) / CHANGE_SECONDS);
        let fresh = NEW_SURVEYS, stale = SURVEYS, isWhole = true;
        for (let row = top; row <= bottom; row++) {
            const isDue = (row & (TURNS - 1)) === this.turn;
            for (let column = left; column <= right; column++) {
                const at = (row & MASK) * WIND_CELLS + (column & MASK), tile = ((row & 0xffff) << 16) | (column & 0xffff), isNew = tiles[at] !== tile;
                if (isNew) {
                    if (fresh <= 0) {
                        isWhole = false;
                        continue;
                    }
                    fresh--;
                    tiles[at] = tile;
                    this.survey(at, column, row);
                }
                else if (stale > 0 && seasons[at] !== this.season) {
                    stale--;
                    this.survey(at, column, row);
                }
                if (isNew || isDue) {
                    this.blow(at, (column + 0.5) * TILE, (row + 0.5) * TILE, speed, isNew ? 1 : near, wind);
                }
            }
        }
        this.left = left;
        this.top = top;
        this.right = isWhole ? right : left - 1;
        this.bottom = bottom;
    }
    /**
     * The wind at a place in world units per second.
     * @returns False if the grid does not reach there: then it is the wind of the whole map
     */
    read(x: number, y: number, z: number, flow: Flow): boolean {
        const atX = x / TILE - 0.5, atZ = z / TILE - 0.5, column = Math.floor(atX), row = Math.floor(atZ);
        if (column < this.left || row < this.top || column >= this.right || row >= this.bottom) {
            return false;
        }
        const { winds } = this, shareX = atX - column, shareZ = atZ - row;
        const above = (row & MASK) * WIND_CELLS, below = ((row + 1) & MASK) * WIND_CELLS, first = column & MASK, second = (column + 1) & MASK;
        const a = (above + first) * WIND_ITEMS, b = (above + second) * WIND_ITEMS, c = (below + first) * WIND_ITEMS, d = (below + second) * WIND_ITEMS;
        const wa = (1 - shareX) * (1 - shareZ), wb = shareX * (1 - shareZ), wc = (1 - shareX) * shareZ, wd = shareX * shareZ;
        const high = y - (winds[a + 5] * wa + winds[b + 5] * wb + winds[c + 5] * wc + winds[d + 5] * wd);
        const root = high <= 0 ? 0 : Math.sqrt(high / TOP), up = Math.min(MOST_HEIGHT, (root + Math.sqrt(root)) / 2);
        const low = high < 0 ? Math.max(HOLE_REST, 1 + high / HOLE) : 1 - up;
        flow.x = (winds[a] * wa + winds[b] * wb + winds[c] * wc + winds[d] * wd) * low + (winds[a + 2] * wa + winds[b + 2] * wb + winds[c + 2] * wc + winds[d + 2] * wd) * up;
        flow.z = (winds[a + 1] * wa + winds[b + 1] * wb + winds[c + 1] * wc + winds[d + 1] * wd) * low + (winds[a + 3] * wa + winds[b + 3] * wb + winds[c + 3] * wc + winds[d + 3] * wd) * up;
        flow.y = (winds[a + 4] * wa + winds[b + 4] * wb + winds[c + 4] * wc + winds[d + 4] * wd) * Math.max(0, 1 - up * 0.6);
        if (high > TOP) {
            const free = soft(TOP, FREE_HEIGHT, high), speed = (winds[a + 6] * wa + winds[b + 6] * wb + winds[c + 6] * wc + winds[d + 6] * wd) * FREE;
            flow.x += (this.nowX * speed - flow.x) * free;
            flow.y *= 1 - free;
            flow.z += (this.nowZ * speed - flow.z) * free;
        }
        return true;
    }
    /** Gives a place its gust. @param near How far it goes over to what stands around it now, 0 to 1 */
    private blow(at: number, x: number, z: number, speed: number, near: number, { gusts, gustAt }: SteadyWind): void {
        const { goals, shares, winds } = this, share = at * SHARES, wind = at * WIND_ITEMS;
        const force = speed * (gustAt && gusts ? 1 + gusts * (gustAt(x, z) - MEAN_GUST) : 1);
        for (let item = 0; item < SHARES; item++) {
            shares[share + item] += (goals[share + item] - shares[share + item]) * near;
            winds[wind + item] = shares[share + item] * force;
        }
        winds[wind + 6] = force;
    }
    /** Looks what stands around a place and what that makes of a wind of the speed 1. */
    private survey(at: number, column: number, row: number): void {
        const { ground, town, dirX, dirZ, goals, hasTree } = this, x = (column + 0.5) * TILE, z = (row + 0.5) * TILE;
        this.seasons[at] = this.season;
        const floor = ground.mapY(x, z), roof = ground.roofY(x, z), isBuilt = roof > floor + FLAT;
        this.winds[at * WIND_ITEMS + 5] = floor;
        // What stands in the way of the wind.
        let shelter = 0, highShelter = 0, trees = hasTree?.(column, row) ? 0.5 : 0;
        for (let step = 1; step <= UPWIND; step++) {
            const fromX = x - dirX * step * TILE, fromZ = z - dirZ * step * TILE, rise = Math.max(ground.mapY(fromX, fromZ), ground.roofY(fromX, fromZ)) - floor;
            if (rise > FLAT) {
                const heights = ((step - 0.5) * TILE) / rise, most = heights < 1.5 && rise > 1.7 * STEEP ? TURNED_BACK : SHELTER;
                const near = clamp(1 - heights / LEE) * (1 - soft(FULL_LOOK * UPWIND, UPWIND + 1, step));
                shelter = Math.max(shelter, most * clamp(rise / STEEP) * near ** 0.7);
                // A house does not keep the wind off its own roof.
                highShelter = Math.max(highShelter, SHELTER * clamp((rise - (isBuilt ? roof - floor : 0) - 0.35 * TOP) / (0.6 * TOP)) * near);
            }
            if (step <= 6 && hasTree?.(Math.floor(fromX / TILE), Math.floor(fromZ / TILE))) {
                trees += 1 - (step - 1) / 7;
            }
        }
        const wood = Math.min(MOST_TREES, 1 - Math.exp(-TREE_SHARE * trees)) / MOST_TREES, crowd = town.densityAt(column, row);
        // Hills and edges.
        const far = AROUND * TILE, slant = far * Math.SQRT1_2;
        const around = (ground.mapY(x + far, z) + ground.mapY(x - far, z) + ground.mapY(x, z + far) + ground.mapY(x, z - far)
            + ground.mapY(x + slant, z + slant) + ground.mapY(x - slant, z - slant) + ground.mapY(x + slant, z - slant) + ground.mapY(x - slant, z + slant)) / 8;
        const ridge = 1 + Math.min(RIDGE_RANGE[1], Math.max(RIDGE_RANGE[0], (floor - around) * RIDGE));
        const [openLow, openHigh] = PROFILES[ground.surfaceAt(x, z)] ?? PROFILES[Surface.Grass];
        const low = mix(mix(openLow, TOWN[0], crowd), WOODS[0], wood) * ridge * (isBuilt ? 0.6 : 1 - shelter);
        const high = mix(mix(openHigh, TOWN[1], crowd), WOODS[1], wood) * ridge * (isBuilt ? ROOF : 1) * (1 - highShelter);
        town.read(column, row, turned);
        // Ten metres up most of it goes over the roofs instead of around the walls.
        const over = isBuilt ? 1 : 0.65 * soft(0.2, 1, 0.35 + 0.65 * crowd);
        const alongX = dirX * turned.xx + dirZ * turned.zx, alongZ = dirX * turned.xz + dirZ * turned.zz, goal = at * SHARES;
        goals[goal] = alongX * low;
        goals[goal + 1] = alongZ * low;
        goals[goal + 2] = mix(alongX, dirX, over) * high;
        goals[goal + 3] = mix(alongZ, dirZ, over) * high;
        const climb = (dirX * (ground.mapY(x + TILE, z) - ground.mapY(x - TILE, z)) + dirZ * (ground.mapY(x, z + TILE) - ground.mapY(x, z - TILE))) / (2 * TILE);
        goals[goal + 4] = Math.min(CLIMB[1], Math.max(CLIMB[0], climb * (climb > 0 ? 1 : LEAVING)));
    }
}
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
