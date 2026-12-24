import * as THREE from "three";
import { Surface, type GroundModel } from "../GroundModel";
import type { TerrainSurface } from "../Terrain";
/** What a surface does to things that fall on it: bounce and friction in shares, weight that holds back what rolls, share of its height that sinks in. */
const SURFACES: Record<Surface, readonly [bounce: number, friction: number, drag: number, give: number]> = {
    [Surface.Soil]: [0.75, 1.05, 0.1, 0.06],
    [Surface.Grass]: [0.7, 1, 0.12, 0.08],
    [Surface.Hard]: [1.15, 1, 0.03, 0],
    [Surface.Rock]: [1.1, 1.1, 0.06, 0],
    [Surface.Sand]: [0.4, 1.3, 0.28, 0.16],
    [Surface.Snow]: [0.4, 0.8, 0.26, 0.3],
    [Surface.Water]: [0.2, 1, 0.3, 0],
};
const slope = { x: 0, y: 0 };
/** The ground as a loose piece feels it at one place: how steep, how hard, how slippery. */
export class Footing {
    /** Upwards out of the ground. */
    readonly normal = new THREE.Vector3(0, 1, 0);
    surface = Surface.Soil;
    /** Shares of what a piece has of its own. */
    bounce = 1;
    friction = 1;
    /** Share of its weight that holds back what rolls. */
    drag = 0;
    /** Share of its height that sinks in. */
    give = 0;
    /** 0 firm .. 1 liquid earth. */
    mud = 0;
    constructor(private readonly ground: GroundModel, private readonly terrain?: Pick<TerrainSurface, "mudAt" | "snowAt">) { }
    /** @param onRoof Flat and hard, whatever is below it */
    read(x: number, z: number, y: number, onRoof = false): this {
        const { ground, terrain, normal } = this;
        slope.x = slope.y = 0;
        this.surface = onRoof ? Surface.Hard : ground.surfaceAt(x, z, y);
        if (!onRoof) {
            ground.slope(x, z, slope);
        }
        normal.set(-slope.x, 1, -slope.y).normalize();
        const [bounce, friction, drag, give] = SURFACES[this.surface];
        const isOpen = !onRoof && this.surface !== Surface.Hard && !!terrain;
        const mud = this.mud = isOpen ? terrain!.mudAt(x, z) : 0, snow = onRoof || !terrain ? 0 : terrain.snowAt(x, z);
        this.bounce = bounce * (1 - 0.75 * mud) * (1 - 0.5 * snow);
        this.friction = friction * (1 + 0.5 * mud) * (1 - 0.25 * snow);
        this.drag = drag + 0.34 * mud + 0.2 * snow;
        this.give = Math.min(0.6, give + 0.36 * mud + 0.26 * snow);
        return this;
    }
}
