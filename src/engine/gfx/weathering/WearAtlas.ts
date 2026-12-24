import * as THREE from "three";
import { TextureParts } from "@/engine/gfx/TextureParts";
import { BYTES_PER_PLACE } from "./wearFormat";
/** Maps stand on shelves of this width. Wider ones find no place. */
const SHELF_WIDTH = 512;
/** Maps whose height differs by less share a shelf. */
const SHELF_STEP = 8;
interface Shelf {
    readonly left: number;
    readonly y: number;
    readonly height: number;
    x: number;
}
/** Draws a map to `left`, `top` of a texture that is `targetWidth` places wide, in steps that fit into a frame. */
export type DrawMap = (target: Uint8Array, targetWidth: number, left: number, top: number) => Generator<void>;
export interface WearPlace {
    readonly x: number;
    readonly y: number;
}
/** A finished map: `first` is the byte where it starts, the next row is `stride` bytes on. */
export interface FinishedMap {
    readonly data: Uint8Array;
    readonly first: number;
    readonly stride: number;
}
interface Job {
    readonly place: WearPlace;
    readonly width: number;
    readonly height: number;
    readonly draw: DrawMap;
}
/**
 * One texture with the wear maps of all pictures and models that are in use. They get their place at once, the map
 * itself is drawn in the background and stays empty until then: the object looks new.
 */
export class WearAtlas {
    readonly texture: { value: THREE.DataTexture };
    private parts!: TextureParts;
    private places = new WeakMap<object, WearPlace>();
    private shelves: Shelf[] = [];
    /** Height of the shelves in every column. */
    private columns: number[] = [];
    private jobs: Job[] = [];
    private finished = new WeakSet<WearPlace>();
    private running?: { job: Job; steps: Generator<void> };
    constructor(private readonly size: number) {
        this.texture = { value: createTexture(new Uint8Array(BYTES_PER_PLACE), 1, 1) };
        this.clear();
    }
    /**
     * @param owner Asking again for the same one returns the same place.
     * @returns `undefined` when there is no room left.
     */
    place(owner: object, width: number, height: number, draw: DrawMap): WearPlace | undefined {
        let place = this.places.get(owner);
        if (!place) {
            place = this.reserve(width, height);
            if (place) {
                this.places.set(owner, place);
                this.jobs.push({ place, width, height, draw });
            }
        }
        return place;
    }
    /** `undefined` for owners without a place, and as long as their map is not drawn. */
    find(owner: object): FinishedMap | undefined {
        const place = this.places.get(owner);
        return place && this.finished.has(place) ? {
            data: this.getTexture().image.data as Uint8Array, first: (place.y * this.size + place.x) * BYTES_PER_PLACE, stride: this.size * BYTES_PER_PLACE,
        } : undefined;
    }
    get isBusy(): boolean {
        return this.jobs.length > 0 || Boolean(this.running);
    }
    /** Goes on drawing for some milliseconds. */
    work(milliseconds: number): void {
        const end = performance.now() + milliseconds;
        while (this.isBusy && performance.now() < end) {
            this.step();
        }
    }
    clear(): void {
        this.places = new WeakMap();
        this.shelves = [];
        this.columns = new Array(Math.floor(this.size / SHELF_WIDTH)).fill(0);
        this.jobs = [];
        this.running = undefined;
        this.replaceTexture(createTexture(new Uint8Array(BYTES_PER_PLACE), 1, 1));
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.parts.sendAll();
    }
    private step(): void {
        if (!this.running) {
            const job = this.jobs.shift()!, target = this.getTexture().image.data as Uint8Array;
            this.running = { job, steps: job.draw(target, this.size, job.place.x, job.place.y) };
        }
        const { job: { place, width, height }, steps } = this.running;
        if (steps.next().done) {
            this.running = undefined;
            this.finished.add(place);
            for (let row = place.y; row < place.y + height; row++) {
                this.parts.add((row * this.size + place.x) * BYTES_PER_PLACE, width * BYTES_PER_PLACE);
            }
        }
    }
    /** Half of the memory is taken when the first map is drawn, all of it when there is no more room. */
    private getTexture(): THREE.DataTexture {
        const { data, height } = this.texture.value.image, needed = Math.max(...this.columns) > this.size / 2 ? this.size : this.size / 2;
        if (height < needed && !this.running) {
            const rows = new Uint8Array(this.size * needed * BYTES_PER_PLACE);
            rows.set(data as Uint8Array);
            this.replaceTexture(createTexture(rows, this.size, needed));
        }
        return this.texture.value;
    }
    private replaceTexture(texture: THREE.DataTexture): void {
        this.texture.value.dispose();
        this.texture.value = texture;
        this.parts = new TextureParts(texture);
    }
    private reserve(width: number, height: number): WearPlace | undefined {
        if (width > SHELF_WIDTH) {
            return undefined;
        }
        const wanted = Math.ceil(height / SHELF_STEP) * SHELF_STEP;
        const hasRoom = (shelf: Shelf) => shelf.x + width <= shelf.left + SHELF_WIDTH;
        let shelf = this.shelves.find((candidate) => candidate.height === wanted && hasRoom(candidate));
        if (!shelf) {
            const lowest = this.columns.indexOf(Math.min(...this.columns));
            if (this.columns[lowest] + wanted <= this.size) {
                const left = lowest * SHELF_WIDTH;
                shelf = { left, x: left, y: this.columns[lowest], height: wanted };
                this.shelves.push(shelf);
                this.columns[lowest] += wanted;
            }
        }
        shelf ??= this.shelves.find((candidate) => candidate.height >= wanted && hasRoom(candidate));
        if (!shelf) {
            return undefined;
        }
        const place = { x: shelf.x, y: shelf.y };
        shelf.x += width;
        return place;
    }
}
function createTexture(data: Uint8Array, width: number, height: number): THREE.DataTexture {
    const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.NoColorSpace;
    return texture;
}
