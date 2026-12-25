import * as THREE from 'three';
/** Texels along one side. */
export const PRESS_SIZE = 1024;
const FINEST = 4;
/** Seconds between two steps in which traces grow over, and the size of a step. */
const FADE_EVERY = 0.3;
const FADE = 3;
/** Strength at which grass lies flat. Only bare ground is left at 1, see `soil` of the painter of the land. */
export const FLAT = 0.3;
/** Between flat grass and bare ground: single blades are left. */
const WORN = 0.62;
/** World units by which the bare ground begins behind the edge of a thing, at least and at most. */
const LEAST_WORN = 3, MOST_WORN = 30;
/** Steps from a texel to its neighbours, straight and across, as distances. */
const STRAIGHT = 1, ACROSS = Math.SQRT2;
/**
 * Where grass lies flat below things and behind wheels, 0..1 per texel. Below a thing itself nothing grows, or the blades
 * would stick out of it.
 */
export class PressMap {
    readonly texture: THREE.DataTexture;
    /** Corner and size of the map in world units. */
    readonly area = new THREE.Vector4();
    /** World units per texel. */
    private texel = 8;
    private readonly lasting = new Uint8Array(PRESS_SIZE * PRESS_SIZE);
    private readonly shown = new Uint8Array(PRESS_SIZE * PRESS_SIZE);
    private rest = 0;
    private isFading = false;
    private isDirty = true;
    constructor() {
        this.texture = new THREE.DataTexture(this.shown, PRESS_SIZE, PRESS_SIZE, THREE.RedFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.clear(0, 0, 0);
    }
    /**
     * Everything grows again.
     * @param size World units along one side that the map has to cover
     */
    clear(middleX: number, middleZ: number, size: number): void {
        const texel = this.texel = Math.max(FINEST, Math.ceil(size / PRESS_SIZE));
        this.area.set((Math.round(middleX / texel) - PRESS_SIZE / 2) * texel, (Math.round(middleZ / texel) - PRESS_SIZE / 2) * texel, PRESS_SIZE * texel, PRESS_SIZE * texel);
        this.lasting.fill(0);
        this.shown.fill(0);
        this.isFading = false;
        this.isDirty = true;
    }
    /** A triangle of something that stands on the ground. */
    cover(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): void {
        const { area, texel, lasting } = this, toColumn = (x: number) => (x - area.x) / texel - 0.5, toRow = (z: number) => (z - area.y) / texel - 0.5;
        const x0 = toColumn(ax), y0 = toRow(az), x1 = toColumn(bx), y1 = toRow(bz), x2 = toColumn(cx), y2 = toRow(cz);
        const left = Math.max(0, Math.round(Math.min(x0, x1, x2))), right = Math.min(PRESS_SIZE - 1, Math.round(Math.max(x0, x1, x2)));
        const top = Math.max(0, Math.round(Math.min(y0, y1, y2))), bottom = Math.min(PRESS_SIZE - 1, Math.round(Math.max(y0, y1, y2)));
        const turn = Math.sign((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) || 1;
        // Half a texel of grace, so that thin things leave a trace as well.
        const edge = (ox: number, oy: number, px: number, py: number, x: number, y: number) =>
            turn * ((px - ox) * (y - oy) - (py - oy) * (x - ox)) >= -0.75 * (Math.hypot(px - ox, py - oy) || 1);
        for (let row = top; row <= bottom; row++) {
            for (let column = left; column <= right; column++) {
                if (edge(x0, y0, x1, y1, column, row) && edge(x1, y1, x2, y2, column, row) && edge(x2, y2, x0, y0, column, row)) {
                    lasting[row * PRESS_SIZE + column] = 255;
                }
            }
        }
    }
    /**
     * Once after all triangles: the grass lies flat around them, and rises slowly further away.
     * @param flat Width of the flat ring, world units
     * @param rising Width of the ring in which it rises again
     */
    settle(flat: number, rising: number): void {
        const { lasting, shown, texel } = this, reach = (flat + rising) / texel;
        this.fray();
        const far = measureDistances(lasting, reach + 1);
        for (let i = 0; i < lasting.length; i++) {
            if (!lasting[i] && far[i] < reach) {
                const beyond = Math.max(0, far[i] * texel - flat) / rising;
                lasting[i] = Math.round(255 * FLAT * (1 - beyond) ** 2);
            }
        }
        shown.set(lasting);
        this.isDirty = true;
    }
    /** Somebody stands here for longer. The grass lies flat, but nobody has torn it out. Comes after `settle()`. */
    tread(x: number, z: number, radius: number): void {
        const { area, texel, shown, lasting } = this, value = Math.round(255 * FLAT), reach = radius / texel;
        const middleX = (x - area.x) / texel - 0.5, middleZ = (z - area.y) / texel - 0.5;
        for (let row = Math.max(0, Math.ceil(middleZ - reach)); row <= Math.min(PRESS_SIZE - 1, middleZ + reach); row++) {
            for (let column = Math.max(0, Math.ceil(middleX - reach)); column <= Math.min(PRESS_SIZE - 1, middleX + reach); column++) {
                const at = row * PRESS_SIZE + column, far = Math.hypot(row - middleZ, column - middleX) / reach;
                lasting[at] = shown[at] = Math.max(shown[at], Math.round(value * Math.min(1, Math.max(0, (1 - far) * 2.2))));
            }
        }
        this.isDirty = true;
    }
    /** A wheel or a foot that goes on in a moment. */
    step(x: number, z: number, radius: number, strength: number): void {
        const { area, texel, shown } = this, value = Math.round(strength * 255), reach = Math.max(0.6, radius / texel);
        const middleX = (x - area.x) / texel - 0.5, middleZ = (z - area.y) / texel - 0.5;
        for (let row = Math.max(0, Math.ceil(middleZ - reach)); row <= Math.min(PRESS_SIZE - 1, middleZ + reach); row++) {
            const half = Math.sqrt(reach * reach - (row - middleZ) ** 2);
            for (let column = Math.max(0, Math.ceil(middleX - half)); column <= Math.min(PRESS_SIZE - 1, middleX + half); column++) {
                const at = row * PRESS_SIZE + column;
                if (shown[at] < value) {
                    shown[at] = value;
                    this.isDirty = this.isFading = true;
                }
            }
        }
    }
    /** Something heavy that drives: all grass below it lies flat. Leaves a trace that grows over again. */
    drive(x: number, z: number, angle: number, halfLength: number, halfWidth: number, strength: number): void {
        const { area, texel, shown } = this, value = Math.round(strength * 255), cos = Math.cos(angle), sin = Math.sin(angle);
        const middleX = (x - area.x) / texel - 0.5, middleZ = (z - area.y) / texel - 0.5, long = halfLength / texel, wide = halfWidth / texel;
        const reachX = Math.abs(cos) * long + Math.abs(sin) * wide, reachZ = Math.abs(sin) * long + Math.abs(cos) * wide;
        for (let row = Math.max(0, Math.ceil(middleZ - reachZ)); row <= Math.min(PRESS_SIZE - 1, middleZ + reachZ); row++) {
            for (let column = Math.max(0, Math.ceil(middleX - reachX)); column <= Math.min(PRESS_SIZE - 1, middleX + reachX); column++) {
                const dx = column - middleX, dz = row - middleZ, at = row * PRESS_SIZE + column;
                if (shown[at] < value && Math.abs(dx * cos - dz * sin) <= long && Math.abs(dx * sin + dz * cos) <= wide) {
                    shown[at] = value;
                    this.isDirty = this.isFading = true;
                }
            }
        }
    }
    /** @param dt Seconds */
    update(dt: number): void {
        this.rest += dt;
        if (this.isFading && this.rest > FADE_EVERY) {
            this.rest = 0;
            this.isFading = this.rise();
            this.isDirty = true;
        }
        if (this.isDirty) {
            this.isDirty = false;
            this.texture.needsUpdate = true;
        }
    }
    dispose(): void {
        this.texture.dispose();
    }
    /** The bare ground below a thing gets a ragged edge. Straight ones look like a mat that somebody has cut out. */
    private fray(): void {
        const { lasting, area, texel } = this, worn: number[] = [], span = (MOST_WORN - LEAST_WORN) / texel, last = lasting.length;
        for (let i = 0; i < last; i++) {
            if (lasting[i]) {
                const column = i % PRESS_SIZE, x = area.x + column * texel, z = area.y + (i - column) / PRESS_SIZE * texel;
                const far = Math.round(LEAST_WORN / texel + span * roughness(x, z)), below = far * PRESS_SIZE;
                if (!lasting[i - far] || !lasting[i + far] || !lasting[i - below] || !lasting[i + below]) {
                    worn.push(i);
                }
            }
        }
        for (const i of worn) {
            lasting[i] = Math.round(255 * WORN);
        }
    }
    /** @returns False once all traces are gone */
    private rise(): boolean {
        const { shown, lasting } = this;
        let isLeft = false;
        for (let i = 0; i < shown.length; i++) {
            if (shown[i] > lasting[i]) {
                shown[i] = Math.max(lasting[i], shown[i] - FADE);
                isLeft = true;
            }
        }
        return isLeft;
    }
}
/** Soft hills between 0 and 1, about a metre wide, with crumbs on them. */
function roughness(x: number, z: number): number {
    const hills = Math.sin(x * 0.113 + 2.1 * Math.sin(z * 0.053)) + Math.sin(z * 0.097 + 1.7 * Math.sin(x * 0.061));
    return Math.min(1, Math.max(0, 0.5 + 0.2 * hills + 0.22 * Math.sin(x * 0.43 + z * 0.29) * Math.sin(z * 0.51 - x * 0.23)));
}
/** Distance of every texel to the nearest one that is covered, in texels, up to a limit. */
function measureDistances(covered: Uint8Array, limit: number): Float32Array {
    const far = new Float32Array(covered.length), size = PRESS_SIZE;
    for (let i = 0; i < far.length; i++) {
        far[i] = covered[i] ? 0 : limit;
    }
    const nearer = (i: number, other: number, way: number) => {
        if (far[other] + way < far[i]) {
            far[i] = far[other] + way;
        }
    };
    for (let row = 1; row < size; row++) {
        for (let column = 1, i = row * size + 1; column < size - 1; column++, i++) {
            if (far[i]) {
                nearer(i, i - 1, STRAIGHT);
                nearer(i, i - size, STRAIGHT);
                nearer(i, i - size - 1, ACROSS);
                nearer(i, i - size + 1, ACROSS);
            }
        }
    }
    for (let row = size - 2; row >= 0; row--) {
        for (let column = size - 2, i = row * size + column; column > 0; column--, i--) {
            if (far[i]) {
                nearer(i, i + 1, STRAIGHT);
                nearer(i, i + size, STRAIGHT);
                nearer(i, i + size + 1, ACROSS);
                nearer(i, i + size - 1, ACROSS);
            }
        }
    }
    return far;
}
