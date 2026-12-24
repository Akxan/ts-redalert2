import { Coords } from "@/game/Coords";
import { shade } from "@/engine/gfx/lighting/shade";
import { rampHeights } from "@/game/theater/rampHeights";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { CellStrips } from "./CellStrips";
import * as THREE from "three";
export const MAGIC_OFFSET = 0.05;
/** Camera layer of surfaces that show nothing but shadows. WorldScene leaves it out while shadows are off. */
export const SHADOW_SURFACE_LAYER = 2;
/** After everything that shadows fall on or that hides them. */
export const SHADOW_SURFACE_ORDER = 5;
/**
 * One look-up with a hard edge instead of the five soft and noisy ones of Three.js. It matches the drawn shadows of
 * soldiers and trees, and this shader runs for every pixel of the ground.
 */
const SHADOW_MASK = `
uniform vec4 shade;
float getShadowMask() {
#if NUM_DIR_LIGHT_SHADOWS > 0
    return step( 0.5, texture( directionalShadowMap[ 0 ], vDirectionalShadowCoord[ 0 ].xyz ) );
#else
    return 1.0;
#endif
}`;
/** Shows shadows and nothing else. */
export function createShadowMaterial(): THREE.ShadowMaterial {
    const material = new THREE.ShadowMaterial({ transparent: true, opacity: 0.5 });
    material.onBeforeCompile = (shader) => {
        shader.uniforms.shade = shade;
        shader.fragmentShader = shader.fragmentShader.replace("#include <shadowmask_pars_fragment>", SHADOW_MASK)
            .replace("vec4( color, opacity", "vec4( shade.rgb, shade.a * opacity");
    };
    return material;
}
export class MapSurface {
    private visible: boolean = true;
    private disposables = new CompositeDisposable();
    private map: any;
    private theater: any;
    private camera: THREE.Camera;
    private target?: THREE.Object3D;
    private strips?: CellStrips;
    /** Made when the first ground moves. */
    private cellByTile?: Map<any, number>;
    constructor(map: any, theater: any, camera: THREE.Camera) {
        this.map = map;
        this.theater = theater;
        this.camera = camera;
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.target;
    }
    create3DObject(): void {
        if (!this.target) {
            this.target = this.createObject();
            this.target.name = "map_surface_shadow";
            this.target.visible = this.visible;
        }
    }
    update(): void { }
    setVisible(visible: boolean): void {
        this.visible = visible;
        if (this.target) {
            this.target.visible = visible;
        }
    }
    /** The ground of a tile is somewhere else now. */
    moveTile(tile: any, [near, back, right, front]: readonly number[]): void {
        const cell = (this.cellByTile ??= new Map(this.map.tiles.getAll().map((other: any, i: number) => [other, i]))).get(tile);
        if (cell !== undefined && this.strips) {
            const size = Coords.getWorldTileSize(), x = tile.rx * size, z = tile.ry * size;
            this.strips.moveCell(cell, [x, near + MAGIC_OFFSET, z + size, x + size, front + MAGIC_OFFSET, z + size, x, back + MAGIC_OFFSET, z, x + size, right + MAGIC_OFFSET, z]);
        }
    }
    private createObject(): THREE.Object3D {
        const tiles: any[] = this.map.tiles.getAll();
        const cornersByRamp = rampHeights.map((heights) => this.createRampCorners(heights));
        const positions = new Float32Array(tiles.length * 12);
        tiles.forEach((tile, cell) => {
            const { x, y, z } = Coords.tile3dToWorld(tile.rx, tile.ry, tile.z);
            const local = cornersByRamp[tile.rampType];
            for (let i = 0; i < 12; i += 3) {
                positions[cell * 12 + i] = local[i] + x;
                positions[cell * 12 + i + 1] = local[i + 1] + (y + MAGIC_OFFSET);
                positions[cell * 12 + i + 2] = local[i + 2] + z;
            }
        });
        const material = createShadowMaterial();
        // The shader normalizes the normal. Without one the result is not a number and no shadow is drawn at all.
        (material as THREE.Material & { defaultAttributeValues?: Record<string, number[]> }).defaultAttributeValues = { normal: [0, 1, 0] };
        const strips = new CellStrips(this.camera, material, SHADOW_SURFACE_ORDER, {
            columns: tiles.map((tile) => tile.rx - tile.ry),
            rows: tiles.map((tile) => tile.rx + tile.ry),
            positions,
            triangles: [0, 1, 2, 3, 2, 1],
        });
        for (const { mesh } of strips.strips) {
            mesh.receiveShadow = true;
            mesh.layers.set(SHADOW_SURFACE_LAYER);
        }
        this.strips = strips;
        this.disposables.add(strips, material);
        return strips;
    }
    private createRampCorners(heights: number[]): Float32Array {
        const tileSize = Coords.getWorldTileSize();
        return new Float32Array([
            0, Coords.tileHeightToWorld(heights[0]), tileSize,
            tileSize, Coords.tileHeightToWorld(heights[3]), tileSize,
            0, Coords.tileHeightToWorld(heights[1]), 0,
            tileSize, Coords.tileHeightToWorld(heights[2]), 0,
        ]);
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
