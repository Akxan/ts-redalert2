import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../../camera/ViewArea';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import type { ViewUniforms } from '../../pipeline/ViewUniforms';
import type { LiveOreField } from './LiveOreField';
import { BOULDER_RADIUS, layStones, LUMP_RADIUS, STONE_BYTES, STONE_FLOATS, type CellStones, type StoneList } from './stoneLayout';
import { STONE_FRAGMENT_SHADER, STONE_VERTEX_SHADER } from './stoneShader';
import { createStoneGeometry, STONE_SHAPES } from './stoneShapes';
const TILE = 256;
/** World units around the view in which stones are there already, and by which it may move before anybody looks again. */
const MARGIN = 620, STEP = 384;
/** Cells whose stones are laid per frame, but for the first picture. */
const LAID_PER_FRAME = 10;
/** Richness that a cell may gain before its stones are laid anew, and how close to the limit that happens. */
const ROOM = 0.3, TIGHT = 0.04;
/** The same for one that has lost so much that most of its stones are drawn for nothing. */
const WASTE = 0.62;
/** Seconds between two looks at cells that get poorer. Until then the shader leaves their stones out. */
const PATIENCE = 1.5;
interface Detail {
    /** Share of the small stones that is drawn. */
    share: number;
    isFine: boolean;
    /** Small stones throw shadows too. */
    castsAll: boolean;
}
const DETAILS: Record<QualityProfile['tier'], Detail> = {
    [EffectsQuality.Minimal]: { share: 0.6, isFine: false, castsAll: false },
    [EffectsQuality.Low]: { share: 0.7, isFine: false, castsAll: false },
    [EffectsQuality.Medium]: { share: 0.9, isFine: false, castsAll: false },
    [EffectsQuality.High]: { share: 1, isFine: true, castsAll: true },
    [EffectsQuality.Ultra]: { share: 1, isFine: true, castsAll: true },
};
/** Zoom from which on every small stone is drawn, and the share at half of it. */
const NEAR = 0.9, FAR_SHARE = 0.6;
/** Steps of the share, so that turning the wheel does not fill the buffers anew in every frame. */
const SHARES = 8;
interface Laid extends CellStones {
    readonly x: number;
    readonly z: number;
    readonly y: number;
    /** Up to this richness all stones are in the lists. */
    readonly most: number;
}
/** One draw call: a shape, and a list of places that is filled anew when the view has moved or the field has changed. */
class Pile {
    readonly mesh: THREE.Mesh;
    private readonly geometries: THREE.InstancedBufferGeometry[];
    private places!: THREE.InstancedBufferAttribute;
    private looks!: THREE.InstancedInterleavedBuffer;
    private room = 0;
    private count = 0;
    constructor(readonly material: SolidMaterial, shapes: readonly Parameters<typeof createStoneGeometry>[0][]) {
        this.geometries = shapes.map(createStoneGeometry);
        this.makeRoom(256);
        this.mesh = createSolidMesh(this.geometries[0], material);
        this.mesh.visible = false;
    }
    set shape(index: number) {
        this.mesh.geometry = this.geometries[index];
    }
    begin(count: number): void {
        this.count = 0;
        if (count > this.room) {
            this.makeRoom(Math.ceil(count * 1.4));
        }
    }
    /** @param share Of the list, from its beginning */
    add({ count, places, looks }: StoneList, share: number): void {
        const taken = Math.ceil(count * share);
        if (taken) {
            (this.places.array as Float32Array).set(taken < count ? places.subarray(0, taken * STONE_FLOATS) : places, this.count * STONE_FLOATS);
            (this.looks.array as Uint8Array).set(taken < count ? looks.subarray(0, taken * STONE_BYTES) : looks, this.count * STONE_BYTES);
            this.count += taken;
        }
    }
    end(): void {
        const { places, looks, count, mesh } = this;
        mesh.visible = count > 0;
        if (!count) {
            return;
        }
        this.geometries.forEach((geometry) => geometry.instanceCount = count);
        for (const [buffer, size] of [[places, STONE_FLOATS], [looks, STONE_BYTES]] as const) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * size);
            buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.geometries.forEach((geometry) => geometry.dispose());
        this.material.dispose();
    }
    private makeRoom(count: number): void {
        this.room = count;
        this.places = new THREE.InstancedBufferAttribute(new Float32Array(count * STONE_FLOATS), STONE_FLOATS);
        this.looks = new THREE.InstancedInterleavedBuffer(new Uint8Array(count * STONE_BYTES), STONE_BYTES);
        this.places.setUsage(THREE.DynamicDrawUsage);
        this.looks.setUsage(THREE.DynamicDrawUsage);
        for (const geometry of this.geometries) {
            // The old buffers go with what three.js knows about the geometry.
            geometry.dispose();
            geometry.setAttribute('aPlace', this.places);
            ['aLook', 'aDice', 'aMore'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.looks, 4, i * 4, true)));
        }
    }
}
/**
 * The golden stones of the map: lumps that lie in heaps along the lodes, and boulders where it is richest. They are laid out once
 * per cell, whether they are there is up to the shader, and nothing at all happens while the view and the field stay as they are.
 */
export class OreStones {
    /** Belongs into the scene of the solid things. */
    readonly group = new THREE.Group();
    private readonly lumps: Pile;
    private readonly boulders: Pile;
    private readonly cells = new Map<number, Laid | undefined>();
    private detail = DETAILS[EffectsQuality.Medium];
    private readonly seen = new THREE.Vector4(NaN);
    private readonly middle = new THREE.Vector3();
    private share = 1;
    /** Something has to be filled in, at once or after a while. */
    private isDue = true;
    private poorer = 0;
    private isFirst = true;
    /**
     * @param lots Picture of the field, see `LotPicture`
     * @param land Uniforms of the painter of the land: noise, tones, craters
     */
    constructor(private readonly ground: GroundModel, private readonly field: LiveOreField, lots: THREE.Texture, land: Record<string, THREE.IUniform>, view: ViewUniforms) {
        const { uNoise, uLandTones, uPages, uGround } = land, { uClimate, uFrost, uPixel3 } = view;
        const create = (sizes: { least: number; most: number }, defines: Record<string, unknown>) => new SolidMaterial({
            vertex: STONE_VERTEX_SHADER, fragment: STONE_FRAGMENT_SHADER, defines,
            uniforms: { uNoise, uLandTones, uPages, uGround, uClimate, uFrost, uPixel3, uLots: { value: lots }, uSizes: { value: new THREE.Vector2(sizes.least, sizes.most) } },
        });
        this.lumps = new Pile(create(LUMP_RADIUS, { PATTERN: '150.0' }), [STONE_SHAPES.plain, STONE_SHAPES.fine]);
        this.boulders = new Pile(create(BOULDER_RADIUS, { PATTERN: '260.0', BOULDER: '' }), [STONE_SHAPES.boulder]);
        this.group.matrixAutoUpdate = false;
        this.group.add(this.lumps.mesh, this.boulders.mesh);
    }
    setQuality({ tier }: QualityProfile): void {
        const detail = this.detail = DETAILS[tier];
        this.lumps.shape = detail.isFine ? 1 : 0;
        this.lumps.mesh.castShadow = detail.castsAll;
        this.isDue = true;
    }
    /**
     * @param area What the camera sees
     * @param zoom Of the camera
     * @param dt Seconds since the last frame
     */
    update(area: ViewArea, zoom: number, dt: number): void {
        this.followField(dt);
        const { focus, halfWidth, halfHeight, right } = area, { seen } = this;
        const width = Math.ceil(halfWidth / STEP), share = this.shareAt(zoom);
        const hasMoved = Math.abs(focus.x - seen.x) + Math.abs(focus.z - seen.y) > STEP || width !== seen.z || Math.abs(right.x - seen.w) > 0.05 || share !== this.share;
        if (hasMoved) {
            seen.set(focus.x, focus.z, width, right.x);
            this.share = share;
            this.isDue = true;
        }
        if (this.isDue && halfHeight > 0) {
            this.isDue = !this.fill(area);
        }
    }
    dispose(): void {
        this.group.clear();
        this.lumps.dispose();
        this.boulders.dispose();
    }
    /** From far away the smallest stones are less than a pixel. */
    private shareAt(zoom: number): number {
        const near = Math.min(1, FAR_SHARE + (1 - FAR_SHARE) * (zoom / NEAR * 2 - 1));
        return Math.max(1, Math.round(this.detail.share * near * SHARES)) / SHARES;
    }
    private followField(dt: number): void {
        const { field, cells } = this;
        for (const { rx, ry } of field.takeChanges(this)) {
            const index = rx + ry * this.ground.width, laid = cells.get(index), most = field.mostIn(rx, ry);
            if (most && (laid ? laid.most < 1 && most > laid.most - TIGHT : !cells.has(index))) {
                cells.set(index, undefined);
                this.isDue = true;
            }
            else if (laid && most < laid.most - WASTE || !most && cells.has(index)) {
                // Nobody sees the difference, so it can wait for others.
                this.poorer ||= PATIENCE;
            }
        }
        if (this.poorer) {
            this.poorer = Math.max(0, this.poorer - dt);
            if (!this.poorer) {
                this.clearPoor();
            }
        }
    }
    private clearPoor(): void {
        for (const [index, laid] of this.cells) {
            const most = laid ? this.field.mostIn(index % this.ground.width, Math.floor(index / this.ground.width)) : 1;
            if (!most) {
                this.cells.delete(index);
                this.isDue = true;
            }
            else if (laid && most < laid.most - WASTE) {
                this.cells.set(index, undefined);
                this.isDue = true;
            }
        }
    }
    /** @returns Whether all stones in view are there */
    private fill(area: ViewArea): boolean {
        const { cells, ground: { width }, lumps, boulders, share } = this, near: Laid[] = [];
        let budget = this.isFirst ? Infinity : LAID_PER_FRAME, isComplete = true, small = 0, large = 0;
        for (const [index, known] of cells) {
            const rx = index % width, ry = Math.floor(index / width);
            this.middle.set((rx + 0.5) * TILE, known?.y ?? 0, (ry + 0.5) * TILE);
            if (!known) {
                this.middle.y = this.ground.mapY(this.middle.x, this.middle.z);
            }
            if (!area.isNear(this.middle, MARGIN)) {
                continue;
            }
            let laid = known;
            if (!laid) {
                if (budget-- <= 0) {
                    isComplete = false;
                    continue;
                }
                laid = this.lay(rx, ry);
                cells.set(index, laid);
            }
            near.push(laid);
            small += Math.ceil(laid.lumps.count * share);
            large += laid.boulders.count;
        }
        this.isFirst = false;
        lumps.begin(small);
        boulders.begin(large);
        for (const laid of near) {
            lumps.add(laid.lumps, share);
            boulders.add(laid.boulders, 1);
        }
        lumps.end();
        boulders.end();
        return isComplete;
    }
    private lay(rx: number, ry: number): Laid {
        const { ground, field } = this, x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE, most = Math.min(1, field.mostIn(rx, ry) + ROOM);
        return { x, z, y: ground.mapY(x, z), most, ...layStones(rx, ry, most, (px, pz) => ground.mapY(px, pz)) };
    }
}
