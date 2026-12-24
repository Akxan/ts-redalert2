import * as THREE from 'three';
import { Surface, type GroundModel } from '@/engine/vfx/core/GroundModel';
import { EffectsQuality, type QualityProfile, type QualityTier } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../../camera/ViewArea';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import type { ViewUniforms } from '../../pipeline/ViewUniforms';
import { GEM_BUNCHES, GEM_CHANCE, GEM_HEIGHT, GEM_LEAN_X, GEM_LEAN_Z, GEM_LEAST, GEM_LOOK, GEM_RADIUS, GEM_ROCK, GEM_SQUARE, GEM_STRIDE, GEM_X, GEM_Z, listGems, type GemSquare } from './gemPlaces';
import { BREAKS, GEM_FRAGMENT, GEM_VERTEX, GROWS } from './gemShader';
import type { LiveOreField } from './LiveOreField';
import { OreKind } from './OreField';
const TILE = 256;
/** Stones that share a piece of the buffers. A square takes as many pieces as it needs. */
const PAGE = 24;
const PAGES_AT_FIRST = 64;
/** The clock of the shaders starts again after this many seconds. */
const CLOCK = 2048;
/** Bytes that tell how much of a stone is seen: nothing, a broken stump, all of it. */
const GONE = 0, STUMP = 56, WHOLE = 255;
/** Share of the crystals that leave a stump, and bare earth from which on they do. */
const LEAVES_STUMP = 0.55, IS_BARE = 0.12;
/** Richness by which it has to fall below the least one until a stone is taken: no stone comes and goes. */
const HOLDS = 0.02;
/** Seconds within which the stones of a bunch go one after the other, and within which they come. */
const GO_WITHIN = 0.5, COME_WITHIN = 2.5;
/** Seconds between two looks at the same square, and squares per frame. */
const LOOK_EVERY = 0.1, LOOKS = 10;
/** Seconds between two looks at the ground below a square. */
const GROUND_EVERY = 0.4;
/** World units beyond the picture at which squares are filled, and at which they are given up again. */
const FILL_WITHIN = 330, EMPTY_BEYOND = 700;
/** Sizes in world units below which stones are left out. */
const SIZES = [0, 4, 6, 8, 11, 14, 18, 23, 29] as const;
/** Pixels that a stone must have in height. */
const LEAST_PIXELS = 2.1;
/** World units per pixel from which on six sides cannot be told from four. */
const PLAIN_FROM = 3.4;
const LEAST_SIZE: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 23, [EffectsQuality.Low]: 18, [EffectsQuality.Medium]: 11, [EffectsQuality.High]: 5, [EffectsQuality.Ultra]: 0,
};
/** Height from which on a stone throws a shadow. */
const LEAST_SHADOW: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 99, [EffectsQuality.Low]: 30, [EffectsQuality.Medium]: 18, [EffectsQuality.High]: 9, [EffectsQuality.Ultra]: 5,
};
interface Square {
    readonly rx: number;
    readonly ry: number;
    readonly middle: THREE.Vector3;
    readonly gems: GemSquare;
    /** How much of each stone was seen before, how much will be, and since when it changes. */
    readonly from: Uint8Array;
    readonly to: Uint8Array;
    readonly since: Float32Array;
    /** Somebody has carried these away one by one. */
    taken?: Uint8Array;
    /** Height of the ground below each stone, as soon as it has been needed. */
    levels?: Float32Array;
    /** What `levels` was measured from. */
    relief: number;
    readonly pages: number[];
    isSeen: boolean;
    /** Time from which on nothing moves any more. */
    restsAt: number;
    lookedAt: number;
}
/** A stone as it is seen right now. */
export interface SeenStone {
    x: number;
    y: number;
    z: number;
    /** Largest width in world units. */
    size: number;
    kind: OreKind;
}
/**
 * The gems of the map: crystals that grow out of cracks in broken rock. The field of ore tells how rich the ground is, and every stone
 * has a richness of its own from which on it is there: so a field gets thinner stone by stone, and no cell can be seen.
 * All of them are one draw call. Squares of ground that are not in the picture cost nothing.
 */
export class GemStones {
    readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
    private readonly material: SolidMaterial;
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly squares = new Map<number, Square>();
    private readonly waiting = new Set<number>();
    private readonly moving = new Set<Square>();
    /** Who has which piece of the buffers. */
    private readonly owners: Square[] = [];
    private readonly buffers = ['aPlace', 'aAxis', 'aShown'].map(() => new Float32Array(0));
    private capacity = 0;
    private time = 0;
    private leastOfTier = 0;
    private leastSize = -1;
    private version = -1;
    private isFirst = true;
    private hasFailed = false;
    private groundWait = 0;
    /** Squares there were when the ones in the picture were chosen. */
    private chosen = -1;
    /** Where the camera was when the squares were chosen. */
    private readonly seenFrom = new THREE.Vector4(NaN, NaN, NaN, NaN);
    private readonly shadowSize = { value: 0 };
    constructor(private readonly ore: LiveOreField, private readonly ground: GroundModel, uniforms: ViewUniforms) {
        const { uTime, uClimate, uFrost, uPixel3 } = uniforms;
        this.material = new SolidMaterial({ vertex: GEM_VERTEX, fragment: GEM_FRAGMENT, uniforms: { uTime, uClimate, uFrost, uPixel3, uLeastShadow: this.shadowSize } });
        const corners: number[] = [];
        for (const ring of [0, 1]) {
            for (let i = 0; i < 6; i++) {
                corners.push(Math.cos(i / 6 * Math.PI * 2), Math.sin(i / 6 * Math.PI * 2), ring, i);
            }
        }
        corners.push(0, 0, 2, 12);
        this.geometry.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array(corners), 4));
        this.geometry.setIndex([...listSides([0, 1, 2, 3, 4, 5]), ...listSides([0, 1, 3, 4])]);
        this.grow(PAGES_AT_FIRST);
        this.mesh = createSolidMesh(this.geometry, this.material) as typeof this.mesh;
        this.mesh.visible = false;
    }
    setQuality({ tier }: QualityProfile): void {
        this.leastOfTier = LEAST_SIZE[tier];
        this.shadowSize.value = LEAST_SHADOW[tier];
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
    /**
     * @param time Seconds of the match
     * @param area What the camera shows
     * @param pixel World units per pixel
     */
    update(time: number, dt: number, area: ViewArea, pixel: number): void {
        if (this.hasFailed) {
            return;
        }
        try {
            this.time = time;
            this.followField();
            this.settle();
            this.choose(area, pixel);
            this.followGround(dt);
            this.mesh.visible = this.owners.length > 0;
            this.geometry.instanceCount = this.owners.length * PAGE;
            const isPlain = pixel >= PLAIN_FROM;
            this.geometry.setDrawRange(isPlain ? 54 : 0, isPlain ? 36 : 54);
        }
        catch (error) {
            // The match goes on, and so does everything else in the picture.
            this.hasFailed = true;
            this.mesh.visible = false;
            console.error('No more gems in the 3D view', error);
        }
    }
    /** Hands over the stones that are seen around a place, one after the other in the same object. */
    forEachStone(x: number, z: number, reach: number, visit: (stone: SeenStone) => void): void {
        this.search(x, z, reach, (square, i) => {
            const { stones } = square.gems, at = i * GEM_STRIDE;
            seen.x = stones[at + GEM_X];
            seen.z = stones[at + GEM_Z];
            seen.y = this.levelsOf(square)[i];
            seen.size = Math.max(stones[at + GEM_HEIGHT], 2 * stones[at + GEM_RADIUS]);
            visit(seen);
        });
    }
    /** Somebody carries this very stone away: it is gone at once. */
    takeStone(stone: SeenStone): void {
        this.search(stone.x, stone.z, 1, (square, i) => {
            const at = i * GEM_STRIDE, { stones } = square.gems;
            if (stones[at + GEM_X] === stone.x && stones[at + GEM_Z] === stone.z) {
                (square.taken ??= new Uint8Array(square.gems.count))[i] = 1;
                square.from[i] = square.to[i] = stones[at + GEM_CHANCE] < LEAVES_STUMP ? STUMP : GONE;
                this.refill(square);
            }
        });
    }
    private search(x: number, z: number, reach: number, visit: (square: Square, stone: number) => void): void {
        const wide = reach + GEM_SQUARE / 4;
        for (let ry = Math.floor((z - wide) / GEM_SQUARE); ry <= Math.floor((z + wide) / GEM_SQUARE); ry++) {
            for (let rx = Math.floor((x - wide) / GEM_SQUARE); rx <= Math.floor((x + wide) / GEM_SQUARE); rx++) {
                const square = this.squares.get(this.indexOf(rx, ry));
                for (let i = 0; square && i < square.gems.count; i++) {
                    const at = i * GEM_STRIDE, { stones } = square.gems;
                    if (square.to[i] === WHOLE && stones[at + GEM_LOOK] !== GEM_ROCK && Math.hypot(stones[at + GEM_X] - x, stones[at + GEM_Z] - z) <= reach) {
                        visit(square, i);
                    }
                }
            }
        }
    }
    private indexOf(rx: number, ry: number): number {
        return rx + ry * this.ground.width;
    }
    /** The field tells where something has changed. */
    private followField(): void {
        const { waiting, isFirst, ground: { width, height, version } } = this, changes = this.ore.takeChanges(this), reach = isFirst ? 1 : 0;
        for (const { rx, ry } of changes) {
            // It bends the borders of its cells, so the first time their neighbours count too. Later on it names them by itself.
            for (let y = Math.max(0, ry - reach); y <= Math.min(height - 1, ry + reach); y++) {
                for (let x = Math.max(0, rx - reach); x <= Math.min(width - 1, rx + reach); x++) {
                    waiting.add(this.indexOf(x, y));
                }
            }
        }
        if (version !== this.version) {
            // Somebody has built something, or it is gone.
            this.version = version;
            this.squares.forEach((_, index) => waiting.add(index));
        }
        let looks = isFirst ? Infinity : LOOKS;
        for (const index of waiting) {
            if (looks-- <= 0) {
                break;
            }
            const square = this.squares.get(index);
            if (!square || isFirst || this.time - square.lookedAt >= LOOK_EVERY || this.time < square.lookedAt) {
                waiting.delete(index);
                this.look(index, square);
            }
        }
        this.isFirst = false;
    }
    /** Compares all stones of a square with the richness of the ground. */
    private look(index: number, known: Square | undefined): void {
        const { ore, ground, time } = this, rx = index % ground.width, ry = Math.floor(index / ground.width);
        let square = known;
        if (!square) {
            if (!this.hasGems(rx, ry)) {
                return;
            }
            const gems = listGems(rx, ry), x = (rx + 0.5) * GEM_SQUARE, z = (ry + 0.5) * GEM_SQUARE;
            square = {
                rx, ry, gems, middle: new THREE.Vector3(x, ground.mapY(x, z), z), pages: [], isSeen: false, restsAt: 0, relief: NaN,
                from: new Uint8Array(gems.count), to: new Uint8Array(gems.count), since: new Float32Array(gems.count), lookedAt: 0,
            };
            this.squares.set(index, square);
        }
        square.lookedAt = time;
        const { gems: { bunches, stones, count }, from, to, since } = square;
        let hasChanged = false, hasStones = false;
        for (let bunch = 0; bunch < GEM_BUNCHES; bunch++) {
            const x = bunches[bunch * 3], z = bunches[bunch * 3 + 1], end = bunch + 1 < GEM_BUNCHES ? bunches[bunch * 3 + 5] : count;
            const isFree = this.isFree(x, z), rich = isFree ? ore.richnessAt(x, z, OreKind.Gems) : 0, isBare = isFree && ore.bareAt(x, z) > IS_BARE;
            for (let i = bunches[bunch * 3 + 2]; i < end; i++) {
                const at = i * GEM_STRIDE, before = to[i], chance = stones[at + GEM_CHANCE], isRock = stones[at + GEM_LOOK] === GEM_ROCK;
                const isRich = rich >= stones[at + GEM_LEAST] - (before === WHOLE ? HOLDS : 0);
                let after = isRich ? WHOLE : isBare && before ? isRock ? WHOLE : chance < LEAVES_STUMP ? STUMP : GONE : GONE;
                if (square.taken?.[i]) {
                    after = isRich ? before : after;
                    square.taken[i] = isRich ? 1 : 0;
                }
                hasStones ||= after > 0;
                if (after === before) {
                    continue;
                }
                hasChanged = true;
                to[i] = after;
                if (this.isFirst) {
                    from[i] = after;
                    continue;
                }
                const wait = after > before ? chance * COME_WITHIN : chance * GO_WITHIN;
                from[i] = before;
                since[i] = (time + wait) % CLOCK;
                square.restsAt = Math.max(square.restsAt, time + wait + (after > before ? GROWS : BREAKS));
            }
        }
        if (hasChanged && !this.isFirst) {
            this.moving.add(square);
        }
        if (!hasStones && !hasChanged) {
            this.empty(square);
            this.squares.delete(index);
        }
        else if (hasChanged && square.isSeen) {
            this.refill(square);
        }
    }
    /** Is there any chance to see gems on this square? */
    private hasGems(rx: number, ry: number): boolean {
        for (let i = 0; i < 9; i++) {
            if (this.ore.richnessAt((rx + (i % 3) / 2) * GEM_SQUARE, (ry + Math.floor(i / 3) / 2) * GEM_SQUARE, OreKind.Gems) > 0.02) {
                return true;
            }
        }
        return false;
    }
    /** Nothing spreads over roads, floors and cliffs, or into the water, but a map may have gems right there. */
    private isFree(x: number, z: number): boolean {
        const { ground, ore } = this, surface = ground.surfaceAt(x, z);
        if (ground.indexAt(x, z) < 0 || ground.hasRoof(x, z)) {
            return false;
        }
        const isOpen = surface !== Surface.Hard && surface !== Surface.Rock && surface !== Surface.Water;
        return isOpen || ore.isHome(Math.floor(x / TILE), Math.floor(z / TILE));
    }
    /** Whatever has come or gone completely needs no clock any more. */
    private settle(): void {
        for (const square of this.moving) {
            if (this.time > square.restsAt || this.time < square.restsAt - 60) {
                this.moving.delete(square);
                square.from.set(square.to);
                this.refill(square);
            }
        }
    }
    /** Fills the squares that come into the picture and empties those that have left it. */
    private choose(area: ViewArea, pixel: number): void {
        const { seenFrom: from, squares } = this, wanted = Math.max(this.leastOfTier, pixel * LEAST_PIXELS);
        let least: number = SIZES[0];
        for (const size of SIZES) {
            least = size <= wanted ? size : least;
        }
        const hasZoomed = least !== this.leastSize, { focus, halfWidth, right } = area;
        if (!hasZoomed && !this.waiting.size && squares.size === this.chosen && focus.x === from.x && focus.z === from.y && halfWidth === from.z && right.x === from.w) {
            return;
        }
        from.set(focus.x, focus.z, halfWidth, right.x);
        this.chosen = squares.size;
        this.leastSize = least;
        for (const square of squares.values()) {
            const wasSeen = square.isSeen;
            square.isSeen = area.isNear(square.middle, wasSeen ? EMPTY_BEYOND : FILL_WITHIN);
            if (square.isSeen && (!wasSeen || hasZoomed)) {
                this.refill(square);
            }
            else if (wasSeen && !square.isSeen) {
                this.empty(square);
            }
        }
    }
    /** Shells dig the ground away below the stones, and tracks press it down. */
    private followGround(dt: number): void {
        this.groundWait -= dt;
        if (this.groundWait > 0) {
            return;
        }
        this.groundWait = GROUND_EVERY;
        for (const square of this.squares.values()) {
            if (square.isSeen && square.levels) {
                const relief = this.reliefOf(square);
                if (relief !== square.relief) {
                    square.levels = undefined;
                    this.refill(square);
                }
            }
        }
    }
    private reliefOf({ middle: { x, z } }: Square): number {
        const { ground } = this;
        let sum = 0;
        for (let i = 0; ground.relief && i < 9; i++) {
            sum = sum * 1.37 + ground.relief(x + (i % 3 - 1) * 80, z + (Math.floor(i / 3) - 1) * 80);
        }
        return sum;
    }
    private levelsOf(square: Square): Float32Array {
        if (!square.levels) {
            const { gems: { stones, count } } = square, levels = square.levels = new Float32Array(count);
            for (let i = 0; i < count; i++) {
                levels[i] = this.ground.groundY(stones[i * GEM_STRIDE + GEM_X], stones[i * GEM_STRIDE + GEM_Z]);
            }
            square.relief = this.reliefOf(square);
        }
        return square.levels;
    }
    private refill(square: Square): void {
        if (!square.isSeen) {
            return;
        }
        const { gems: { stones, count }, from, to, since, pages } = square, { leastSize, buffers } = this, levels = this.levelsOf(square);
        let filled = 0;
        for (let i = 0; i < count; i++) {
            const at = i * GEM_STRIDE, look = stones[at + GEM_LOOK], height = stones[at + GEM_HEIGHT], radius = stones[at + GEM_RADIUS];
            if (!from[i] && !to[i] || (look === GEM_ROCK ? radius * 1.4 : height) < leastSize) {
                continue;
            }
            if (filled === pages.length * PAGE) {
                this.takePage(square);
            }
            const slot = (pages[Math.floor(filled / PAGE)] * PAGE + filled % PAGE) * 4, [place, axis, shown] = buffers;
            filled++;
            place[slot] = stones[at + GEM_X];
            place[slot + 1] = levels[i];
            place[slot + 2] = stones[at + GEM_Z];
            place[slot + 3] = stones[at + GEM_CHANCE];
            axis[slot] = stones[at + GEM_LEAN_X];
            axis[slot + 1] = stones[at + GEM_LEAN_Z];
            axis[slot + 2] = height;
            axis[slot + 3] = radius;
            shown[slot] = from[i] / 255;
            shown[slot + 1] = to[i] / 255;
            shown[slot + 2] = since[i];
            shown[slot + 3] = look;
        }
        while ((pages.length - 1) * PAGE >= filled) {
            this.givePage(square);
        }
        // Slots that nobody needs hold a stone of which nothing is seen.
        for (let i = filled; i < pages.length * PAGE; i++) {
            const slot = (pages[Math.floor(i / PAGE)] * PAGE + i % PAGE) * 4;
            buffers[2][slot] = buffers[2][slot + 1] = 0;
        }
        for (const page of pages) {
            this.send(page);
        }
    }
    private empty(square: Square): void {
        while (square.pages.length) {
            this.givePage(square);
        }
        square.isSeen = false;
    }
    private takePage(square: Square): void {
        if (this.owners.length === this.capacity) {
            this.grow(this.capacity * 2);
        }
        square.pages.push(this.owners.length);
        this.owners.push(square);
    }
    /** Gives up the last piece of a square. The very last one of all moves into the gap. */
    private givePage(square: Square): void {
        const { owners, buffers } = this, gap = square.pages.pop()!, last = owners.length - 1, mover = owners[last];
        if (gap !== last) {
            for (const buffer of buffers) {
                buffer.copyWithin(gap * PAGE * 4, last * PAGE * 4, (last + 1) * PAGE * 4);
            }
            owners[gap] = mover;
            mover.pages[mover.pages.indexOf(last)] = gap;
            this.send(gap);
        }
        owners.pop();
    }
    private send(page: number): void {
        for (const name of ATTRIBUTES) {
            const attribute = this.geometry.getAttribute(name) as THREE.InstancedBufferAttribute;
            attribute.addUpdateRange(page * PAGE * 4, PAGE * 4);
            attribute.needsUpdate = true;
        }
    }
    private grow(pages: number): void {
        // The old buffers on the graphics card are given back, the new ones are made with the next picture.
        this.geometry.dispose();
        this.capacity = pages;
        ATTRIBUTES.forEach((name, i) => {
            const array = new Float32Array(pages * PAGE * 4);
            array.set(this.buffers[i]);
            this.buffers[i] = array;
            this.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(array, 4).setUsage(THREE.DynamicDrawUsage));
        });
    }
}
const ATTRIBUTES = ['aPlace', 'aAxis', 'aShown'] as const;
const seen: SeenStone = { x: 0, y: 0, z: 0, size: 0, kind: OreKind.Gems };
/** Triangles of a stone that uses only some corners of its rings. The last corner of a triangle gives it its tone. */
function listSides(corners: readonly number[]): number[] {
    return corners.flatMap((here, i) => {
        const next = corners[(i + 1) % corners.length];
        return [here, next, here + 6, next, next + 6, here + 6, 12, here + 6, next + 6];
    });
}
