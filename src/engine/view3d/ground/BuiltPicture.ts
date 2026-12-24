import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { Coords } from '@/game/Coords';
const TILE = Coords.LEPTONS_PER_TILE;
/** Where buildings stand and low bridges begin, one byte per cell. Nothing grows through their floors. */
export class BuiltPicture {
    readonly texture: THREE.DataTexture;
    private readonly cells: Uint8Array<ArrayBuffer>;
    private version = -1;
    constructor(private readonly ground: GroundModel) {
        const { width, height } = ground;
        this.cells = new Uint8Array(width * height);
        this.texture = new THREE.DataTexture(this.cells, width, height, THREE.RedFormat, THREE.UnsignedByteType);
        this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
        this.texture.unpackAlignment = 1;
        this.update();
    }
    update(): void {
        const { ground, cells } = this;
        if (ground.version !== this.version) {
            this.version = ground.version;
            for (let ry = 0, i = 0; ry < ground.height; ry++) {
                for (let rx = 0; rx < ground.width; rx++, i++) {
                    const x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE;
                    // On the deck of a low bridge the ground below it counts as hard.
                    const isBridge = ground.surfaceAt(x, z, ground.mapY(x, z)) !== ground.surfaceOf(i);
                    cells[i] = ground.hasRoof(x, z) || isBridge ? 255 : 0;
                }
            }
            this.texture.needsUpdate = true;
        }
    }
    dispose(): void {
        this.texture.dispose();
    }
}
