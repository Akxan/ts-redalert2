import { FRONT_SPEED, type GroundZero } from "../../core/GroundZeros";
import type { VfxContext } from "../../core/VfxContext";
import type { TerrainGrid } from "../TerrainGrid";
import { landScars } from "../paint/LandScars";
import { Bed, CELL, PAGE, PAGE_SIZE, STRIDE, type TerrainPage } from "../TerrainPage";
import { hollowNoise } from "../terrainNoise";
import { MAX_RIM } from "./Digging";
import { findFoothold } from "./foothold";
import { createOutline, createRays, type Outline } from "./outline";
import { Patch } from "./Patch";
import { LEAST_GRIT, MAX_DEPTH } from "./strata";
const TILE = 256;
/** Depth of the hole compared to its radius, and the most that the picture of the ground can show. */
const DEPTH = 0.42;
const DEEPEST = MAX_DEPTH - 2;
/** How uneven its edge and its walls are. Heat and pressure of this size care little for what the ground is made of. */
const ROUGH = 0.12;
const LUMPS = 0.22;
/** Part around the hole that is worked out together with it, in radii: what stands there holds the ground in the hole. */
const AROUND = 1.2;
/** The rim lies on the edge and thins out with the distance, up to where single clods come down. */
const RIM = 46;
const THINNING = 3.6;
const CLODS = 2.5;
const EDGE = 14;
/** Up to so many radii everything is black. From there the fire reaches on in tongues, and even further the heat has dried what grows. */
const BLACK = 1.8;
const TONGUES = 1.4;
const SINGED = 1.6;
/** Soot where it was only hot, and how much of the grass there dies standing. */
const DRIED = 0.26;
const STRAW = 0.7;
/** No blade is left where the fire was only so strong, 0 to 1. */
const CHARRING = 0.75;
/** World units, in radii, in which that ends for good. */
const FADING = 0.5;
/** Devices with few pages of ground keep them for the fight. */
const FEW_PAGES = 96;
const SHORT = 0.72;
/**
 * With fewer pages left than this, the burnt land around the oldest hole grows over, and with even fewer the hole as well.
 * Radii from which on it does so at first and from which on nothing stays of it, steps until then with the seconds between
 * them, and holes that are remembered for that.
 */
const SPARE = 30;
const FEWEST = 18;
const KEPT = 1.25;
const OVERGROWN = 1.8;
const GROWTHS = 60;
const GROWS_EVERY = 0.4;
const REMEMBERED = 10;
/** Ground that lies lower belongs to a crater of its own. */
const HOLLOW = -12;
/** Bare earth that grows over in the end, unlike that of the hole. */
const STUBBLE = 0.74;
/** Pages of the ground that are opened per frame, by the quality of the device. */
const OPENED = [1, 1, 1, 2, 3];
/** Seconds in which the earth goes down where something has held it, and how much later the last clods follow. */
const SINKING = 1.1;
const CRUMBLING = 0.5;
/** Smaller changes than this, in world units, nobody sees. */
const LEAST = 0.5;
/** Seconds that the bottom is too hot for water and snow, how far from the centre, and how often that is looked after. */
const HOT = 75;
const MOLTEN = 0.62;
const BOILING_EVERY = 0.4;
/** Less water than this is steam before it lies there. */
const DAMP = 0.3;
interface Place {
    readonly x: number;
    readonly z: number;
}
/** Earth on its way to the level that the explosion would have given it. */
interface Settling {
    cells: (Place & { from: number; to: number })[];
    seconds: number;
}
interface Scar {
    zero: GroundZero;
    outline: Outline;
    rays: Outline;
    heat: Outline;
    /** World units that the front has come so far, and how far it goes. */
    front: number;
    reach: number;
    /** Middles of the pages it has not opened yet, the next one last, with the distance from the centre at which it begins. */
    closed: (Place & { way: number })[];
    patch: Patch;
    /** The level down to which the ground goes, positive where it stays. */
    goal?: Float32Array;
    /** Middles of tiles on which something still stands, so that the earth could neither be thrown out nor come down there. */
    held: Place[];
    /** `GroundModel.version` at the last look at them, and whether something still fell on one of them then. */
    version: number;
    isWaiting: boolean;
    settling?: Settling;
    boiling: number;
    /** Steps in which the land around it and then the hole have grown over so far, and seconds until the next one. */
    grown: number;
    growing: number;
}
/**
 * What the strongest explosions do to the ground: one smooth bowl, black ground around it and rays of thrown earth.
 * The front runs outwards, so that no frame has to do all the work. Whatever survives in the bowl keeps a foot of earth,
 * which goes down as soon as it is gone as well.
 */
export class StrikeCraters {
    private scars: Scar[] = [];
    constructor(private ctx: VfxContext, private grid: TerrainGrid) {
        ctx.zeros.holds = ({ x, z, width, depth }) => this.scars.some((scar) => scar.held.some((place) =>
            place.x > x && place.z > z && place.x < x + width && place.z < z + depth && scar.zero.distanceTo(place.x, place.z) < scar.zero.core + TILE / 2));
    }
    start(zero: GroundZero): void {
        const { ctx: { random, ground }, grid } = this;
        const { x, z, core } = zero;
        const reach = core * (BLACK + SINGED + FADING / 2) * (grid.maxPages < FEW_PAGES ? SHORT : 1);
        const closed: Scar["closed"] = [];
        for (let pz = Math.floor((z - reach) / PAGE_SIZE); pz * PAGE_SIZE < z + reach; pz++) {
            for (let px = Math.floor((x - reach) / PAGE_SIZE); px * PAGE_SIZE < x + reach; px++) {
                const left = px * PAGE_SIZE, top = pz * PAGE_SIZE;
                const way = Math.hypot(Math.max(left - x, 0, x - left - PAGE_SIZE), Math.max(top - z, 0, z - top - PAGE_SIZE));
                if (way < reach) {
                    closed.push({ x: left + PAGE_SIZE / 2, z: top + PAGE_SIZE / 2, way });
                }
            }
        }
        // The hole lies in a rectangle, so it needs its corners as well.
        const isNeeded = (way: number) => way < core * AROUND * Math.SQRT2;
        closed.sort((a, b) => Number(isNeeded(a.way)) - Number(isNeeded(b.way)) || b.way - a.way);
        this.scars = this.scars.slice(1 - REMEMBERED);
        this.scars.push({
            zero, reach, closed, front: 0, outline: createOutline(random, ROUGH), rays: createRays(random, 0.7), heat: createRays(random, 0.8),
            patch: Patch.around(x, z, core * AROUND), held: [], version: ground.version, isWaiting: false, boiling: 0, grown: 0, growing: 0,
        });
    }
    /** @param work Cells that may be worked on */
    update(dt: number, work: number): void {
        const { zeros, weather } = this.ctx;
        landScars.update(dt, zeros.all, weather.rain);
        for (const scar of this.scars) {
            if (scar.front < scar.reach) {
                this.spread(scar, work);
            }
            else {
                this.release(scar);
            }
            if (scar.settling) {
                this.settle(scar, scar.settling, dt);
            }
            if (scar.zero.age < HOT && scar.goal && (scar.boiling -= dt) < 0 && zeros.all.includes(scar.zero)) {
                scar.boiling = BOILING_EVERY;
                this.boil(scar);
            }
        }
        this.growOver(dt);
    }
    /** Makes room for the next one in time: a page that had to go at once would leave a straight edge in the black land. */
    private growOver(dt: number): void {
        const { scars, grid, grid: { freePages } } = this, find = (steps: number) => scars.find(({ grown }, i) => grown === steps && i < scars.length - 1);
        const old = scars.find(({ grown }) => grown % GROWTHS) ?? (freePages < SPARE ? find(0) : undefined) ?? (freePages < FEWEST ? find(GROWTHS) : undefined);
        if (!old || (old.growing -= dt) > 0) {
            return;
        }
        old.growing += GROWS_EVERY;
        const { zero: { x, z, core }, reach } = old, isWhole = ++old.grown > GROWTHS, isLast = old.grown % GROWTHS === 0;
        if (isWhole) {
            old.zero.isOvergrown = true;
            old.held.length = 0;
            old.settling = undefined;
            this.scars = isLast ? scars.filter((scar) => scar !== old) : scars;
        }
        const later = scars.slice(scars.indexOf(old) + 1).filter(({ zero, reach: other }) => zero.distanceTo(x, z) < reach + other);
        // Hardly anything of it is left after that time.
        const left = Math.pow(0.01, 1 / GROWTHS);
        for (let pz = Math.floor((z - reach) / PAGE_SIZE); pz * PAGE_SIZE < z + reach; pz++) {
            for (let px = Math.floor((x - reach) / PAGE_SIZE); px * PAGE_SIZE < x + reach; px++) {
                const page = grid.pageAt((px + 0.5) * PAGE_SIZE, (pz + 0.5) * PAGE_SIZE);
                if (!page) {
                    continue;
                }
                const { soot, soil, relief, firm, grit, stain, water, fill, cover } = page;
                for (let row = page.top; row <= page.bottom; row++) {
                    const cz = pz * PAGE_SIZE + (row - 0.5) * CELL;
                    for (let column = page.left; column <= page.right; column++) {
                        const i = column + row * STRIDE, cx = px * PAGE_SIZE + (column - 0.5) * CELL;
                        const far = Math.sqrt((cx - x) ** 2 + (cz - z) ** 2), share = isWhole ? 1 : Math.min(1, (far / core - KEPT) / (OVERGROWN - KEPT));
                        const isHollow = relief[i] < HOLLOW || water[i] > DAMP;
                        if (share <= 0 || far > reach + TILE || (isHollow && !(isWhole && far < core * AROUND)) || later.some((other) => other.zero.distanceTo(cx, cz) < other.reach)) {
                            continue;
                        }
                        const rest = isLast && share === 1 ? 0 : 1 - share * (1 - left);
                        soot[i] *= rest;
                        soil[i] *= rest;
                        relief[i] *= rest;
                        firm[i] *= rest;
                        water[i] *= rest;
                        fill[i] *= rest;
                        grit[i] *= rest;
                        stain[i] *= rest;
                        cover[i] = Math.max(cover[i], 1 - rest);
                    }
                }
                page.dirty = true;
                page.burnt &&= !isLast;
                page.dug &&= !(isWhole && isLast);
            }
        }
    }
    clear(): void {
        this.scars.length = 0;
        landScars.clear();
    }
    /** Lets the front run on as far as time, work and the pages of the ground allow. */
    private spread(scar: Scar, work: number): void {
        const { ctx: { quality }, grid } = this;
        const { zero, closed } = scar;
        for (let i = OPENED[quality.tier - 1]; i > 0 && closed.length; i--) {
            const page = closed.pop()!;
            grid.stamp(page.x, page.z, 1, () => { });
        }
        const known = closed.length ? closed[closed.length - 1].way : Infinity;
        if (!scar.goal) {
            if (known < zero.core * AROUND * Math.SQRT2) {
                return;
            }
            this.plan(scar);
            this.findHeld(scar);
            scar.patch.forPages(grid, (page) => page.sealedUntil = grid.time + HOT);
        }
        const affordable = Math.sqrt(scar.front ** 2 + (work * CELL * CELL) / Math.PI);
        const front = Math.min(zero.age * FRONT_SPEED, known, affordable, scar.reach);
        if (front > scar.front) {
            this.burn(scar, scar.front, front);
            scar.front = front;
        }
    }
    /** Works out how deep the hole gets. What stands in it or next to it holds the ground at its feet. */
    private plan(scar: Scar): void {
        const { patch, outline, zero: { x, z, core } } = scar;
        const goal = scar.goal ??= new Float32Array(patch.size);
        const foothold = findFoothold(this.grid, x, z, core * AROUND);
        const depth = Math.min(DEEPEST, core * DEPTH);
        for (let i = 0; i < patch.size; i++) {
            const cx = patch.xOf(i), cz = patch.zOf(i);
            const r = Math.hypot(cx - x, cz - z) / (core * outline(Math.atan2(cz - z, cx - x)));
            if (r >= 1) {
                goal[i] = 1;
                continue;
            }
            const uneven = 1 + LUMPS * (hollowNoise(cx * 5, cz * 5) - 0.6) * Math.min(1, r * 2);
            const level = Math.max(-DEEPEST, -depth * Math.pow(1 - Math.pow(r, 2.4), 1.15) * uneven);
            goal[i] = foothold ? Math.max(level, foothold(cx, cz)) : level;
        }
    }
    private findHeld(scar: Scar): void {
        const { ground } = this.ctx;
        const { x, z, core } = scar.zero;
        const reach = core * CLODS + TILE;
        for (let tz = Math.floor((z - reach) / TILE); tz * TILE < z + reach; tz++) {
            for (let tx = Math.floor((x - reach) / TILE); tx * TILE < x + reach; tx++) {
                const place = { x: (tx + 0.5) * TILE, z: (tz + 0.5) * TILE };
                if (ground.hasRoof(place.x, place.z)) {
                    scar.held.push(place);
                }
            }
        }
        scar.version = ground.version;
    }
    private burn({ zero: { x, z, core }, outline, rays, heat, goal, patch, reach }: Scar, from: number, to: number): void {
        const { grid, grid: { turf }, ctx: { random } } = this;
        let last: TerrainPage | undefined, gone: Float32Array[] = [];
        grid.stampRing(x, z, from, to, (page, i, cx, cz) => {
            const bed = page.bed[i];
            if (bed === Bed.Drain || bed === Bed.Lake) {
                return;
            }
            if (page !== last) {
                last = page;
                gone = [page.fill, page.water, page.blood, page.oil, page.stain, page.redSnow, page.buried, page.crust, page.packed];
                page.moving = page.burnt = true;
                turf.wakePage(page);
            }
            const angle = Math.atan2(cz - z, cx - x), far = Math.sqrt((cx - x) ** 2 + (cz - z) ** 2);
            const r = far / (core * outline(angle)), beyond = r - BLACK;
            const tongue = beyond / (TONGUES * Math.max(0.25, Math.min(1.5, heat(angle))));
            const black = beyond <= 0 ? 1 : tongue < 1 ? Math.pow(1 - tongue, 1.2) : 0;
            const dried = beyond < SINGED ? DRIED * Math.pow(1 - Math.max(0, beyond) / SINGED, 0.55) : 0;
            let burnt = Math.max(black, dried) * Math.min(1, (reach - far) / (FADING * core));
            if (burnt < 0.01) {
                return;
            }
            // Below what still stands the ground looks the same, one sees it as soon as that is gone. Only its shape follows later.
            const isHeld = bed === Bed.Built;
            const thrown = r < CLODS ? this.dig(page, i, cx, cz, r, rays(angle), r < 1 ? goal![patch.indexAt(cx, cz)] : 1, isHeld) : 0;
            // The meadow remembers it, or it would close over all this at once.
            turf.sear(cx, cz, Math.max(black / CHARRING, thrown), black / CHARRING, (dried / DRIED) * STRAW);
            if (r < 1) {
                // The layers of the earth show in the walls, not at the bottom.
                burnt = 0.95 - 0.5 * Math.sin(Math.PI * Math.max(0, r - 0.4) / 0.6);
            }
            else {
                burnt *= (1 - 0.45 * thrown) * (1 + random.spread(0.12));
            }
            // The walls of the hole are fresh, whatever burnt there before.
            page.soot[i] = Math.min(1, r < 1 ? burnt : Math.max(page.soot[i] * (1 - thrown), burnt));
            if (black > 0.8) {
                page.soil[i] = Math.max(page.soil[i], r < 1.1 ? 1 : STUBBLE);
                page.grit[i] = Math.max(page.grit[i], LEAST_GRIT);
            }
            const left = r < 1.1 ? 0 : Math.max(0, 1 - burnt * 1.3);
            page.cover[i] = Math.min(page.cover[i], left);
            for (const field of gone) {
                field[i] *= left;
            }
            page.mire[i] = Math.max(page.mire[i], thrown * grid.mudOf(page, i));
        });
    }
    /** Cuts the hole and lays down the rim. Returns how much of the ground thrown earth covers. */
    private dig(page: TerrainPage, i: number, x: number, z: number, r: number, ray: number, goal: number, isHeld: boolean): number {
        const { random } = this.ctx;
        if (goal <= 0 && !isHeld) {
            this.lower(page, i, goal);
            page.stir[i] = r < 0.95 ? 1 : page.stir[i];
        }
        if (r < 0.92) {
            return 0;
        }
        const old = page.relief[i], lies = getThrown(x, z, r, ray, old), loose = Math.max(0, old - page.firm[i]);
        const thrown = Math.min(1, Math.max(0, (ray * 1.1 - 0.5) * (1 - (r - 1) / (CLODS - 1)) * (1 + random.spread(0.3))) + lies / 9);
        page.relief[i] = isHeld ? old : Math.min(MAX_RIM, old + lies + (thrown > 0.3 ? thrown * 0.8 : 0));
        // What lies on the rim was at the bottom before.
        page.grit[i] = Math.max(LEAST_GRIT, (page.grit[i] * loose + 0.7 * lies) / Math.max(0.01, loose + lies));
        page.soil[i] = lies > 4 ? 1 : page.soil[i];
        return thrown;
    }
    private lower(page: TerrainPage, i: number, level: number): void {
        if (page.relief[i] > level) {
            page.relief[i] = level;
            page.firm[i] = Math.min(page.firm[i], level);
            page.grit[i] = Math.min(1, Math.max(LEAST_GRIT, -level / MAX_DEPTH));
            page.dug = true;
        }
    }
    /** Looks whether something is gone that held the ground, and has come down as well. */
    private release(scar: Scar): void {
        const { grid, ctx: { ground, zeros } } = this;
        if (scar.settling || (scar.version === ground.version && !scar.isWaiting)) {
            return;
        }
        scar.version = ground.version;
        const free = scar.held.filter(({ x, z }) => !ground.hasRoof(x, z)), gone = free.filter(({ x, z }) => !zeros.isLoaded(x, z));
        scar.isWaiting = gone.length < free.length;
        if (!gone.length) {
            return;
        }
        scar.held = scar.held.filter((place) => !gone.includes(place));
        const { patch, outline, rays, zero, zero: { core } } = scar;
        const cells: Settling["cells"] = [];
        const follow = (x: number, z: number, goal: number) => {
            const angle = Math.atan2(z - zero.z, x - zero.x), r = zero.distanceTo(x, z) / (core * outline(angle));
            const from = grid.dugAt(x, z), dug = goal < 0 ? Math.min(from, goal) : from;
            const to = r < 0.92 || r > CLODS ? dug : Math.min(MAX_RIM, dug + getThrown(x, z, r, rays(angle), dug));
            if (Math.abs(to - from) > LEAST) {
                cells.push({ x, z, from, to });
            }
        };
        if (gone.some(({ x, z }) => zero.distanceTo(x, z) < core * AROUND + TILE)) {
            // Also the slope around it goes, down to that of the next thing that still stands.
            this.plan(scar);
            for (let i = 0; i < patch.size; i++) {
                if (scar.goal![i] < 0 && grid.dugAt(patch.xOf(i), patch.zOf(i)) - scar.goal![i] > LEAST) {
                    follow(patch.xOf(i), patch.zOf(i), scar.goal![i]);
                }
            }
        }
        for (const place of gone) {
            for (let z = place.z - TILE / 2 + CELL / 2; z < place.z + TILE / 2; z += CELL) {
                for (let x = place.x - TILE / 2 + CELL / 2; x < place.x + TILE / 2; x += CELL) {
                    if (!patch.contains(x, z) || scar.goal![patch.indexAt(x, z)] > 0) {
                        follow(x, z, 1);
                    }
                }
            }
        }
        scar.settling = cells.length ? { cells, seconds: 0 } : undefined;
    }
    /** Lets the foot of earth below something that is gone crumble into the hole. */
    private settle(scar: Scar, settling: Settling, dt: number): void {
        const { grid, ctx: { random } } = this, { cells } = settling;
        settling.seconds += dt;
        let isDone = true;
        for (const { x, z, from, to } of cells) {
            const page = grid.pageAt(x, z), share = (settling.seconds - CRUMBLING * hollowNoise(x * 4, z * 4)) / SINKING;
            isDone &&= share >= 1;
            if (!page || share <= 0) {
                continue;
            }
            const column = Math.floor(x / CELL) - page.px * PAGE + 1, row = Math.floor(z / CELL) - page.pz * PAGE + 1, i = column + row * STRIDE;
            if (page.bed[i] >= Bed.Drain) {
                // Something new stands there already.
                continue;
            }
            const level = from + (to - from) * Math.min(1, share * share);
            if (to < from) {
                this.lower(page, i, level);
                page.soil[i] = 1;
                page.cover[i] = 0;
            }
            else {
                page.relief[i] = level;
            }
            page.include(column, row, column, row);
            if (!page.moving) {
                page.moving = true;
                grid.touch(page);
            }
        }
        for (let n = Math.min(3, cells.length); n > 0 && !isDone; n--) {
            const { x, z, from, to } = random.pick(cells);
            if (to < from) {
                grid.slides.onSlide?.(x, z, 9);
            }
        }
        if (isDone) {
            scar.settling = undefined;
        }
    }
    /** Rain, snow and what seeps in turn into steam as long as the bottom glows. */
    private boil({ patch, zero: { x, z, core, age } }: Scar): void {
        const { grid, ctx } = this;
        const { random, particles, kit, ground, weather, view } = ctx;
        const reach = core * MOLTEN * (1 - 0.4 * (age / HOT));
        let wet = 0;
        patch.forRows(grid, ({ water, fill }, from, count, at) => {
            const across = patch.zOf(at) - z, first = patch.xOf(at) - x;
            for (let k = Math.abs(across) < reach ? 0 : count; k < count; k++) {
                if (water[from + k] + fill[from + k] > DAMP && Math.hypot(first + k * CELL, across) < reach) {
                    water[from + k] = fill[from + k] = 0;
                    wet++;
                }
            }
        });
        if (wet) {
            patch.forPages(grid, (page) => grid.touch(page));
        }
        const share = Math.min(1, Math.max(weather.rain, weather.snowfall * 0.7, wet / 400));
        for (let n = share > 0.05 && view.contains(x, ground.groundY(x, z), z, core) ? ctx.amount(9 * share) : 0; n > 0; n--) {
            const angle = random.next() * Math.PI * 2, away = reach * Math.sqrt(random.next());
            const px = x + Math.cos(angle) * away, pz = z + Math.sin(angle) * away;
            particles.spawn(kit.steam, px, ground.groundY(px, pz) + 6, pz, random.spread(20), random.range(90, 200), random.spread(20));
        }
    }
}
/** Height of the earth that comes down at a place, on ground that has this level. It flies in rays, and the further it flies the more it falls in single clods. */
function getThrown(x: number, z: number, r: number, ray: number, level: number): number {
    const lump = hollowNoise(x * 6, z * 6), apart = Math.min(1, Math.max(0, r - 1.06) * 1.5);
    const flight = r < 1.06 ? (r - 0.92) / 0.14 : ray * Math.max(0, Math.pow(1.06 / r, THINNING) - Math.pow(1.06 / CLODS, THINNING));
    const amount = RIM * flight * ((0.7 + 0.6 * lump) * (1 - apart) + apart * Math.min(1, Math.max(0, lump - 0.42) * 5) * 1.5);
    return amount * Math.max(0, Math.min(1, 1 + level / EDGE)) * Math.max(0, 1 - Math.max(0, level) / MAX_RIM);
}
