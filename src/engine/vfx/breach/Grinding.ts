import { TerrainType } from '../../type/TerrainType';
import type { Heavy, SolidPlace, SolidSize } from '../core/BodyPool';
import type { RockScene } from './RockScene';
const TILE = 256;
/** Seconds between two noises of all units together, for a tank and for a soldier. */
const TANK_GAP = 0.55, STEP_GAP = 0.8;
/** Of a tank, where 1 is a soldier. */
const TANK = 45;
/** World units per second below which nothing under a unit moves. */
const SLOW = 25;
/** How much less the finer gravel says than coarse rubble. */
const GRAVEL = 0.6;
/** Units that drive or walk over broken rock grind it: its stones move and crack under them. */
export class Grinding implements Heavy {
    private wait = 0;
    /** Of all that moved on stones since the last frame, picked by how loud they are. */
    private total = 0;
    private x = 0;
    private y = 0;
    private z = 0;
    private size = 0;
    constructor(private readonly scene: RockScene) { }
    meet({ x, y, z, vx, vz }: SolidPlace, _size: SolidSize, mass: number): void {
        if (this.wait > 0 || vx * vx + vz * vz < SLOW * SLOW) {
            return;
        }
        const { ctx: { source: { map }, random } } = this.scene, ground = map.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE))?.terrainType;
        if ((ground !== TerrainType.Rubble && ground !== TerrainType.Gravel) || !this.scene.isRevealed(x, z)) {
            return;
        }
        const size = Math.sqrt(Math.min(1, mass / TANK)) * (ground === TerrainType.Gravel ? GRAVEL : 1);
        this.total += size;
        if (random.next() * this.total < size) {
            this.x = x;
            this.y = y;
            this.z = z;
            this.size = size;
        }
    }
    update(dt: number): void {
        this.wait -= dt;
        if (this.total) {
            const { scene, size } = this;
            scene.note('grind', this.x, this.y, this.z, size);
            this.wait = (STEP_GAP + (TANK_GAP - STEP_GAP) * size) * scene.ctx.random.range(0.8, 1.3);
            this.total = 0;
        }
    }
}
