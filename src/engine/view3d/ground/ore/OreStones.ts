import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../../camera/ViewArea';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import type { ViewUniforms } from '../../pipeline/ViewUniforms';
import type { PressField } from '../PressField';
import type { LiveOreField } from './LiveOreField';
import { LooseStones, type StoneLook } from './LooseStones';
import { PLACES, type SeenStone } from './OreField';
import { smoothstep } from './oreNoise';
import { BOULDER_RADIUS, countOf, layStones, LUMP_RADIUS, PILE, STONE_BYTES, STONE_FLOATS, STONE_FRAY, type CellStones, type StoneList } from './stoneLayout';
import { PRESSED, PRESSED_FROM, PRESSED_TO, STONE_FRAGMENT_SHADER, STONE_VERTEX_SHADER } from './stoneShader';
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
/** Stones that may be missing at the same time because somebody took them, and the need by which one is never there. */
const MOST_MISSING = 420, NEVER = 255;
/** Seconds between two looks at them, and seconds after which the ground pushes up another one if the field is as rich as before: not all at once. */
const LOOK_AGAIN = 0.25, MISSING_SECONDS = 100, MISSING_SPREAD = 45;
/** Richness above its need at which a stone has come up completely, and the same in bytes. */
const GROWN = 0.07, GROWN_BYTES = Math.ceil(GROWN * 255);
/** Changes per look from which on the whole list goes to the graphics card at once. */
const MANY = 6;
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
    /** Where its small stones begin among all that are drawn, -1 while the cell is out of sight. */
    at: number;
}
/** A stone as it lay in the field. */
export interface TakenStone extends StoneLook {
    /** Its origin in the world, and how it was turned around the upright axis. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly angle: number;
}
/** The gap that it left. */
interface Gap {
    readonly cell: number;
    readonly x: number;
    readonly z: number;
    /** Where it looks up the richness of the field. */
    readonly fromX: number;
    readonly fromZ: number;
    /** Its own need, and what is told to the shader instead. */
    readonly need: number;
    told: number;
    age: number;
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
        this.geometries = shapes.map((shape) => createStoneGeometry(shape));
        this.makeRoom(256);
        this.mesh = createSolidMesh(this.geometries[0], material);
        this.mesh.visible = false;
    }
    get isFine(): boolean {
        return this.mesh.geometry !== this.geometries[0];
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
    /**
     * @param share Of the list, from its beginning
     * @returns The number of its first stone
     */
    add(list: StoneList, share: number): number {
        const { count, places, looks } = list, taken = countOf(list, share), first = this.count;
        if (taken) {
            (this.places.array as Float32Array).set(taken < count ? places.subarray(0, taken * STONE_FLOATS) : places, this.count * STONE_FLOATS);
            (this.looks.array as Uint8Array).set(taken < count ? looks.subarray(0, taken * STONE_BYTES) : looks, this.count * STONE_BYTES);
            this.count += taken;
        }
        return first;
    }
    /** Changes the need of a stone. @param isAlone False if the whole list goes to the graphics card anyway, see `sendLooks` */
    need(stone: number, need: number, isAlone = true): void {
        const { looks } = this, at = stone * STONE_BYTES + 1;
        (looks.array as Uint8Array)[at] = need;
        if (isAlone) {
            looks.addUpdateRange(at, 1);
            looks.needsUpdate = true;
        }
    }
    sendLooks(): void {
        const { looks } = this;
        looks.clearUpdateRanges();
        looks.addUpdateRange(0, this.count * STONE_BYTES);
        looks.needsUpdate = true;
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
    /** Those that somebody has taken out of the field. */
    readonly loose: LooseStones;
    private readonly gaps: Gap[] = [];
    private untilLook = 0;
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
     * @param press What vehicles have pressed down
     */
    constructor(private readonly ground: GroundModel, private readonly field: LiveOreField, lots: THREE.Texture, land: Record<string, THREE.IUniform>, private readonly view: ViewUniforms,
        private readonly press: Pick<PressField, 'texture' | 'flatAt'>) {
        const { uNoise, uLandTones, uPages, uGround } = land, { uClimate, uFrost, uPixel3 } = view;
        const create = (sizes: { least: number; most: number }, defines: Record<string, unknown>) => new SolidMaterial({
            vertex: STONE_VERTEX_SHADER, fragment: STONE_FRAGMENT_SHADER, defines,
            uniforms: { uNoise, uLandTones, uPages, uGround, uClimate, uFrost, uPixel3, uLots: { value: lots }, uPress: { value: press.texture }, uSizes: { value: new THREE.Vector2(sizes.least, sizes.most) } },
        });
        this.lumps = new Pile(create(LUMP_RADIUS, { PATTERN: '150.0' }), [STONE_SHAPES.plain, STONE_SHAPES.fine]);
        this.lumps.mesh.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => { this.isShadowReady ||= material === this.lumps.material.shadow; };
        this.boulders = new Pile(create(BOULDER_RADIUS, { PATTERN: '260.0', BOULDER: '' }), [STONE_SHAPES.boulder]);
        this.loose = new LooseStones(create(LUMP_RADIUS, { PATTERN: '150.0', LOOSE: '' }));
        this.group.matrixAutoUpdate = false;
        ground.onReshape.subscribe(this.handleReshape);
        this.group.add(this.lumps.mesh, this.boulders.mesh, this.loose.mesh);
        field.stones = this;
    }
    setQuality({ tier }: QualityProfile): void {
        this.detail = DETAILS[tier];
        this.lumps.mesh.castShadow = this.loose.mesh.castShadow = this.detail.castsAll;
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
        this.lumps.isFine = this.loose.isFine = this.isNear && this.detail.isFine;
        if (this.isDue && halfHeight > 0) {
            this.isDue = !this.fill(area);
        }
        this.closeGaps(dt);
        this.loose.update();
    }
    dispose(): void {
        this.ground.onReshape.unsubscribe(this.handleReshape);
        if (this.field.stones === this) {
            this.field.stones = undefined;
        }
        this.field.forget(this);
        this.group.clear();
        this.lumps.dispose();
        this.boulders.dispose();
        this.loose.dispose();
    }
    /** What the weather has left on the stones of the field. */
    get cover(): { snow: number; ice: number; wet: number; dust: number } {
        const { uClimate: { value: climate }, uFrost: { value: frost } } = this.view;
        return { snow: climate.x, ice: frost.x, wet: climate.y, dust: frost.y };
    }
    /**
     * Takes a small stone out of the field, of those around a place the one that would disappear next if the field got poorer. It is
     * gone from this picture on, and whoever asked for it goes on with it from the same place: see `loose`.
     * @param reach World units
     * @param isBurst Takes also those of a crater that has just opened: they lay there one moment ago
     */
    take(x: number, z: number, reach: number, isBurst = false): TakenStone | undefined {
        if (this.gaps.length >= MOST_MISSING) {
            return undefined;
        }
        let cell = -1, number = 0, least = Infinity, lies = 0;
        this.search(x, z, reach, (index, _, stone, rich, room) => {
            if (room < least) {
                [cell, number, least, lies] = [index, stone, room, rich];
            }
        }, isBurst);
        return cell < 0 ? undefined : this.loosen(cell, number, lies, least, isBurst);
    }
    /** Hands over the small stones that are seen around a place, one after the other in the same object. */
    forEachStone(x: number, z: number, reach: number, visit: (stone: SeenStone) => void): void {
        const { rings } = this.lumps.isFine ? STONE_SHAPES.fine : STONE_SHAPES.plain, { height } = rings[rings.length - 1];
        this.search(x, z, reach, (_, { places, looks }, number, lies, room) => {
            const at = number * STONE_FLOATS, look = number * STONE_BYTES, { radius, foot } = this.measure(places, looks, number, lies, room);
            seen.x = places[at];
            // As the shader has it, but for the corners that stick out.
            seen.y = places[at + 1] + foot + height * (0.62 + 0.5 * looks[look + 5] / 255) * radius;
            seen.z = places[at + 2];
            seen.size = 2 * radius;
            seen.shine = looks[look + 7] / 255;
            visit(seen);
        });
    }
    /** @param visit Gets the richness at which the stone looks, and how much of that is above its need */
    private search(x: number, z: number, reach: number, visit: (cell: number, stones: StoneList, number: number, lies: number, room: number) => void, isBurst = false): void {
        const { cells, ground, field, share } = this;
        for (let ry = Math.floor((z - reach) / TILE); ry <= Math.floor((z + reach) / TILE); ry++) {
            for (let rx = Math.floor((x - reach) / TILE); rx <= Math.floor((x + reach) / TILE); rx++) {
                const cell = rx + ry * ground.width, laid = cells.get(cell);
                if (!laid || laid.at < 0) {
                    continue;
                }
                const { lumps } = laid, { places, looks } = lumps;
                for (let i = countOf(lumps, share) - 1; i >= 0; i--) {
                    const px = places[i * STONE_FLOATS], pz = places[i * STONE_FLOATS + 2], need = looks[i * STONE_BYTES + 1];
                    if (need === NEVER || (px - x) ** 2 + (pz - z) ** 2 > reach * reach) {
                        continue;
                    }
                    const lies = this.lieAt(lumps, i), room = lies - need / 255 - (isBurst ? 0 : 0.7 * smoothstep(-7, -26, ground.relief?.(px, pz) ?? 0));
                    if (room > 0 && field.builtAt(px, pz) < 0.35) {
                        visit(cell, lumps, i, lies, room);
                    }
                }
            }
        }
    }
    /** How large a stone is, and how high its origin is above the height of the map without craters, as the shader has it. */
    private measure(places: Float32Array, looks: Uint8Array, number: number, lies: number, room: number): typeof measured {
        const x = places[number * STONE_FLOATS], z = places[number * STONE_FLOATS + 2], look = number * STONE_BYTES, grown = smoothstep(0, GROWN, room);
        measured.radius = (LUMP_RADIUS.least + (LUMP_RADIUS.most - LUMP_RADIUS.least) * looks[look] / 255) * (0.55 + 0.45 * grown);
        measured.relief = this.ground.relief?.(x, z) ?? 0;
        measured.above = looks[look + 8] / 255 * lies * PILE * grown - ((1 - grown) * 1.1 + PRESSED * smoothstep(PRESSED_FROM, PRESSED_TO, this.press.flatAt(x, z))) * measured.radius;
        measured.foot = measured.relief + measured.above;
        return measured;
    }
    /** @param room Richness that there is above its need */
    private loosen(cell: number, number: number, lies: number, room: number, isBurst: boolean): TakenStone {
        const laid = this.cells.get(cell)!, { lumps: { places, looks } } = laid, look = number * STONE_BYTES;
        const x = places[number * STONE_FLOATS], z = places[number * STONE_FLOATS + 2], { radius, foot, above } = this.measure(places, looks, number, lies, room);
        const dice = looks.slice(look + 4, look + 8), age = -dice[1] / 255 * MISSING_SPREAD;
        // One that was just coming up again has its gap still, and the need in the list is not its own.
        const open = this.gaps.find((gap) => gap.cell === cell && gap.x === x && gap.z === z);
        if (open) {
            open.told = NEVER;
            open.age = age;
        }
        else {
            this.gaps.push({ cell, x, z, fromX: x + frayOf(looks[look + 2]), fromZ: z + frayOf(looks[look + 3]), need: looks[look + 1], told: NEVER, age });
        }
        looks[look + 1] = NEVER;
        this.lumps.need(laid.at + number, NEVER);
        return { x, y: places[number * STONE_FLOATS + 1] + (isBurst ? above : foot), z, angle: -dice[0] / 255 * Math.PI * 2, radius, dice, foot: above };
    }
    private lieAt({ places, looks }: StoneList, i: number): number {
        const look = i * STONE_BYTES;
        return this.field.liesAt(places[i * STONE_FLOATS] + frayOf(looks[look + 2]), places[i * STONE_FLOATS + 2] + frayOf(looks[look + 3]));
    }
    /** Where the field has become too poor for a stone that is missing it is not missed any more. Elsewhere the ground pushes up another one some time. */
    private closeGaps(dt: number): void {
        const { gaps } = this;
        this.untilLook -= dt;
        if (this.untilLook > 0 || !gaps.length) {
            return;
        }
        this.untilLook = LOOK_AGAIN;
        const isMuch = gaps.length > MANY;
        let hasChanged = false;
        for (let i = gaps.length - 1; i >= 0; i--) {
            const gap = gaps[i], lies = Math.floor(this.field.liesAt(gap.fromX, gap.fromZ) * 255);
            gap.age += LOOK_AGAIN;
            if (lies > gap.need && gap.age < MISSING_SECONDS) {
                continue;
            }
            gap.told = Math.max(gap.need, Math.min(gap.told, lies) - 1);
            if (lies <= gap.need || gap.told < lies - GROWN_BYTES) {
                gap.told = gap.need;
            }
            hasChanged = this.tell(gap, !isMuch) || hasChanged;
            if (gap.told === gap.need) {
                gaps[i] = gaps[gaps.length - 1];
                gaps.pop();
            }
        }
        if (hasChanged && isMuch) {
            this.lumps.sendLooks();
        }
    }
    /** @returns Whether that changes what is drawn */
    private tell({ cell, x, z, told }: Gap, isAlone: boolean): boolean {
        const laid = this.cells.get(cell), number = laid ? findStone(laid.lumps, x, z) : -1;
        if (number < 0) {
            return false;
        }
        laid!.lumps.looks[number * STONE_BYTES + 1] = told;
        if (laid!.at < 0 || number >= countOf(laid!.lumps, this.share)) {
            return false;
        }
        this.lumps.need(laid!.at + number, told, isAlone);
        return true;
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
                if (known) {
                    known.at = -1;
                }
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
            laid.at = lumps.add(laid.lumps, share);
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
        const laid = {
            x, z, y: ground.mapY(x, z), lies, sum: lies.reduce((sum, value) => sum + value, 0), isOld: false, at: -1,
            ...layStones(rx, ry, most, (px, pz) => ground.mapY(px, pz), (px, pz) => field.liesAt(px, pz) + ROOM),
        };
        for (const { cell, x: stoneX, z: stoneZ, told } of this.gaps) {
            const number = cell === rx + ry * ground.width ? findStone(laid.lumps, stoneX, stoneZ) : -1;
            if (number >= 0) {
                laid.lumps.looks[number * STONE_BYTES + 1] = told;
            }
        }
        return laid;
    }
}
const around = new Uint8Array(AROUND);
const seen: SeenStone = { x: 0, y: 0, z: 0, size: 0, shine: 0, look: 0 };
/** Relief: craters. Above: origin above the ground that is seen there. Foot: both. */
const measured = { radius: 0, relief: 0, above: 0, foot: 0 };
/** World units by which the fray moves the place at which a stone looks up the field. */
function frayOf(byte: number): number {
    return (byte / 255 - 0.5) * STONE_FRAY;
}
function findStone({ count, places }: StoneList, x: number, z: number): number {
    for (let i = 0; i < count; i++) {
        if (places[i * STONE_FLOATS] === x && places[i * STONE_FLOATS + 2] === z) {
            return i;
        }
    }
    return -1;
}
