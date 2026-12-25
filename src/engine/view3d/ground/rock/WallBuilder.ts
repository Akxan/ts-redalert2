import { hash } from '../../things/hash';
import { Face, type FaceBuffer } from './FaceBuffer';
import { clamp01, mix, noise2, noise3, smoothstep } from './placeNoise';
import { brokenAt, heightIn, type Place, placeOn, type Rim, RIM_PARTS, type RockGround, RockRim, roomAt, strengthAt, TILE, type Wall } from './RockRim';
/** How much of the relief is built. */
export interface RockDetail {
    /** World units between two layers of rock on average. */
    readonly layer: number;
    /** Upright lines along which the face of a side is folded, those at its ends included less one. */
    readonly folds: number;
    /** Share of the cracks, of the blocks that stand out or are missing, and of the stones. */
    readonly extras: number;
    /** False: only the broad form. */
    readonly hasLayers: boolean;
    /** Turf and roots along the edge. */
    readonly hasFringe: boolean;
}
/** World units that the fringe stands above the edge and hangs below it. */
export const FRINGE_UP = 26, FRINGE_DOWN = 84;
/** Units by which a wall goes on below the ground at its foot. */
const FOOTING = 16;
/** Half the height of the step between two layers. */
const LEDGE = 2.5;
/** Least height of what one sees of a layer. */
const LEAST_LAYER = 3;
/** World units by which the stones at the foot may lie in the cell below. Soldiers stand from a quarter of a cell on. */
const MOST_SCREE = 62;
/** The same for the rock itself as high up as a vehicle reaches. */
const MOST_ROCK = 60;
/** Share of the layers of a fresh corner without their outermost block. */
const CHIPPED = 0.36;
/** Vertices of one row. */
const COLUMNS = 40;
/** One layer of a wall: places along it with their depth at its lower and its upper side. */
interface Layer {
    count: number;
    number: number;
    /** Units along the side. */
    readonly at: Float64Array;
    readonly deepLow: Float64Array;
    readonly deepHigh: Float64Array;
    readonly low: Float64Array;
    readonly high: Float64Array;
    readonly tint: Float64Array;
    /** 1 on the face, 0 in a crack. */
    readonly open: Float64Array;
}
/** A row of vertices from left to right. */
interface Row {
    count: number;
    readonly at: number[];
    readonly vertex: number[];
}
/** A corner that has just broken goes up in steps: of some layers a block is missing there, others stand out. Both walls know the same number. */
const chippedAt = (chance: number): number => (chance < CHIPPED ? -14 - 110 * chance : 22 * (chance - CHIPPED));
function createLayer(): Layer {
    const numbers = () => new Float64Array(COLUMNS);
    return { count: 0, number: 0, at: numbers(), deepLow: numbers(), deepHigh: numbers(), low: numbers(), high: numbers(), tint: numbers(), open: numbers() };
}
/**
 * Makes the relief of a wall: layers of rock with ledges, joints between blocks, gullies, stones at the foot, turf along the edge.
 * Every point follows from its place in the world and from the cells around the corner next to it, never from the wall as a whole.
 * So two walls that meet have the same points there.
 */
export class WallBuilder {
    private readonly layers: Layer[] = [];
    private readonly rows: [Row, Row] = [{ count: 0, at: [], vertex: [] }, { count: 0, at: [], vertex: [] }];
    private readonly place: Place = { x: 0, z: 0, outX: 0, outZ: 0 };
    private readonly heights = [0, 0, 0, 0];
    private wall!: Wall;
    private rim!: Rim;
    /** Corners of the cell above, and whether it is no plain level. */
    private readonly upper = [0, 0, 0, 0];
    private isSloped = false;
    /** Depth of the lower side of the earth at the points of the rim. */
    private readonly soilDeep = new Float64Array(RIM_PARTS + 1);
    /** Units by which the lines below and above a layer are higher at the present fold. */
    private liftLow = 0;
    private liftHigh = 0;
    constructor(private readonly ground: RockGround, private readonly plan: RockRim, private readonly out: FaceBuffer) {
    }
    build(wall: Wall, detail: RockDetail): void {
        const { out } = this;
        this.wall = wall;
        this.rim = this.plan.findRim(wall);
        out.rx = wall.rx;
        out.ry = wall.ry;
        out.outX = wall.outX;
        out.outZ = wall.outZ;
        const { upper, rim, soilDeep } = this;
        this.ground.corners(wall.index, upper);
        this.isSloped = upper.some((height) => Math.abs(height - upper[0]) > 1);
        for (let i = 0; i <= RIM_PARTS; i++) {
            const along = rim.at[i], slide = this.slideAt(wall.x + wall.alongX * along, wall.z + wall.alongZ * along);
            soilDeep[i] = rim.out[i] + (16 * slide - 4 - 9 * this.rimChance(i)) * strengthAt(wall, along);
        }
        this.addRock(detail);
        this.addScree(detail);
        if (detail.extras) {
            this.addStones(detail);
        }
        if (detail.hasFringe && !wall.isHeld) {
            this.addFringe();
        }
    }
    /** A number for a point of the rim, the same for both walls that meet at the end. */
    private rimChance(i: number): number {
        const { wall } = this, isEnd = i === 0 || i === RIM_PARTS, share = i / RIM_PARTS;
        return isEnd ? hash(wall.x / TILE + wall.alongX * share, wall.z / TILE + wall.alongZ * share, 750) : hash(wall.rx * 9 + i, wall.ry, 751 + wall.side);
    }
    private highAt(along: number): number {
        return mix(this.wall.highFrom, this.wall.highTo, along / TILE);
    }
    private lowAt(along: number): number {
        return mix(this.wall.lowFrom, this.wall.lowTo, along / TILE);
    }
    /** Height of the ground of the map at any place, without craters. */
    private levelAt(x: number, z: number, otherwise: number): number {
        const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE), index = this.plan.indexOf(rx, ry);
        if (index < 0) {
            return otherwise;
        }
        this.ground.corners(index, this.heights);
        return heightIn(this.heights, x / TILE - rx, z / TILE - ry);
    }
    /** How thick the earth is on top of the rock. */
    private soilAt(x: number, z: number, high: number, broken: number): number {
        return Math.min(high * 0.4, mix(16, 26, broken) + 12 * noise2(x / 170, z / 170, 700) + 70 * this.slideAt(x, z));
    }
    /** Here and there a slide of earth hangs down over the rock, 0..1. */
    private slideAt(x: number, z: number): number {
        return smoothstep(0.25, 0.75, noise2(x / 135, z / 135, 707));
    }
    /** Height of the lower side of a layer. The layers go through the whole map, a little askew, and none is as thick as the next. */
    private layerY(number: number, x: number, z: number, layer: number): number {
        return (number + (hash(number, 0, 701) - 0.5) * 0.6) * layer + this.dipAt(x, z);
    }
    private dipAt(x: number, z: number): number {
        return 38 * noise2(x / 1500, z / 1500, 702) + 0.035 * x - 0.022 * z;
    }
    /** How far the wall stands out as a whole: buttresses and hollows, leaning back a little. */
    private formAt(x: number, y: number, z: number, rise: number, broken: number): number {
        const broad = noise3(x / 190, y / 620, z / 190, 703);
        const old = 17 * broad + 6 - 24 * rise, fresh = 24 * broad + 24 * smoothstep(0.42, 0, rise) - 20 * smoothstep(0.2, 1, rise);
        return mix(old, fresh, broken);
    }
    /** How far a layer stands out here. Hard ones do, soft ones have crumbled away, and along the wall that changes. */
    private layerOut(number: number, x: number, z: number, broken: number): number {
        const own = hash(number, 1, 705) - 0.5, here = noise2(x / 210, z / 210 + number * 13.7, 706);
        return (11 * own + 21 * here * Math.abs(here) * 1.4 + 5 * here) * mix(1, 1.25, broken);
    }
    /**
     * Units out of the plane of the wall.
     * @param own Of the fold or block at this place
     */
    private deepAt(along: number, y: number, number: number, own: number, detail: RockDetail): number {
        const { wall, rim } = this, x = wall.x + wall.alongX * along, z = wall.z + wall.alongZ * along, high = this.highAt(along), low = this.lowAt(along);
        const rise = clamp01((y - low) / Math.max(1, high - low)), broken = brokenAt(wall, along);
        let deep = this.formAt(x, y, z, rise, broken) + own;
        if (detail.hasLayers) {
            deep += this.layerOut(number, x, z, broken);
        }
        deep = deep * strengthAt(wall, along) + RockRim.outAt(rim, along) * smoothstep(0.3, 1, rise);
        if (wall.gully) {
            const { at, half, deep: most } = wall.gully;
            deep -= most * smoothstep(half * 1.25, half * 0.2, Math.abs(along - at)) * smoothstep(1, 0.8, rise);
        }
        // Where the stones lie at the foot nothing may be behind them but rock, and nobody who walks there may stand in it.
        const most = mix(MOST_ROCK, 96, smoothstep(200, 320, y - low));
        return Math.min(most, Math.max(deep, mix(-14, -90, smoothstep(30, 110, y - low))));
    }
    private addRock(detail: RockDetail): void {
        const { wall, layers } = this, { layer: thick } = detail;
        const dip = this.dipAt(wall.x + wall.alongX * TILE / 2, wall.z + wall.alongZ * TILE / 2);
        const lowest = Math.min(wall.lowFrom, wall.lowTo) - FOOTING - dip, highest = Math.max(wall.highFrom, wall.highTo) - dip;
        let count = 0;
        for (let number = Math.floor(lowest / thick) - 2; (number - 1) * thick < highest; number++) {
            const layer = layers[count] ??= createLayer();
            if (this.shapeLayer(layer, number, detail)) {
                count++;
            }
        }
        this.clearRow();
        for (let i = 0; i < count; i++) {
            this.addLayer(layers[i], i ? layers[i - 1] : undefined, i + 1 < count ? layers[i + 1] : undefined);
        }
        this.addSoil();
    }
    /** @returns False if nothing of the layer is on this wall */
    private shapeLayer(layer: Layer, number: number, detail: RockDetail): boolean {
        const { wall } = this, { rx, ry, side } = wall, { folds, extras, hasLayers } = detail, wide = TILE / folds;
        layer.number = number;
        layer.count = 0;
        // A block that has fallen out or stands out reaches from one fold to the next.
        const chance = hash(rx, ry + 512 * number, 710 + side), own = hash(rx, ry + 512 * number, 714 + side);
        // Where it has just broken more of them are gone, and the next ones hang loose.
        const share = mix(0.34, 0.62, wall.broken), gone = mix(0.2, 0.36, wall.broken);
        const block = hasLayers && chance < share * extras ? 1 + Math.floor(own * (folds - 2)) : -1, blockOut = chance < gone * extras ? -(12 + 60 * chance) : 9 + mix(30, 74, wall.broken) * (share - chance);
        for (let i = 0; i <= folds; i++) {
            const isEnd = i === 0 || i === folds, a = isEnd ? wall.x / TILE + (i ? wall.alongX : 0) : rx * 9 + i, b = isEnd ? wall.z / TILE + (i ? wall.alongZ : 0) : ry, kind = isEnd ? 0 : 1 + side;
            const x = isEnd ? 0 : (hash(a, b, 720 + kind) - 0.5) * 0.62 * wide, place = i * wide + x, broken = brokenAt(wall, place);
            // The folds run from the foot to the edge, now sharper and now flatter.
            const fold = (isEnd && hasLayers ? broken * chippedAt(hash(a, b + 512 * number, 760)) : 0) + (hash(a, b, 725 + kind) - 0.5) * mix(38, 62, broken) * (0.75 + 0.45 * noise2(number * 0.37, a * 7 + b * 31, 730 + kind));
            const crackHere = hash(a, b, 735 + kind), isCrack = !isEnd && hasLayers && crackHere < 0.2 * extras && (crackHere < 0.1 || number % 5 !== 0);
            const tint = hash(a, b + 512 * number, 740 + kind), sway = isEnd ? 0 : (hash(a, b + 512 * number, 745 + kind) - 0.5) * 0.3 * wide;
            // The line between two layers belongs to both of them.
            this.liftLow = (hash(a, b + 512 * number, 750 + kind) - 0.5) * 0.26 * detail.layer;
            this.liftHigh = (hash(a, b + 512 * (number + 1), 750 + kind) - 0.5) * 0.26 * detail.layer;
            const isLeft = i === block, isRight = i === block + 1 && block > 0;
            if (isCrack) {
                const gap = 2.5 + 26 * crackHere, deep = 14 + 90 * crackHere;
                this.addFold(layer, place + sway - gap, fold + (isRight ? blockOut : 0), tint, 1, detail);
                this.addFold(layer, place + sway, fold - deep, tint, 0, detail);
                this.addFold(layer, place + sway + gap, fold + (isLeft ? blockOut : 0), tint, 1, detail);
            }
            else if (isLeft || isRight) {
                this.addFold(layer, place + sway - 1.2, fold + (isRight ? blockOut : 0), tint, isLeft || blockOut > 0 ? 1 : 0.6, detail);
                this.addFold(layer, place + sway + 1.2, fold + (isLeft ? blockOut : 0), tint, isRight || blockOut > 0 ? 1 : 0.6, detail);
            }
            else {
                this.addFold(layer, place + sway, fold, tint, 1, detail);
            }
        }
        for (let i = 0; i < layer.count; i++) {
            if (layer.high[i] > layer.low[i]) {
                return true;
            }
        }
        return false;
    }
    private addFold(layer: Layer, along: number, own: number, tint: number, open: number, detail: RockDetail): void {
        const { wall } = this, x = wall.x + wall.alongX * along, z = wall.z + wall.alongZ * along, high = this.highAt(along), low = this.lowAt(along);
        const bottom = low - FOOTING, top = high - this.soilAt(x, z, high - low, brokenAt(wall, along)), i = layer.count++;
        const ledge = detail.hasLayers ? LEDGE : 0;
        const lower = this.layerY(layer.number, x, z, detail.layer) + this.liftLow, upper = this.layerY(layer.number + 1, x, z, detail.layer) + this.liftHigh;
        // The layer below takes the rest if hardly anything of one is left below the earth.
        const last = top - LEAST_LAYER - ledge, from = lower > last ? top : Math.max(bottom, lower + ledge), to = upper > last ? top : Math.max(from, upper - ledge);
        layer.at[i] = along;
        layer.low[i] = from;
        layer.high[i] = to;
        layer.tint[i] = tint;
        layer.open[i] = open;
        // Above the rock a layer has no height any more. It ends where the earth begins, as it does for the next wall that has no such layer.
        const isOver = from >= top;
        layer.deepLow[i] = isOver ? this.interpolate(this.rim.at, this.soilDeep, along) : this.deepAt(along, from, layer.number, own, detail);
        layer.deepHigh[i] = isOver ? layer.deepLow[i] : this.deepAt(along, to, layer.number, own, detail);
    }
    private interpolate(at: Float64Array, values: Float64Array, along: number, count = at.length): number {
        let i = 1;
        while (i < count - 1 && at[i] < along) {
            i++;
        }
        return mix(values[i - 1], values[i], clamp01((along - at[i - 1]) / Math.max(0.001, at[i] - at[i - 1])));
    }
    private addLayer(layer: Layer, below: Layer | undefined, above: Layer | undefined): void {
        const { at, low, high, deepLow, deepHigh, tint, open, count } = layer;
        this.beginRow();
        for (let i = 0; i < count; i++) {
            // Dirt and shade in the corner above a ledge.
            const step = below ? Math.max(0, this.interpolate(below.at, below.deepHigh, at[i], below.count) - deepLow[i]) : 0;
            this.addPoint(at[i], low[i], deepLow[i], (0.3 + 0.7 * open[i]) * (1 - Math.min(0.35, step / 60)), tint[i], Face.Rock);
        }
        this.joinRows();
        this.beginRow();
        for (let i = 0; i < count; i++) {
            const roof = above ? Math.max(0, this.interpolate(above.at, above.deepLow, at[i], above.count) - deepHigh[i]) : 0;
            this.addPoint(at[i], high[i], deepHigh[i], (0.3 + 0.7 * open[i]) * (1 - Math.min(0.55, roof / 40)), tint[i], Face.Rock);
        }
        this.joinRows();
    }
    /** The band of earth between the rock and the edge of the land. */
    private addSoil(): void {
        const { wall, rim, soilDeep } = this;
        this.beginRow();
        for (let i = 0; i <= RIM_PARTS; i++) {
            const along = rim.at[i], x = wall.x + wall.alongX * along, z = wall.z + wall.alongZ * along, high = this.highAt(along), low = this.lowAt(along);
            this.addPoint(along, high - this.soilAt(x, z, high - low, brokenAt(wall, along)), soilDeep[i], 0.62, this.rimChance(i), Face.Soil);
        }
        this.joinRows();
        this.addEdgeRow(0, 0, 0.85, Face.Soil);
        this.joinRows();
        // Goes on below the land. Where that is drawn in coarser pixels nothing shines through between the two.
        this.addEdgeRow(-24, -14, 0.6, Face.Soil);
        this.joinRows();
        this.addCap();
    }
    /** @param out Units out of the edge, `up` above it */
    private addEdgeRow(out: number, up: number, open: number, face: Face): void {
        const { rim, wall, place } = this;
        this.beginRow();
        for (let i = 0; i <= RIM_PARTS; i++) {
            const along = rim.at[i], strength = strengthAt(wall, along);
            placeOn(wall, along, 1, rim.out[i] + out * strength, place);
            this.push(along, place.x, rim.edge[3 * i + 1] + up, place.z, open, hash(wall.rx * 9 + i, wall.ry, 755 + wall.side), face, 1);
        }
    }
    /** The land ends at the border of its cell. Rock that fills a corner of the low ground has a lid of turf. */
    private addCap(): void {
        const { rim: { at, edge, land } } = this;
        if (!edge.some((value, i) => Math.abs(value - land[i]) > 0.5)) {
            return;
        }
        for (const line of [edge, land]) {
            this.beginRow();
            for (let i = 0; i <= RIM_PARTS; i++) {
                this.push(at[i], line[3 * i], line[3 * i + 1], line[3 * i + 2], 1, 0.5, Face.Turf, 1);
            }
        }
        this.joinRows();
    }
    /** Fine stones that have come down lie against the foot. */
    private addScree(detail: RockDetail): void {
        const { wall, place } = this, { rx, ry, side, gully } = wall, parts = detail.hasLayers ? RIM_PARTS : RIM_PARTS / 2;
        this.clearRow();
        const heap = (i: number, along: number) => {
            const isEnd = i === 0 || i === parts, x = wall.x + wall.alongX * along, z = wall.z + wall.alongZ * along, broken = brokenAt(wall, along), strength = strengthAt(wall, along) * roomAt(wall, along);
            const chance = isEnd ? hash(x / TILE, z / TILE, 760) : hash(rx * 9 + i, ry, 761 + side), wave = 0.5 + 0.5 * noise2(x / 120, z / 120, 765);
            const cone = gully ? Math.max(0, 1 - Math.abs(along - gully.at) / 70) : 0, wide = this.highAt(along) - this.lowAt(along);
            return {
                strength, chance,
                out: Math.min(MOST_SCREE, mix(12 + 24 * wave + 8 * chance, 34 + 18 * wave + 8 * chance, broken) + 14 * cone) * Math.sqrt(strength),
                high: Math.min(wide * 0.45, mix(14 + 46 * wave * wave + 14 * chance, 60 + 70 * wave + 26 * chance, broken) + 60 * cone) * Math.sqrt(strength),
            };
        };
        for (let row = 0; row < 4; row++) {
            this.beginRow();
            for (let i = 0; i <= parts; i++) {
                const isEnd = i === 0 || i === parts, along = isEnd ? i / parts * TILE : (i + (hash(rx * 9 + i, ry, 770 + side) - 0.5) * 0.5) / parts * TILE;
                const { strength, chance, out, high } = heap(i, along), low = this.lowAt(along);
                // In a corner of the low ground two heaps meet, and its middle has to stay free.
                const bend = Math.max(0, Math.abs(along - TILE / 2) / (TILE / 2)) ** 2, corner = along < TILE / 2 ? wall.left : wall.right, narrow = corner.turn < 0 ? 1 - 0.42 * bend : 1;
                const way = row === 0 ? out * narrow + 26 * strength : row === 1 ? out * narrow : row === 2 ? out * narrow * (0.35 + 0.3 * chance) : -20 * strength;
                placeOn(wall, along, 0, way, place);
                // Beside a corner the place may already belong to higher ground: the stones end below that.
                const level = Math.min(this.levelAt(place.x, place.z, low), low + 40), y = row === 0 ? level - 60 : row === 1 ? level - 5 : low + high * (row === 2 ? 0.34 + 0.3 * chance : 1);
                this.push(along, place.x, y, place.z, row === 3 ? 0.6 : 0.95, chance, Face.Scree, 0);
            }
            this.joinRows();
        }
    }
    private addStones(detail: RockDetail): void {
        const { wall, place } = this, { rx, ry, side } = wall, broken = wall.broken, count = Math.round((3 + 3 * broken) * detail.extras);
        for (let i = 0; i < count; i++) {
            const along = 14 + 228 * hash(rx * 8 + i, ry, 780 + side), strength = strengthAt(wall, along), chance = hash(rx * 8 + i, ry, 784 + side);
            if (strength < 0.5 || wall.isHeld) {
                continue;
            }
            const size = (7 + 24 * chance * chance * chance) * mix(1, 1.25, broken), way = 8 + 40 * hash(rx * 8 + i, ry, 788 + side);
            placeOn(wall, along, 0, way, place);
            const low = this.lowAt(along), level = this.levelAt(place.x, place.z, low), slope = Math.max(0, 1 - way / 46) * 30;
            // Next to a corner the place may already belong to higher ground.
            if (level > low + 80) {
                continue;
            }
            this.addStone(place.x, level + slope + size * 0.25, place.z, size, rx * 8 + i, ry * 4 + side);
        }
        // Some look out of the edge.
        for (let i = 0; i < 2; i++) {
            const along = 20 + 216 * hash(rx * 8 + i, ry, 792 + side);
            if (hash(rx * 8 + i, ry, 796 + side) < 0.45 * detail.extras && strengthAt(wall, along) > 0.8 && !wall.isHeld) {
                const chance = hash(rx * 8 + i, ry, 800 + side), size = 7 + 22 * chance * chance;
                placeOn(wall, along, 1, RockRim.outAt(this.rim, along) - size * 0.5, place);
                this.addStone(place.x, this.highAt(along) + size * 0.05, place.z, size, rx * 8 + i, ry * 4 + side + 9000);
            }
        }
    }
    /** A block with twelve faces, each corner moved. */
    private addStone(x: number, y: number, z: number, size: number, a: number, b: number): void {
        const { out } = this, turn = hash(a, b, 810) * 6.28, cos = Math.cos(turn), sin = Math.sin(turn), first = out.vertexCount, own = hash(a, b, 811);
        const wide = size * (0.8 + 0.5 * hash(a, b, 812)), long = size * (0.7 + 0.4 * hash(a, b, 813)), high = size * (0.55 + 0.4 * hash(a, b, 814));
        for (let i = 0; i < 8; i++) {
            const move = (k: number) => 0.62 + 0.5 * hash(a * 8 + i, b, 815 + k), top = i & 4 ? 0.8 : 1;
            const px = (i & 1 ? wide : -wide) * move(0) * top, py = (i & 4 ? high : -high) * move(1), pz = (i & 2 ? long : -long) * move(2) * top;
            out.vertex(x + px * cos - pz * sin, y + py, z + px * sin + pz * cos, i & 4 ? 1 : 0.6, own, Face.Stone, 0, this.wall.broken);
        }
        for (const [p, q, r, s] of [[4, 6, 7, 5], [0, 1, 5, 4], [1, 3, 7, 5], [3, 2, 6, 7], [2, 0, 4, 6]]) {
            // Seen from outside: p, q, r, s go round against the clock.
            this.addFace(first + p, first + q, first + r, first + s, x, y, z);
        }
    }
    /** A face with four corners that looks away from a middle. */
    private addFace(a: number, b: number, c: number, d: number, x: number, y: number, z: number): void {
        const { positions: p } = this.out, at = (i: number, k: number) => p[3 * i + k];
        const ux = at(b, 0) - at(a, 0), uy = at(b, 1) - at(a, 1), uz = at(b, 2) - at(a, 2), vx = at(c, 0) - at(a, 0), vy = at(c, 1) - at(a, 1), vz = at(c, 2) - at(a, 2);
        const away = (uy * vz - uz * vy) * (at(a, 0) - x) + (uz * vx - ux * vz) * (at(a, 1) - y) + (ux * vy - uy * vx) * (at(a, 2) - z);
        if (away < 0) {
            [b, d] = [d, b];
        }
        this.out.triangle(a, b, c);
        this.out.triangle(a, c, d);
    }
    /** A strip that stands along the edge. The shader cuts blades, tongues of turf and roots out of it. */
    private addFringe(): void {
        this.clearRow();
        for (const [up, out] of [[-FRINGE_DOWN, 4], [0, 5], [FRINGE_UP, 1]]) {
            this.addEdgeRow(out, up, (up + FRINGE_DOWN) / (FRINGE_UP + FRINGE_DOWN), Face.Fringe);
            this.joinRows();
        }
    }
    private addPoint(along: number, y: number, deep: number, open: number, block: number, face: Face): void {
        const { wall, place, upper } = this, high = this.highAt(along), low = this.lowAt(along), rise = clamp01((y - low) / Math.max(1, high - low));
        placeOn(wall, along, rise, deep, place);
        // Ground that falls away behind the edge covers the rock as well.
        const fx = place.x / TILE - wall.rx, fz = place.z / TILE - wall.ry;
        const most = this.isSloped && fx > 0 && fz > 0 && fx < 1 && fz < 1 ? heightIn(upper, fx, fz) - 2 : y;
        this.push(along, place.x, Math.min(y, most), place.z, open, block, face, rise);
    }
    private push(along: number, x: number, y: number, z: number, open: number, block: number, face: Face, rise: number): void {
        const row = this.rows[1], i = row.count++;
        row.at[i] = along;
        row.vertex[i] = this.out.vertex(x, y, z, open, block, face, rise, brokenAt(this.wall, along));
    }
    private clearRow(): void {
        this.rows[0].count = this.rows[1].count = 0;
    }
    /** The last row becomes the lower one. */
    private beginRow(): void {
        const { rows } = this;
        [rows[0], rows[1]] = [rows[1], rows[0]];
        rows[1].count = 0;
    }
    /** Closes the strip between the last two rows. Their points need not lie above each other. */
    private joinRows(): void {
        const [lower, upper] = this.rows, { out } = this;
        if (!lower.count) {
            return;
        }
        for (let i = 0, j = 0; i < lower.count - 1 || j < upper.count - 1;) {
            const isLower = j === upper.count - 1 || (i < lower.count - 1 && lower.at[i + 1] <= upper.at[j + 1]);
            if (isLower) {
                out.triangle(upper.vertex[j], lower.vertex[i], lower.vertex[i + 1]);
                i++;
            }
            else {
                out.triangle(upper.vertex[j], lower.vertex[i], upper.vertex[j + 1]);
                j++;
            }
        }
    }
}
