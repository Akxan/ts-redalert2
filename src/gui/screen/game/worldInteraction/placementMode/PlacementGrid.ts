import * as THREE from 'three';
import { Coords } from '@/game/Coords';
import { rampHeights } from '@/game/theater/rampHeights';
import { OverlayUtils } from '@/engine/gfx/OverlayUtils';
import { pointEquals } from '@/util/geometry';
/** Corners of a cell in the order of `rampHeights`. */
const CORNERS = [[0, 1], [0, 0], [1, 0], [1, 1]];
/** Edge of the picture of a cell in texels, and how many of them the border is wide: about a pixel on the screen. */
const BORDER_TEXTURE = 64;
const BORDER = 2;
export class PlacementGrid {
    private target?: THREE.Object3D;
    private tilesObject?: THREE.Object3D;
    private rangeObject?: THREE.Line;
    private readonly tileOverlays = new Map<number, THREE.Mesh>();
    private textureCache?: THREE.Texture;
    private lastRangeCircle?: any;
    constructor(private readonly viewModel: any, private readonly mapTiles: any) { }
    get3DObject(): THREE.Object3D | undefined {
        return this.target;
    }
    create3DObject(): void {
        const object = new THREE.Object3D();
        object.name = 'placement_grid';
        this.target = object;
        this.createTileOverlays();
    }
    update(): void {
        this.refreshRangeCircle();
        if (this.viewModel.visible || !this.tilesObject) {
            const tilesContainer = new THREE.Object3D();
            tilesContainer.visible = true;
            for (const tile of this.viewModel.tiles) {
                const mapTile = this.mapTiles.getByMapCoords(tile.rx, tile.ry);
                if (!mapTile) {
                    throw new Error(`Map tile not found for coords (${tile.rx}, ${tile.ry})`);
                }
                const overlay = this.tileOverlays.get(mapTile.rampType);
                if (!overlay) {
                    throw new Error(`Missing overlay mesh for rampType ${mapTile.rampType}`);
                }
                const mesh = overlay.clone();
                const material = (overlay.material as THREE.MeshBasicMaterial).clone();
                material.color.set(tile.buildable ? (this.viewModel.showBusy ? 0xffff00 : 0x00ff00) : 0xff0000);
                mesh.material = material;
                mesh.position.copy(this.getTilePosition(mapTile));
                tilesContainer.add(mesh);
            }
            const container = this.get3DObject();
            if (!container) {
                throw new Error('Placement grid 3D object was not created');
            }
            this.disposeTilesObject();
            this.tilesObject = tilesContainer;
            container.add(tilesContainer);
        }
        else {
            this.tilesObject.visible = false;
        }
    }
    private refreshRangeCircle(): void {
        if (!(this.viewModel.visible || !this.rangeObject)) {
            if (this.rangeObject) {
                this.rangeObject.visible = false;
            }
            return;
        }
        if (this.rangeObject) {
            this.rangeObject.visible = true;
        }
        const container = this.get3DObject();
        if (!container) {
            throw new Error('Placement grid 3D object was not created');
        }
        const rangeIndicator = this.viewModel.rangeIndicator;
        if (!rangeIndicator) {
            this.disposeRangeObject(container);
            this.lastRangeCircle = undefined;
            return;
        }
        if (!this.lastRangeCircle || rangeIndicator.radius !== this.lastRangeCircle.radius) {
            const rangeObject = OverlayUtils.createGroundCircle(rangeIndicator.radius * Coords.getWorldTileSize(), this.viewModel.rangeIndicatorColor);
            this.disposeRangeObject(container);
            container.add(rangeObject);
            this.rangeObject = rangeObject;
        }
        if (!this.lastRangeCircle || !pointEquals(rangeIndicator.center, this.lastRangeCircle.center)) {
            const tileX = Math.floor(rangeIndicator.center.x);
            const tileY = Math.floor(rangeIndicator.center.y);
            const mapTile = this.mapTiles.getByMapCoords(tileX, tileY);
            if (!mapTile) {
                console.warn(`[PlacementGrid] Map tile not found for coords (${tileX}, ${tileY})`);
                return;
            }
            const position = this.getTilePosition(mapTile);
            position.x += (rangeIndicator.center.x % 1) * Coords.getWorldTileSize();
            position.z += (rangeIndicator.center.y % 1) * Coords.getWorldTileSize();
            this.rangeObject?.position.copy(position);
        }
        this.lastRangeCircle = rangeIndicator;
    }
    private createTileOverlays(): void {
        for (let rampType = 0; rampType < rampHeights.length; rampType++) {
            this.tileOverlays.set(rampType, this.createTileOverlay(rampType));
        }
    }
    /** Lies on the ground of a cell, whatever its slope, so that it fits from every side. */
    private createTileOverlay(rampType: number): THREE.Mesh {
        const size = Coords.getWorldTileSize(), heights = rampHeights[rampType];
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(CORNERS.flatMap(([x, y], i) =>
            [x * size, Coords.tileHeightToWorld(heights[i]), y * size]), 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(CORNERS.flat(), 2));
        // The same diagonal as the ground: from the back corner to the front one.
        geometry.setIndex([1, 0, 3, 1, 3, 2]);
        const material = new THREE.MeshBasicMaterial({
            map: this.getTileOverlayTexture(),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.7,
            depthTest: false,
            depthWrite: false,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.renderOrder = 1000000;
        mesh.frustumCulled = false;
        return mesh;
    }
    private getTilePosition(tile: any): any {
        return Coords.tile3dToWorld(tile.rx, tile.ry, tile.z);
    }
    /** White with a dark border, which every material gives its own colour. */
    private getTileOverlayTexture(): THREE.Texture {
        if (!this.textureCache) {
            const data = new Uint8Array(BORDER_TEXTURE ** 2 * 4).fill(255);
            for (let y = 0; y < BORDER_TEXTURE; y++) {
                for (let x = 0; x < BORDER_TEXTURE; x++) {
                    if (Math.min(x, y, BORDER_TEXTURE - 1 - x, BORDER_TEXTURE - 1 - y) < BORDER) {
                        data.fill(0, (y * BORDER_TEXTURE + x) * 4, (y * BORDER_TEXTURE + x) * 4 + 3);
                    }
                }
            }
            const texture = this.textureCache = new THREE.DataTexture(data, BORDER_TEXTURE, BORDER_TEXTURE);
            texture.magFilter = THREE.LinearFilter;
            texture.minFilter = THREE.LinearFilter;
            texture.needsUpdate = true;
        }
        return this.textureCache;
    }
    private disposeTilesObject(): void {
        const container = this.get3DObject();
        if (this.tilesObject && container) {
            container.remove(this.tilesObject);
            this.tilesObject.traverse((object: THREE.Object3D) => {
                const mesh = object as THREE.Mesh;
                if (mesh.material && 'dispose' in mesh.material) {
                    (mesh.material as THREE.Material).dispose();
                }
            });
        }
        this.tilesObject = undefined;
    }
    private disposeRangeObject(container: THREE.Object3D): void {
        if (!this.rangeObject) {
            return;
        }
        container.remove(this.rangeObject);
        this.rangeObject.geometry.dispose();
        (this.rangeObject.material as THREE.Material).dispose();
        this.rangeObject = undefined;
    }
    dispose(): void {
        this.disposeTilesObject();
        if (this.target) {
            this.disposeRangeObject(this.target);
        }
        this.tileOverlays.forEach((overlay) => {
            overlay.geometry.dispose();
            (overlay.material as THREE.Material).dispose();
        });
        this.tileOverlays.clear();
        this.textureCache?.dispose();
        this.textureCache = undefined;
        this.lastRangeCircle = undefined;
    }
}
