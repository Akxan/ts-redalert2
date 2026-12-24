import * as THREE from 'three';
import { ShroudType } from '@/game/map/MapShroud';
interface Tile {
    rx: number;
    ry: number;
    z: number;
}
/** What the picture reads from the shroud of a player. */
export interface ShroudSource {
    getShroudType(tile: Tile): ShroudType;
    readonly onChange: { subscribe(listener: () => void): void; unsubscribe(listener: () => void): void };
}
/** Real seconds until uncovered ground is fully visible, and the shortest time between two looks at the shroud. */
const FADE = 0.45;
const PAUSE = 0.08;
/** What of the map the player has seen: one byte per cell, 0 = covered. */
export class ShroudPicture {
    readonly texture: THREE.DataTexture;
    private readonly shown: Uint8Array<ArrayBuffer>;
    private readonly goals: Uint8Array;
    private hasChanged = true;
    private isFading = false;
    private age = PAUSE;
    /** @param tiles All tiles of the map */
    constructor(readonly width: number, readonly height: number, private readonly tiles: readonly Tile[], private shroud?: ShroudSource) {
        this.shown = new Uint8Array(width * height);
        this.goals = new Uint8Array(width * height);
        this.texture = new THREE.DataTexture(this.shown, width, height, THREE.RedFormat, THREE.UnsignedByteType);
        this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
        this.texture.unpackAlignment = 1;
        shroud?.onChange.subscribe(this.expire);
        this.read();
        this.shown.set(this.goals);
        this.texture.needsUpdate = true;
    }
    /** @param shroud undefined shows the whole map */
    setShroud(shroud: ShroudSource | undefined): void {
        if (shroud !== this.shroud) {
            this.shroud?.onChange.unsubscribe(this.expire);
            this.shroud = shroud;
            shroud?.onChange.subscribe(this.expire);
            this.hasChanged = true;
        }
    }
    /** Ground has moved up or down: what the player has seen of a cell depends on its height. */
    readonly expire = (): void => {
        this.hasChanged = true;
    };
    /** @param dt Real seconds since the last frame */
    update(dt: number): void {
        this.age += dt;
        if (this.hasChanged && this.age >= PAUSE) {
            this.read();
        }
        if (this.isFading && dt > 0) {
            this.fade(Math.max(1, Math.round(dt / FADE * 255)));
        }
    }
    dispose(): void {
        this.shroud?.onChange.unsubscribe(this.expire);
        this.texture.dispose();
    }
    private read(): void {
        const { shroud, goals, width } = this;
        for (const tile of this.tiles) {
            goals[tile.rx + tile.ry * width] = !shroud || shroud.getShroudType(tile) !== ShroudType.Unexplored ? 255 : 0;
        }
        this.hasChanged = false;
        this.isFading = true;
        this.age = 0;
    }
    private fade(step: number): void {
        const { shown, goals } = this;
        let isFading = false;
        for (let i = 0; i < shown.length; i++) {
            const way = goals[i] - shown[i];
            if (way) {
                shown[i] += Math.max(-step, Math.min(step, way));
                isFading = true;
            }
        }
        this.isFading = isFading;
        if (isFading) {
            this.texture.needsUpdate = true;
        }
    }
}
