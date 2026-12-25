import * as THREE from 'three';
import { TextureParts } from '@/engine/gfx/TextureParts';
import type { ModelDef } from '../model/ModelPack';
import { findChassis } from './chassis';
/** Texels along one side. The field covers the land around the goal of the camera and repeats itself beyond. */
const SIZE = 1024;
/** World units per texel. */
const TEXEL = 16;
export const PRESS_REACH = SIZE * TEXEL;
/** Seconds until grass that was pressed flat stands again. It stays down for a while, then it rises. */
const RISING = 48;
/** Every texel is looked at this often, and rises by the same step. In seconds. */
const ROUND = 1.2;
const STEP = Math.ceil(255 * ROUND / RISING);
/** Seconds between two uploads: feet are wider than the way they make in this time. */
const UPLOAD_EVERY = 0.03;
/** How the body of a vehicle bends what its belts or wheels do not touch, and how what floats blows it down. */
const BELLY = 0.3, CUSHION = 0.55;
/** World units that the grass is bent in front of and behind the first and the last wheel. */
const OVERHANG = 16;
/** Grass that already lies this much flatter than a new weight would press it keeps its direction. */
const SETTLED = 0.7;
/** The directions in which grass can lie, as bytes: a full turn has 256 of them. */
const TURN = 256 / (Math.PI * 2);
const COS = Float32Array.from({ length: 256 }, (_, i) => Math.cos(i / TURN) * 127 / 255);
const SIN = Float32Array.from({ length: 256 }, (_, i) => Math.sin(i / TURN) * 127 / 255);
/** Only such textures can be sent to the graphics card in parts. */
const CHANNELS = 4;
/** Middle of a byte that can point both ways. */
export const PRESS_ZERO = 128;
const wrap = (i: number): number => i & (SIZE - 1);
/** What of a figure presses the grass. */
interface Pressing {
    readonly place: Readonly<THREE.Vector3>;
    readonly scale: number;
    readonly model: { readonly def: ModelDef };
}
/**
 * Where grass lies flat below feet, belts and bodies, and to which side. It rises again when they are gone.
 * The texture holds the direction on the ground (x, z), as long as the grass lies flat: 1 = on the ground.
 */
export class PressField {
    readonly texture: THREE.DataTexture;
    private readonly texels = new Uint8Array(SIZE * SIZE * CHANNELS).fill(PRESS_ZERO);
    private readonly parts: TextureParts;
    /** How flat, 0..255, and where the tips lie. */
    private readonly flat = new Uint8Array(SIZE * SIZE);
    private readonly angle = new Uint8Array(SIZE * SIZE);
    /** Whether anything lies in a row, and whether it has changed since the last upload. */
    private readonly used = new Uint8Array(SIZE);
    private readonly changed = new Uint8Array(SIZE);
    /** First column and row of the land that is covered. */
    private left = NaN;
    private top = NaN;
    private row = 0;
    private rowsDue = 0;
    private sinceUpload = 0;
    constructor() {
        const texture = this.texture = new THREE.DataTexture(this.texels, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
        texture.minFilter = texture.magFilter = THREE.LinearFilter;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        this.parts = new TextureParts(texture);
    }
    /** Moves the field along with the view. What it leaves behind has risen when the view comes back. */
    follow(x: number, z: number): void {
        const left = Math.round(x / TEXEL) - SIZE / 2, top = Math.round(z / TEXEL) - SIZE / 2;
        if (left === this.left && top === this.top) {
            return;
        }
        const right = left - this.left, down = top - this.top;
        if (!(Math.abs(right) < SIZE && Math.abs(down) < SIZE)) {
            for (let row = 0; row < SIZE; row++) {
                this.clearRow(row);
            }
        }
        else {
            const first = right > 0 ? this.left + SIZE : left;
            for (let row = 0; right && row < SIZE; row++) {
                if (this.used[row]) {
                    for (let column = 0; column < Math.abs(right); column++) {
                        this.set(row * SIZE + wrap(first + column), row, 0);
                    }
                }
            }
            for (let row = 0; row < Math.abs(down); row++) {
                this.clearRow(wrap(down > 0 ? this.top + SIZE + row : top + row));
            }
        }
        this.left = left;
        this.top = top;
    }
    /**
     * @param radius World units
     * @param strength 1 lies flat
     * @param angle Where the tips lie, see `Figure.face`. Without it the grass gives way to all sides
     */
    press(x: number, z: number, radius: number, strength = 1, angle?: number): void {
        const { flat } = this, value = Math.round(strength * 255), reach = radius / TEXEL;
        const middleX = x / TEXEL - 0.5, middleZ = z / TEXEL - 0.5;
        if (!this.covers(middleX, middleZ) || !value) {
            return;
        }
        const settled = value * SETTLED, own = angle === undefined ? 0 : Math.round(-angle * TURN) & 255;
        for (let row = Math.ceil(middleZ - reach - 0.5); row <= middleZ + reach + 0.5; row++) {
            const away = row - middleZ, deep = (reach + 0.5) ** 2 - away ** 2;
            if (deep < 0) {
                continue;
            }
            const half = Math.sqrt(deep), line = wrap(row);
            for (let column = Math.ceil(middleX - half); column <= middleX + half; column++) {
                const at = line * SIZE + wrap(column);
                if (flat[at] < value || angle !== undefined && this.angle[at] !== own && flat[at] === value) {
                    // Whoever walks on pushes it aside once, and then steps on it.
                    if (angle !== undefined) {
                        this.angle[at] = own;
                    }
                    else if (flat[at] < settled) {
                        this.angle[at] = Math.round(Math.atan2(away, column - middleX) * TURN) & 255;
                    }
                    this.set(at, line, value);
                }
            }
        }
    }
    /**
     * Air that runs outwards over the ground lays the grass down, away from a middle.
     * @param from World units from the middle to the inner edge of the ring, @param to and to its outer edge
     * @param inner How flat it lies at the inner edge, 0..1, @param outer and at the outer edge
     * @param swirl Radians by which its tips point aside
     * @param part Only every so many-th row, so that a large place can be shared out among several frames
     */
    spread(x: number, z: number, from: number, to: number, inner: number, outer: number, swirl = 0, part = 0, parts = 1): void {
        const { flat, angle } = this, middleX = x / TEXEL - 0.5, middleZ = z / TEXEL - 0.5, near = from / TEXEL, reach = to / TEXEL, way = 1 / Math.max(0.001, reach - near);
        const top = Math.max(this.top, Math.ceil(middleZ - reach)), bottom = Math.min(this.top + SIZE - 1, middleZ + reach), turn = swirl * TURN;
        for (let row = top; row <= bottom; row++) {
            if ((row % parts + parts) % parts !== part) {
                continue;
            }
            const away = row - middleZ, half = Math.sqrt(Math.max(0, reach * reach - away * away)), line = wrap(row);
            const last = Math.min(this.left + SIZE - 1, middleX + half);
            for (let column = Math.max(this.left, Math.ceil(middleX - half)); column <= last; column++) {
                const aside = column - middleX, far = Math.sqrt(aside * aside + away * away), share = (far - near) * way;
                if (share < 0 || share > 1) {
                    continue;
                }
                const at = line * SIZE + wrap(column), value = Math.round(255 * (inner + (outer - inner) * share));
                if (flat[at] < value) {
                    // What lies flat already below a track stays as it is.
                    if (flat[at] < value * SETTLED || flat[at] < 40) {
                        angle[at] = Math.round(Math.atan2(away, aside) * TURN + turn) & 255;
                    }
                    this.set(at, line, value);
                }
            }
        }
    }
    /**
     * A body that is longer than wide.
     * @param angle Direction of its length, see `Figure.face`
     * @param isDriving Whether the grass lies down along its way, not to all sides
     */
    pressAlong(x: number, z: number, angle: number, halfLength: number, halfWidth: number, strength = 1, isDriving = false): void {
        const way = Math.max(0, halfLength - halfWidth), count = Math.max(1, Math.ceil(way * 2 / Math.max(TEXEL, halfWidth)) + 1);
        for (let i = 0; i < count; i++) {
            const at = count > 1 ? (i / (count - 1) * 2 - 1) * way : 0;
            this.press(x + Math.cos(angle) * at, z - Math.sin(angle) * at, halfWidth, strength, isDriving ? angle : undefined);
        }
    }
    /**
     * The two free channels of the picture: what moving air has done to the water on the ground, see `BlownWater`. The land has no room for a
     * picture more. @param column, row Texels from the origin of the world @param level, film Bytes that count from PRESS_ZERO
     */
    lay(column: number, row: number, level: number, film: number): void {
        const { texels } = this, line = wrap(row), at = (line * SIZE + wrap(column)) * CHANNELS + 2;
        if (texels[at] !== PRESS_ZERO + level || texels[at + 1] !== PRESS_ZERO + film) {
            texels[at] = PRESS_ZERO + level;
            texels[at + 1] = PRESS_ZERO + film;
            this.changed[line] = 1;
        }
    }
    /** A vehicle: belts and wheels lay the grass flat in lanes, below its body it is only bent. @param angle See `Figure.face` */
    roll({ place: { x, z }, scale, model: { def } }: Pressing, angle: number): void {
        const chassis = findChassis(def), aheadX = Math.cos(angle), aheadZ = -Math.sin(angle);
        if (!chassis) {
            // The rotor and the tail of a helicopter do not touch the ground, nor does the body of what walks.
            const { bounds, kind, clips } = def, share = kind === 'aircraft' || clips ? 0.28 : 0.8;
            this.pressAlong(x, z, angle, (bounds[3] - bounds[0]) / 2 * share * scale, Math.min(-bounds[2], bounds[5]) * share * scale, CUSHION);
            return;
        }
        const { lanes } = chassis;
        const inner = Math.min(...lanes.map(({ side, halfWidth }) => Math.abs(side) - halfWidth));
        if (inner > TEXEL / 2) {
            const rear = Math.min(...lanes.map((lane) => lane.rear)), front = Math.max(...lanes.map((lane) => lane.front)), middle = (rear + front) / 2 * scale;
            this.pressAlong(x + aheadX * middle, z + aheadZ * middle, angle, (front - rear) / 2 * scale, inner * scale, BELLY, true);
        }
        for (const { side, rear, front, halfWidth } of lanes) {
            const along = (rear + front) / 2 * scale, aside = side * scale;
            this.pressAlong(x + aheadX * along - aheadZ * aside, z + aheadZ * along + aheadX * aside, angle, (front - rear) / 2 * scale + OVERHANG, halfWidth * scale, 1, true);
        }
    }
    /** How flat something lies at a place, 0..1. */
    flatAt(x: number, z: number): number {
        const column = Math.floor(x / TEXEL), row = Math.floor(z / TEXEL);
        return this.covers(column, row) ? this.flat[wrap(row) * SIZE + wrap(column)] / 255 : 0;
    }
    /** @param dt Seconds */
    update(dt: number): void {
        this.rowsDue += Math.min(1, dt / ROUND) * SIZE;
        const { flat, used, changed, parts } = this;
        for (; this.rowsDue >= 1; this.rowsDue--) {
            const { row } = this;
            this.row = wrap(row + 1);
            if (used[row]) {
                used[row] = 0;
                for (let i = row * SIZE; i < (row + 1) * SIZE; i++) {
                    if (flat[i]) {
                        this.set(i, row, Math.max(0, flat[i] - STEP));
                    }
                }
            }
        }
        this.sinceUpload += dt;
        if (this.sinceUpload >= UPLOAD_EVERY) {
            this.sinceUpload = 0;
            for (let row = 0; row < SIZE; row++) {
                if (changed[row]) {
                    changed[row] = 0;
                    parts.add(row * SIZE * CHANNELS, SIZE * CHANNELS);
                }
            }
        }
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.parts.sendAll();
    }
    dispose(): void {
        this.texture.dispose();
    }
    private set(at: number, row: number, value: number): void {
        const { texels, angle } = this;
        this.flat[at] = value;
        texels[at * CHANNELS] = PRESS_ZERO + Math.round(COS[angle[at]] * value);
        texels[at * CHANNELS + 1] = PRESS_ZERO + Math.round(SIN[angle[at]] * value);
        this.used[row] |= value ? 1 : 0;
        this.changed[row] = 1;
    }
    private covers(column: number, row: number): boolean {
        return column >= this.left && column < this.left + SIZE && row >= this.top && row < this.top + SIZE;
    }
    private clearRow(row: number): void {
        if (this.used[row]) {
            this.used[row] = 0;
            this.changed[row] = 1;
            this.flat.fill(0, row * SIZE, (row + 1) * SIZE);
            this.texels.fill(PRESS_ZERO, row * SIZE * CHANNELS, (row + 1) * SIZE * CHANNELS);
        }
    }
}
