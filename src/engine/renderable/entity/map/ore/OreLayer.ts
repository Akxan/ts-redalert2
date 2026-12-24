import type { ShpFile } from "@/data/ShpFile";
import type { Palette } from "@/data/Palette";
import { SlotUploads } from "@/engine/gfx/batch/SlotUploads";
import { PaletteBasicMaterial } from "@/engine/gfx/material/PaletteBasicMaterial";
import { SnowHold } from "@/engine/gfx/material/snowCover";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { NOWHERE } from "@/engine/gfx/weathering/picturePlace";
import { ShpTextureAtlas } from "@/engine/renderable/builder/ShpTextureAtlas";
import { Surface, type GroundModel } from "@/engine/vfx/core/GroundModel";
import { viewFrame } from "@/engine/vfx/core/ViewFrame";
import type { LiveOreField } from "@/engine/view3d/ground/ore/LiveOreField";
import { kindShownAt } from "@/engine/vfx/terrain/TileParts";
import { Coords } from "@/game/Coords";
import { choosePictures, listOrePlaces, NO_PICTURE, ORE_PICTURES, type OrePlace } from "./orePictures";
import * as THREE from "three";
/** Above the painted land, below walls, fences and everything else that lies on it. */
const PATCH_ORDER = -1.2, STONE_ORDER = -1.1;
const CORNERS = 4, TRIANGLES = [0, 2, 1, 2, 3, 1];
/** The outer corners of a picture among those that `SpriteUtils.createSpriteGeometry` makes: left and right above, left and right below. */
const OUTER = [0, 5, 2, 7];
const FIRST_ROOM = 1024;
/** Share of full light that ore keeps in the dark, so that it can still be told from the ground at night. */
const GLINT = 0.4;
/** What the layer needs from the map. */
export interface OreScenery {
    readonly field: LiveOreField;
    readonly ground: GroundModel;
    readonly camera: THREE.Camera;
    getTile(rx: number, ry: number): any;
    /** Light of the map on a tile. */
    lightAt(tile: any): THREE.Vector3;
    /** Something went wrong: ore has to be drawn in another way. */
    giveUp(): void;
}
interface Spot extends OrePlace {
    /** How far to the front. */
    readonly near: number;
    /** Where its pictures are anchored. */
    readonly at: THREE.Vector3;
    readonly isSand: boolean;
    stones: number;
    patch: number;
}
interface Cell {
    readonly tile: any;
    readonly spots: Spot[];
    /** Slot of the first one, the others follow. */
    readonly first: number;
    /** Some of its places are on a street, where only ore of its own may lie. */
    readonly isPart: boolean;
}
interface Corners {
    readonly places: Float32Array;
    readonly uvs: Float32Array;
}
/** One attribute of all pictures, four corners each. */
class SlotValues {
    readonly values: Float32Array;
    readonly attribute: THREE.BufferAttribute;
    private readonly uploads: SlotUploads;
    constructor(private readonly size: number, room: number, previous?: SlotValues) {
        this.values = new Float32Array(room * CORNERS * size);
        if (previous) {
            this.values.set(previous.values);
        }
        this.attribute = new THREE.BufferAttribute(this.values, size);
        this.uploads = new SlotUploads(this.attribute, CORNERS * size);
    }
    /** Where the numbers of a slot begin. They have to be changed at once. */
    open(slot: number): number {
        this.uploads.touch(slot);
        this.uploads.flush();
        return slot * CORNERS * this.size;
    }
}
/** The same slots show two pictures: earth, and the stones that lie on it. */
class Sheet {
    readonly mesh: THREE.Mesh<THREE.BufferGeometry, PaletteBasicMaterial>;
    private places!: SlotValues;
    private uvs!: SlotValues;
    private lights!: SlotValues;
    constructor(material: PaletteBasicMaterial, order: number) {
        this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
        this.mesh.renderOrder = order;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.frustumCulled = false;
        this.mesh.raycast = () => { };
    }
    makeRoom(room: number, shared: Record<string, THREE.BufferAttribute>, index: THREE.BufferAttribute): void {
        this.places = new SlotValues(3, room, this.places);
        this.uvs = new SlotValues(2, room, this.uvs);
        this.lights = new SlotValues(3, room, this.lights);
        this.mesh.geometry.dispose();
        const geometry = this.mesh.geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", this.places.attribute);
        geometry.setAttribute("uv", this.uvs.attribute);
        geometry.setAttribute("vertexColorMult", this.lights.attribute);
        for (const [name, attribute] of Object.entries(shared)) {
            geometry.setAttribute(name, attribute);
        }
        geometry.setIndex(index);
    }
    set(slot: number, corners: Corners | undefined, { x, y, z }: THREE.Vector3): void {
        const { values } = this.places, at = this.places.open(slot);
        if (!corners) {
            // Without any area a picture costs no pixels.
            values.fill(0, at, at + CORNERS * 3);
            return;
        }
        for (let i = 0; i < CORNERS * 3; i += 3) {
            values[at + i] = corners.places[i] + x;
            values[at + i + 1] = corners.places[i + 1] + y;
            values[at + i + 2] = corners.places[i + 2] + z;
        }
        this.uvs.values.set(corners.uvs, this.uvs.open(slot));
    }
    /** @param glint Share of full light that is there without any other */
    light(slot: number, { x, y, z }: THREE.Vector3, glint: number): void {
        const { values } = this.lights;
        for (let i = this.lights.open(slot), end = i + CORNERS * 3; i < end; i += 3) {
            values[i] = x + (1 - x) * glint;
            values[i + 1] = y + (1 - y) * glint;
            values[i + 2] = z + (1 - z) * glint;
        }
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
/**
 * Ore and gems in the classic view, drawn from the same field as in the 3D view: small groups of stones at places that know
 * nothing about cells, each on a patch of earth that runs into the next one. All earth is drawn first and then all stones from
 * the back to the front, so that no picture cuts another one off. Nothing happens as long as the field stays as it is.
 */
export class OreLayer {
    private readonly target = new THREE.Object3D();
    private readonly atlas: ShpTextureAtlas;
    private readonly patches: Sheet;
    private readonly stones: Sheet;
    private readonly cells = new Map<number, Cell>();
    private readonly corners = new Map<number, Corners>();
    private readonly chosen = { stones: NO_PICTURE, patch: NO_PICTURE };
    private index!: THREE.BufferAttribute;
    private room = 0;
    private used = 0;
    private hasFailed = false;
    static fits(pictures: ShpFile | undefined): pictures is ShpFile {
        return pictures?.numImages === ORE_PICTURES;
    }
    constructor(private readonly pictures: ShpFile, palette: Palette, private readonly scenery: OreScenery) {
        this.atlas = new ShpTextureAtlas().fromShpFile(pictures);
        this.target.name = "map_ore_layer";
        this.target.matrixAutoUpdate = false;
        const createSheet = (order: number, snowHold: SnowHold) => {
            const material = new PaletteBasicMaterial({
                map: this.atlas.getTexture(), palette: TextureUtils.textureFromPalette(palette), alphaTest: 0.5, flatShading: true,
                useVertexColorMult: true, snowHold, depthTest: false, depthWrite: false,
            });
            material.showCraters();
            const sheet = new Sheet(material, order);
            this.target.add(sheet.mesh);
            return sheet;
        };
        this.patches = createSheet(PATCH_ORDER, SnowHold.Leaves);
        this.stones = createSheet(STONE_ORDER, SnowHold.Stones);
        this.makeRoom(FIRST_ROOM);
    }
    get3DObject(): THREE.Object3D {
        return this.target;
    }
    create3DObject(): void { }
    update(): void {
        // The 3D view has its own stones. When it ends, the field tells everything that has changed meanwhile.
        if (this.hasFailed || viewFrame.isSolid) {
            return;
        }
        try {
            this.follow();
        }
        catch (error) {
            this.hasFailed = true;
            this.target.visible = false;
            console.error("Ore is drawn cell by cell after an error", error);
            this.scenery.giveUp();
        }
    }
    /** Without a list the light of the whole map has changed. */
    updateLighting(tiles?: any[]): void {
        const changed = tiles && new Set(tiles);
        for (const cell of this.cells.values()) {
            if (!changed || changed.has(cell.tile)) {
                this.light(cell);
            }
        }
    }
    dispose(): void {
        this.patches.dispose();
        this.stones.dispose();
        this.atlas.dispose();
    }
    private follow(): void {
        const { cells, scenery: { field, ground } } = this, used = this.used;
        // The worn ground around the ore lies there from the beginning.
        for (const { rx, ry } of used ? field.takeChanges(this) : [...field.takeChanges(this), ...field.listWorn()]) {
            const index = rx + ry * ground.width, known = cells.get(index);
            // A drill also throws ore onto a street next to it.
            const cell = !known || known.isPart && field.isHome(rx, ry) ? this.addCell(rx, ry) : known;
            if (cell) {
                if (known && known !== cell) {
                    this.clear(known);
                }
                cells.set(index, cell);
                this.show(cell);
            }
        }
        if (this.used > used) {
            this.arrange();
        }
    }
    private addCell(rx: number, ry: number): Cell | undefined {
        const { scenery } = this, tile = scenery.getTile(rx, ry);
        if (!tile) {
            return undefined;
        }
        const places = listOrePlaces(rx, ry), spots = places.filter(({ x, z }) => scenery.field.isHome(rx, ry) || this.isOpen(x, z)).map((place) => ({
            ...place, near: place.x + place.z, at: this.findAnchor(place), isSand: this.kindAt(place.x, place.z) === Surface.Sand, stones: NO_PICTURE, patch: NO_PICTURE,
        }));
        const cell = { tile, spots, first: this.used, isPart: spots.length < places.length };
        this.used += spots.length;
        if (this.used > this.room) {
            this.makeRoom(Math.max(this.used, this.room * 2));
        }
        this.light(cell);
        return cell;
    }
    /** Ore reaches over the border of its cell, but not into the water, onto streets and up cliffs. */
    private isOpen(x: number, z: number): boolean {
        const surface = this.kindAt(x, z);
        return surface !== Surface.Water && surface !== Surface.Rock && surface !== Surface.Hard;
    }
    /** What the picture of the map shows there. The map itself takes sand for a meadow, and a cell that is half a road for one thing. */
    private kindAt(x: number, z: number): Surface {
        const { ground } = this.scenery, surface = ground.surfaceAt(x, z);
        return surface === Surface.Water || surface === Surface.Rock ? surface : kindShownAt(ground, x, z) ?? surface;
    }
    /** The place on the map that is seen exactly at a pixel of the picture of the map, so that no row of a picture is left out or shown twice. */
    private findAnchor({ x, z }: OrePlace): THREE.Vector3 {
        const y = this.scenery.ground.mapY(x, z), pixel = Coords.ISO_WORLD_SCALE, rise = y / Coords.tileHeightToWorld(1) * Coords.ISO_TILE_SIZE / 2;
        const right = Math.round((x - z) / pixel) * pixel, down = (Math.round((x + z) / 2 / pixel - rise) + rise) * 2 * pixel;
        return new THREE.Vector3((down + right) / 2, y, (down - right) / 2);
    }
    private show({ spots, first }: Cell): void {
        const { chosen, scenery: { field } } = this;
        spots.forEach((spot, i) => {
            choosePictures(field, spot, chosen, spot.isSand);
            if (chosen.stones !== spot.stones) {
                spot.stones = chosen.stones;
                this.stones.set(first + i, this.getCorners(chosen.stones), spot.at);
            }
            if (chosen.patch !== spot.patch) {
                spot.patch = chosen.patch;
                this.patches.set(first + i, this.getCorners(chosen.patch), spot.at);
            }
        });
    }
    /** Another one takes its place, with slots of its own. */
    private clear({ spots, first }: Cell): void {
        spots.forEach(({ at }, i) => {
            this.stones.set(first + i, undefined, at);
            this.patches.set(first + i, undefined, at);
        });
    }
    private light({ tile, spots, first }: Cell): void {
        const light = this.scenery.lightAt(tile);
        for (let slot = first; slot < first + spots.length; slot++) {
            this.patches.light(slot, light, 0);
            this.stones.light(slot, light, GLINT);
        }
    }
    private getCorners(picture: number): Corners | undefined {
        if (picture === NO_PICTURE) {
            return undefined;
        }
        let corners = this.corners.get(picture);
        if (!corners) {
            this.corners.set(picture, corners = this.createCorners(picture));
        }
        return corners;
    }
    private createCorners(picture: number): Corners {
        const { pictures, atlas, scenery: { camera } } = this, image = pictures.getImage(picture);
        const { attributes: { position, uv } } = SpriteUtils.createSpriteGeometry({
            texture: atlas.getTexture(), textureArea: atlas.getTextureArea(picture), flat: true, align: { x: 1, y: -1 },
            offset: { x: image.x - pictures.width / 2, y: image.y - pictures.height / 2 }, camera, scale: Coords.ISO_WORLD_SCALE,
        });
        return {
            places: Float32Array.from(OUTER.flatMap((i) => [position.getX(i), position.getY(i), position.getZ(i)])),
            uvs: Float32Array.from(OUTER.flatMap((i) => [uv.getX(i), uv.getY(i)])),
        };
    }
    private makeRoom(room: number): void {
        this.room = room;
        this.index = new THREE.BufferAttribute(new Uint32Array(room * TRIANGLES.length), 1);
        const noWear = new THREE.BufferAttribute(Float32Array.from({ length: room * CORNERS * 4 }, (_, i) => i % 4 < 2 ? NOWHERE : 0), 4);
        for (const sheet of [this.patches, this.stones]) {
            sheet.makeRoom(room, { wearPlace: noWear }, this.index);
        }
    }
    /** Brings everything into the order in which it is drawn. */
    private arrange(): void {
        const near = new Float32Array(this.used), { index } = this;
        for (const { spots, first } of this.cells.values()) {
            spots.forEach((spot, i) => near[first + i] = spot.near);
        }
        Uint32Array.from(near, (_, slot) => slot).sort((a, b) => near[a] - near[b]).forEach((slot, i) =>
            TRIANGLES.forEach((corner, k) => index.array[i * TRIANGLES.length + k] = slot * CORNERS + corner));
        index.needsUpdate = true;
        for (const { mesh: { geometry } } of [this.patches, this.stones]) {
            geometry.setDrawRange(0, this.used * TRIANGLES.length);
        }
    }
}
