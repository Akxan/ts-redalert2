import * as THREE from "three";
import { Coords } from "@/game/Coords";
/** Tiles along an edge. A power of two, it repeats beyond that. */
export const FIELD_SIZE = 128;
const STEP_SECONDS = 1 / 15;
const MAX_BLASTS = 24;
/** Seconds a blast needs to push the fog aside. */
const BLAST_SECONDS = 0.35;
interface Blast {
    x: number;
    z: number;
    radius: number;
    age: number;
}
/**
 * Where fog and dust are thin: blown away by explosions and stirred up by whatever moves.
 * One texel per tile, fastened to the air, so that a hole drifts along with the fog around it.
 */
export class FogField {
    readonly texture: THREE.DataTexture;
    /** How far the air has moved, in tiles. */
    readonly shift = new THREE.Vector2();
    private levels = new Float32Array(FIELD_SIZE * FIELD_SIZE);
    private bytes = new Uint8Array(FIELD_SIZE * FIELD_SIZE);
    private blasts: Blast[] = [];
    private clock = 0;
    private isEmpty = true;
    constructor() {
        this.texture = new THREE.DataTexture(this.bytes, FIELD_SIZE, FIELD_SIZE, THREE.RedFormat, THREE.UnsignedByteType);
        this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.generateMipmaps = false;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.texture.needsUpdate = true;
    }
    /** 0 = dense, 1 = gone. */
    levelAt(x: number, z: number): number {
        return this.levels[this.indexAt(Math.floor(this.toField(x, this.shift.x)), Math.floor(this.toField(z, this.shift.y)))];
    }
    /** An explosion pushes the fog aside. It closes again from the edges. */
    blow(x: number, z: number, radius: number): void {
        if (this.blasts.length >= MAX_BLASTS) {
            this.blasts.shift();
        }
        this.blasts.push({ x: this.toField(x, this.shift.x), z: this.toField(z, this.shift.y), radius: radius / Coords.LEPTONS_PER_TILE, age: 0 });
    }
    /** Something stands or moves here. To be called in every step for as long as it does. */
    stir(x: number, z: number, radius: number, strength: number): void {
        this.press(this.toField(x, this.shift.x), this.toField(z, this.shift.y), radius / Coords.LEPTONS_PER_TILE, strength);
    }
    /**
     * @param closing How much of the hole closes per second
     * @param driftX World units the air has moved since the last time
     * @returns True if a step was made and `stir` should be called
     */
    update(seconds: number, closing: number, driftX: number, driftZ: number): boolean {
        this.shift.x = (this.shift.x + driftX / Coords.LEPTONS_PER_TILE) % FIELD_SIZE;
        this.shift.y = (this.shift.y + driftZ / Coords.LEPTONS_PER_TILE) % FIELD_SIZE;
        this.clock += seconds;
        if (this.clock < STEP_SECONDS) {
            return false;
        }
        const elapsed = this.clock;
        this.clock = 0;
        this.close(elapsed * closing);
        for (const blast of this.blasts) {
            blast.age += elapsed;
            const rest = 1 - Math.min(1, blast.age / BLAST_SECONDS);
            this.press(blast.x, blast.z, blast.radius * (1 - rest * rest), 1);
        }
        this.blasts = this.blasts.filter(({ age }) => age < BLAST_SECONDS);
        return true;
    }
    dispose(): void {
        this.texture.dispose();
    }
    private close(amount: number): void {
        if (this.isEmpty) {
            return;
        }
        const { levels, bytes } = this;
        let highest = 0;
        for (let i = 0; i < levels.length; i++) {
            const level = levels[i] > amount ? levels[i] - amount : 0;
            levels[i] = level;
            bytes[i] = level * 255;
            highest = Math.max(highest, level);
        }
        this.isEmpty = highest === 0;
        this.texture.needsUpdate = true;
    }
    /** Lowers the fog in the shape of a bowl. */
    private press(x: number, z: number, radius: number, strength: number): void {
        const reach = Math.min(FIELD_SIZE / 2, radius);
        for (let row = Math.ceil(z - reach - 0.5); row <= z + reach - 0.5; row++) {
            for (let column = Math.ceil(x - reach - 0.5); column <= x + reach - 0.5; column++) {
                const away = Math.hypot(column + 0.5 - x, row + 0.5 - z) / radius;
                const level = strength * (1 - away * away);
                const index = this.indexAt(column, row);
                if (level > this.levels[index]) {
                    this.levels[index] = level;
                    this.bytes[index] = level * 255;
                    this.isEmpty = false;
                    this.texture.needsUpdate = true;
                }
            }
        }
    }
    private toField(value: number, shift: number): number {
        return value / Coords.LEPTONS_PER_TILE - shift;
    }
    private indexAt(column: number, row: number): number {
        return (column & (FIELD_SIZE - 1)) + (row & (FIELD_SIZE - 1)) * FIELD_SIZE;
    }
}
