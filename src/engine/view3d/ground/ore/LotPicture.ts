import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { TextureParts } from '@/engine/gfx/TextureParts';
import { Coords } from '@/game/Coords';
import type { LiveOreField } from './LiveOreField';
import { PLACE_BYTES, PLACES } from './OreField';
const TILE = Coords.LEPTONS_PER_TILE;
/** Middle of a cell in places. */
const MIDDLE = PLACES / 2;
/**
 * What the ground carries, four numbers per place in one texture, because the shader of the land has no unit left for another one:
 * where buildings stand and low bridges begin (nothing grows through their floors), gold, gems, worn earth.
 */
export class LotPicture {
    readonly texture: THREE.DataTexture;
    private readonly parts: TextureParts;
    private readonly cells: Uint8Array;
    private version = -1;
    constructor(private readonly ground: GroundModel, private readonly field: LiveOreField) {
        this.cells = new Uint8Array(ground.width * ground.height);
        // What another picture has left there may have been torn down since.
        for (let i = 0; i < field.places.length; i += PLACE_BYTES) {
            field.places[i] = 0;
        }
        this.texture = new THREE.DataTexture(field.places, field.wide, field.high, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
        this.parts = new TextureParts(this.texture);
        this.update();
    }
    update(): void {
        const { ground, field, parts } = this;
        if (ground.version !== this.version) {
            this.version = ground.version;
            this.readBuildings();
        }
        field.takeRows((row, first, last) => parts.add((first + row * field.wide) * PLACE_BYTES, (last - first + 1) * PLACE_BYTES));
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.parts.sendAll();
    }
    dispose(): void {
        this.texture.dispose();
    }
    private readBuildings(): void {
        const { ground, cells } = this, changed: number[] = [];
        for (let ry = 0, i = 0; ry < ground.height; ry++) {
            for (let rx = 0; rx < ground.width; rx++, i++) {
                const x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE;
                // On the deck of a low bridge the ground below it counts as hard.
                const isBridge = ground.surfaceAt(x, z, ground.mapY(x, z)) !== ground.surfaceOf(i);
                const built = ground.hasRoof(x, z) || isBridge ? 255 : 0;
                if (built !== cells[i]) {
                    cells[i] = built;
                    changed.push(i);
                }
            }
        }
        for (const i of changed) {
            this.spread(i % ground.width, Math.floor(i / ground.width));
        }
    }
    /** From the middle of a cell to that of the next one it goes in a straight line, as if there was one number per cell. */
    private spread(rx: number, ry: number): void {
        const { field } = this, { wide, high, places } = field;
        const left = Math.max(0, (rx - 1) * PLACES + MIDDLE), right = Math.min(wide, (rx + 1) * PLACES + MIDDLE);
        for (let row = Math.max(0, (ry - 1) * PLACES + MIDDLE); row < Math.min(high, (ry + 1) * PLACES + MIDDLE); row++) {
            for (let column = left; column < right; column++) {
                places[(column + row * wide) * PLACE_BYTES] = Math.round(this.between((column + 0.5) / PLACES - 0.5, (row + 0.5) / PLACES - 0.5));
            }
            this.parts.add((left + row * wide) * PLACE_BYTES, (right - left) * PLACE_BYTES);
        }
    }
    private between(x: number, y: number): number {
        const { cells, ground: { width, height } } = this;
        const left = Math.floor(x), top = Math.floor(y), a = x - left, b = y - top;
        const at = (rx: number, ry: number) => cells[Math.min(width - 1, Math.max(0, rx)) + Math.min(height - 1, Math.max(0, ry)) * width];
        return (at(left, top) * (1 - a) + at(left + 1, top) * a) * (1 - b) + (at(left, top + 1) * (1 - a) + at(left + 1, top + 1) * a) * b;
    }
}
