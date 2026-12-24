import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../../camera/ViewArea';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import type { ViewUniforms } from '../../pipeline/ViewUniforms';
import type { LiveOreField } from './LiveOreField';
import { PLACES } from './OreField';
import { BOULDER_RADIUS, countOf, layStones, LUMP_RADIUS, STONE_BYTES, STONE_FLOATS, type CellStones, type StoneList } from './stoneLayout';
import { STONE_FRAGMENT_SHADER, STONE_VERTEX_SHADER } from './stoneShader';
import { createStoneGeometry, STONE_SHAPES } from './stoneShapes';
const TILE = 256;
/** World units around the view in which stones are there already, and by which it may move before anybody looks again. */
const MARGIN = 620, STEP = 384;
/** Cells whose stones are laid per frame, but for the first picture and after a jump. */
const LAID_PER_FRAME = 10;
/** Richness above what lies there for which stones are in the lists already, and how much of it may be used up until they are laid anew. */
const ROOM = 0.1, USED = Math.floor(0.05 * 255);
/** Share of a cell that is gone when most of its stones are drawn for nothing. */
const WASTE = 0.3;
/** Places of a cell and those right beside it: all that its stones look at. */
const AROUND = (PLACES + 2) ** 2;
/** Seconds between two looks at cells that get poorer. Until then the shader leaves their stones out. */
const PATIENCE = 1.5;
interface Detail {
    /** Share of the small stones that is drawn from the usual distance: the large ones first, see `countOf`. */
    share: number;
    /** They get more corners when the camera is near. */
    isFine: boolean;
    /** Small stones throw shadows too. */
    castsAll: boolean;
    /** Even from the usual distance. That costs as much as drawing them, and hardly anybody sees it. */
    castsFar: boolean;
}
const DETAILS: Record<QualityProfile['tier'], Detail> = {
    [EffectsQuality.Minimal]: { share: 0.25, isFine: false, castsAll: false, castsFar: false },
    [EffectsQuality.Low]: { share: 0.375, isFine: false, castsAll: false, castsFar: false },
    [EffectsQuality.Medium]: { share: 0.5, isFine: false, castsAll: false, castsFar: false },
    [EffectsQuality.High]: { share: 0.6, isFine: true, castsAll: true, castsFar: false },
    [EffectsQuality.Ultra]: { share: 1, isFine: true, castsAll: true, castsFar: true },
};
/** The usual distance, and how much of the share is left at half of that zoom. Nearer there are fewer cells in view, and more can be seen of each. */
const NEAR = 0.9, FAR_SHARE = 0.5;
/** Zoom from which on the finer shape can be told from the plain one, and how far back the camera has to go until it is plain again. */
const FINE_FROM = 1.45, FINE_UNTIL = 1.3;
/** Steps of the share, so that turning the wheel does not fill the buffers anew in every frame. */
const SHARES = 8;
interface Laid extends CellStones {
    readonly x: number;
    readonly z: number;
    readonly y: number;
    /** What lay around when they were laid, and the sum of it. */
    readonly lies: Uint8Array;
    readonly sum: number;
    /** It has become richer or much poorer since. The stones stay until there are others. */
    isOld: boolean;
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
    set isFine(isFine: boolean) {
        this.mesh.geometry = this.geometries[isFine ? 1 : 0];
    }
    begin(count: number): void {
        this.count = 0;
        if (count > this.room) {
            this.makeRoom(Math.ceil(count * 1.4));
        }
    }
    /** @param share Of the list, from its beginning */
    add(list: StoneList, share: number): void {
        const { count, places, looks } = list, taken = countOf(list, share);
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
    private isNear = false;
    /** The shader for the shadows of small stones has been drawn with. */
    private isShadowReady = false;
    /** Something has to be filled in, at once or after a while. */
    private isDue = true;
    private poorer = 0;
    /** All stones in view have to be there in this frame, whatever it costs. */
    private isAtOnce = true;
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
        this.lumps.mesh.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => { this.isShadowReady ||= material === this.lumps.material.shadow; };
        this.boulders = new Pile(create(BOULDER_RADIUS, { PATTERN: '260.0', BOULDER: '' }), [STONE_SHAPES.boulder]);
        this.group.matrixAutoUpdate = false;
        this.group.add(this.lumps.mesh, this.boulders.mesh);
        ground.onReshape.subscribe(this.handleReshape);
    }
    setQuality({ tier }: QualityProfile): void {
        this.detail = DETAILS[tier];
        this.lumps.mesh.castShadow = this.detail.castsAll;
        this.isDue = true;
        this.isShadowReady = false;
    }
    /**
     * @param area What the camera sees
     * @param zoom Of the camera
     * @param dt Seconds since the last frame
     */
    update(area: ViewArea, zoom: number, dt: number): void {
        this.followField(dt);
        this.throwShadows();
        const { focus, halfWidth, halfHeight, right } = area, { seen } = this;
        const width = Math.ceil(halfWidth / STEP), share = this.shareAt(zoom);
        const way = Math.abs(focus.x - seen.x) + Math.abs(focus.z - seen.y);
        if (way > STEP || width !== seen.z || Math.abs(right.x - seen.w) > 0.05 || share !== this.share) {
            // Nobody may see stones appear one after the other after a jump across the map.
            this.isAtOnce ||= way > STEP + MARGIN;
            seen.set(focus.x, focus.z, width, right.x);
            this.share = share;
            this.isDue = true;
        }
        this.isNear = zoom > (this.isNear ? FINE_UNTIL : FINE_FROM);
        this.lumps.isFine = this.isNear && this.detail.isFine;
        if (this.isDue && halfHeight > 0) {
            this.isDue = !this.fill(area);
        }
    }
    dispose(): void {
        this.ground.onReshape.unsubscribe(this.handleReshape);
        this.group.clear();
        this.lumps.dispose();
        this.boulders.dispose();
    }
    /** A cliff has come down on them, or they were on top of it. The stones at the edge of a cell reach into the next one. */
    private readonly handleReshape = (cells: readonly number[]): void => {
        const { width } = this.ground;
        for (const index of cells) {
            for (const near of [index, index - 1, index + 1, index - width, index + width]) {
                const laid = this.cells.get(near);
                if (laid) {
                    laid.isOld = this.isDue = true;
                }
            }
        }
    };
    /** Once from any distance, or the graphics card would build the shader when the camera comes near. */
    private throwShadows(): void {
        const { castsAll, castsFar } = this.detail;
        this.lumps.mesh.castShadow = castsAll && (castsFar || this.isNear || !this.isShadowReady);
    }
    /** From far away the smallest stones are less than a pixel. */
    private shareAt(zoom: number): number {
        const near = zoom < NEAR ? FAR_SHARE + (1 - FAR_SHARE) * (zoom / NEAR * 2 - 1) : zoom / NEAR;
        return Math.min(SHARES, Math.max(1, Math.round(this.detail.share * near * SHARES))) / SHARES;
    }
    private followField(dt: number): void {
        const { field, cells } = this;
        for (const { rx, ry } of field.takeChanges(this)) {
            const index = rx + ry * this.ground.width, laid = cells.get(index);
            if (laid) {
                this.compare(laid, rx, ry);
            }
            else if (!cells.has(index) && field.mostIn(rx, ry)) {
                cells.set(index, undefined);
                this.isDue = true;
            }
        }
        if (this.poorer) {
            this.poorer = Math.max(0, this.poorer - dt);
            if (!this.poorer) {
                this.clearPoor();
            }
        }
    }
    private compare(laid: Laid, rx: number, ry: number): void {
        const { lies } = laid;
        let sum = 0, hasGrown = false;
        this.field.readAround(rx, ry, around);
        for (let i = 0; i < AROUND; i++) {
            sum += around[i];
            hasGrown ||= around[i] > lies[i] + USED;
        }
        if (hasGrown) {
            laid.isOld = this.isDue = true;
        }
        else if (sum <= laid.sum * (1 - WASTE)) {
            // Nobody sees the difference, so it can wait for others.
            this.poorer ||= PATIENCE;
        }
    }
    private clearPoor(): void {
        const { cells, field, ground: { width } } = this;
        for (const [index, laid] of cells) {
            if (!laid) {
                continue;
            }
            let sum = 0;
            field.readAround(index % width, Math.floor(index / width), around);
            for (let i = 0; i < AROUND; i++) {
                sum += around[i];
            }
            if (!sum) {
                cells.delete(index);
                this.isDue = true;
            }
            else if (sum <= laid.sum * (1 - WASTE)) {
                laid.isOld = this.isDue = true;
            }
        }
    }
    /** @returns Whether all stones in view are there */
    private fill(area: ViewArea): boolean {
        const { cells, ground: { width }, lumps, boulders, share } = this, near: Laid[] = [];
        let budget = this.isAtOnce ? Infinity : LAID_PER_FRAME, isComplete = true, small = 0, large = 0;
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
            if (!laid || laid.isOld) {
                if (budget-- > 0) {
                    laid = this.lay(rx, ry);
                    cells.set(index, laid);
                }
                else {
                    isComplete = false;
                }
            }
            if (!laid) {
                continue;
            }
            near.push(laid);
            small += countOf(laid.lumps, share);
            large += laid.boulders.count;
        }
        this.isAtOnce = false;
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
        const { ground, field } = this, x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE, lies = new Uint8Array(AROUND);
        field.readAround(rx, ry, lies);
        const most = field.carriesStones(rx, ry) ? field.mostIn(rx, ry) + ROOM : 0;
        return {
            x, z, y: ground.mapY(x, z), lies, sum: lies.reduce((sum, value) => sum + value, 0), isOld: false,
            ...layStones(rx, ry, most, (px, pz) => ground.mapY(px, pz), (px, pz) => field.liesAt(px, pz) + ROOM),
        };
    }
}
const around = new Uint8Array(AROUND);
