import * as THREE from 'three';
/** Collects vertices of grids and bodies, and gives them soft normals over the seams between neighbours. */
export class MeshWriter {
    /** The tile that everything belongs to which is added now. */
    tile: [number, number] = [0, 0];
    private readonly positions: number[] = [];
    private readonly seeds: number[] = [];
    private readonly wheres: number[] = [];
    private readonly tiles: number[] = [];
    private readonly slopes: number[] = [];
    private readonly indices: number[] = [];
    /** Vertices at the borders of the grids, which the next grid may share. */
    private readonly borders: number[] = [];
    /** @param isRock Rock has normals and the attributes of its own shader, the turf those of the land */
    constructor(private readonly isRock: boolean) { }
    get count(): number {
        return this.positions.length / 3;
    }
    /** @param way World units along the rock, and up its surface over ledges and faces, for walls */
    addRock(x: number, y: number, z: number, seedX: number, seedZ: number, layer: number, above: number, below: number, code: number, way = 0, up = 0): void {
        this.positions.push(x, y, z);
        this.seeds.push(seedX, seedZ, way, up);
        this.wheres.push(layer, above, below, code);
        this.tiles.push(...this.tile);
    }
    addLand(x: number, y: number, z: number, slopeX: number, slopeZ: number): void {
        this.positions.push(x, y, z);
        this.tiles.push(...this.tile);
        this.slopes.push(slopeX, slopeZ);
    }
    addTriangle(a: number, b: number, c: number): void {
        this.indices.push(a, b, c);
    }
    /**
     * Joins columns of vertices. They stand from left to right as seen from outside, and each runs from below upwards.
     * @param isDown The columns run down instead
     */
    addGrid(first: number, columns: number, rows: number, isDown = !this.isRock): void {
        for (let column = 0; column < columns; column++) {
            for (let row = 0; row < rows; row++) {
                const at = first + column * rows + row;
                if (column === 0 || column === columns - 1) {
                    this.borders.push(at);
                }
                if (column + 1 < columns && row + 1 < rows) {
                    const right = at + rows;
                    isDown ? this.indices.push(at, at + 1, right + 1, at, right + 1, right) : this.indices.push(at, right, right + 1, at, right + 1, at + 1);
                }
            }
        }
    }
    finish(): THREE.BufferGeometry {
        const geometry = new THREE.BufferGeometry(), set = (name: string, list: number[], size: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
        set('position', this.positions, 3);
        set('aTile', this.tiles, 2);
        if (this.isRock) {
            set('aSeed', this.seeds, 4);
            set('aWhere', this.wheres, 4);
            geometry.setAttribute('normal', new THREE.BufferAttribute(this.findNormals(), 3, true));
        }
        else {
            set('aSlope', this.slopes, 2);
        }
        geometry.setIndex(this.indices);
        return geometry;
    }
    private findNormals(): Int8Array {
        const { positions, indices } = this, sums = new Float32Array(positions.length);
        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
            const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
            const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
            const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            for (const at of [a, b, c]) {
                sums[at] += nx;
                sums[at + 1] += ny;
                sums[at + 2] += nz;
            }
        }
        // Neighbours have the same place at their common border.
        const shared = new Map<string, number>();
        for (const pass of [0, 1]) {
            for (const index of this.borders) {
                const at = index * 3, key = `${Math.round(positions[at] * 8)},${Math.round(positions[at + 1] * 8)},${Math.round(positions[at + 2] * 8)}`;
                const met = shared.get(key);
                if (met === undefined) {
                    shared.set(key, at);
                }
                else if (met !== at) {
                    for (let axis = 0; axis < 3; axis++) {
                        pass ? (sums[at + axis] = sums[met + axis]) : (sums[met + axis] += sums[at + axis]);
                    }
                }
            }
        }
        const normals = new Int8Array(positions.length);
        for (let at = 0; at < sums.length; at += 3) {
            const length = Math.hypot(sums[at], sums[at + 1], sums[at + 2]) || 1;
            for (let axis = 0; axis < 3; axis++) {
                normals[at + axis] = Math.round((sums[at + axis] / length) * 127);
            }
        }
        return normals;
    }
}
