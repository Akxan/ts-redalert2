import { Coords } from "@/game/Coords";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { TmpDrawable } from "@/engine/gfx/drawable/TmpDrawable";
import { TextureAtlas } from "@/engine/gfx/TextureAtlas";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
import { Anim } from "@/engine/renderable/entity/Anim";
import { LightingType } from "@/engine/type/LightingType";
import { rampHeights } from "@/game/theater/rampHeights";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { PaletteBasicMaterial } from "@/engine/gfx/material/PaletteBasicMaterial";
import { getRandomInt } from "@/util/math";
import { CellAttribute, CellStrips, type CellStrip } from "./CellStrips";
import * as THREE from "three";
interface TileSprite {
    drawable: any;
    /** Where it is in the atlas, and the tile without what stands on it within that. */
    area?: { x: number; y: number };
    offset?: { x: number; y: number };
    positions?: Float32Array;
    uvs?: Float32Array;
    triangles?: number[];
}
const STALE = -1;
/** Pixels of a tile picture, and by which a corner of a slope is higher per level. */
const HALF_WIDTH = 30;
const HALF_HEIGHT = 15;
/** Pictures that stand out this far above their tile show a cliff behind it. */
const CLIFF_PIXELS = 30;
/** Pixels at the edge of a tile that may belong to nothing. */
const RAGGED = 1.5;
/** Pictures of cliffs that tell their colours. */
const CLIFF_SAMPLES = 24;
export class MapTileLayer {
    private theater: any;
    private art: any;
    private imageFinder: any;
    private camera: any;
    private debugFrame: any;
    private gameSpeed: any;
    private worldSound: any;
    private lighting: any;
    private useSpriteBatching: any;
    private cellByTile = new Map<any, number>();
    /** Tiles with an image, in drawing order. */
    private tiles: any[] = [];
    /** Picture and slope of each of them in the beginning of the match. */
    private sprites: TileSprite[] = [];
    private ramps!: Uint8Array;
    private levels!: Uint8Array;
    private readonly hidden = new Set<number>();
    /** All pictures, as places in the palette. */
    atlas!: THREE.Texture;
    private tileAnimLightMultsByTile = new Map<any, THREE.Vector3>();
    private disposables = new CompositeDisposable();
    private allTiles: any[];
    private target?: THREE.Object3D;
    private strips!: CellStrips;
    private lights!: CellAttribute;
    /** Counts changes of the whole map's light. A block is computed again when it is shown after a change. */
    private lightVersion = 0;
    private blockLightVersions: Int32Array[] = [];
    private anims: any[] = [];
    constructor(mapData: any, theater: any, art: any, imageFinder: any, camera: any, debugFrame: any, gameSpeed: any, worldSound: any, lighting: any, useSpriteBatching: any) {
        this.theater = theater;
        this.art = art;
        this.imageFinder = imageFinder;
        this.camera = camera;
        this.debugFrame = debugFrame;
        this.gameSpeed = gameSpeed;
        this.worldSound = worldSound;
        this.lighting = lighting;
        this.useSpriteBatching = useSpriteBatching;
        this.allTiles = mapData.tiles.getAll();
    }
    get3DObject(): any {
        return this.target;
    }
    create3DObject(): void {
        if (!this.target) {
            this.target = new THREE.Object3D();
            this.target.name = "map_tile_layer";
            this.target.matrixAutoUpdate = false;
            this.createTileObjects(this.target);
        }
    }
    private createTileObjects(parent: THREE.Object3D): void {
        const isoPalette = this.theater.isoPalette;
        const tileSets = this.theater.tileSets;
        const spritesByImage = new Map<any, TileSprite>();
        const images: any[] = [];
        let missingImages = 0;
        for (const tile of this.allTiles) {
            const tmpFile = tileSets.getTile(tile.tileNum)?.getTmpFile(tile.subTile, getRandomInt);
            const tmpImage = tmpFile?.images[tile.subTile];
            if (!tmpImage) {
                missingImages++;
                continue;
            }
            this.cellByTile.set(tile, this.tiles.length);
            this.tiles.push(tile);
            images.push(tmpImage);
            if (!spritesByImage.has(tmpImage)) {
                spritesByImage.set(tmpImage, { drawable: new TmpDrawable().draw(tmpImage, tmpFile.blockWidth, tmpFile.blockHeight) });
            }
        }
        if (missingImages) {
            console.warn(`[MapTileLayer] ${missingImages} tiles have no image`);
        }
        const textureAtlas = new TextureAtlas();
        textureAtlas.pack([...spritesByImage.values()].map(({ drawable }) => drawable));
        const material = new PaletteBasicMaterial({
            map: textureAtlas.getTexture(),
            palette: TextureUtils.textureFromPalette(isoPalette),
            alphaTest: 0.5,
            flatShading: true,
            useVertexColorMult: true,
        });
        this.disposables.add(textureAtlas, material);
        const size = SpriteUtils.VERTICES_PER_SPRITE * 3;
        const positions = new Float32Array(this.tiles.length * size);
        const sprites = images.map((image) => this.createSprite(image, spritesByImage.get(image)!, textureAtlas));
        this.sprites = sprites;
        this.ramps = Uint8Array.from(this.tiles, ({ rampType }) => rampType);
        this.levels = Uint8Array.from(this.tiles, ({ z }) => z);
        this.atlas = textureAtlas.getTexture();
        this.tiles.forEach((tile, cell) => {
            const { x, y, z } = Coords.tile3dToWorld(tile.rx, tile.ry, tile.z);
            const local = sprites[cell].positions!;
            for (let i = 0; i < size; i += 3) {
                positions[cell * size + i] = local[i] + x;
                positions[cell * size + i + 1] = local[i + 1] + y;
                positions[cell * size + i + 2] = local[i + 2] + z;
            }
        });
        this.strips = new CellStrips(this.camera, material, -2, {
            columns: this.tiles.map((tile) => tile.rx - tile.ry),
            rows: this.tiles.map((tile) => tile.rx + tile.ry),
            positions,
            // The sprites keep their fold: with other triangles the depth of cells behind each other would round differently.
            triangles: sprites[0]?.triangles ?? [],
        });
        const uvs = new CellAttribute(this.strips, "uv", 2);
        sprites.forEach((sprite, cell) => uvs.set(cell, sprite.uvs!, 0));
        this.lights = new CellAttribute(this.strips, "vertexColorMult", 3);
        this.blockLightVersions = this.strips.strips.map(({ blockStart }) => new Int32Array(blockStart.length - 1).fill(STALE));
        this.strips.onShow = this.refreshLights;
        this.strips.isCellDrawn = (cell) => !this.hidden.has(cell);
        this.disposables.add(this.strips);
        parent.add(this.strips);
        this.createAnimations(parent, isoPalette);
    }
    private createSprite(tmpImage: any, sprite: TileSprite, textureAtlas: TextureAtlas): TileSprite {
        if (!sprite.positions) {
            const { x, y, extraX, extraY, hasExtraData } = tmpImage;
            sprite.area = textureAtlas.getImageRect(sprite.drawable);
            sprite.offset = { x: hasExtraData ? Math.max(0, x - extraX) : 0, y: hasExtraData ? Math.max(0, y - extraY) : 0 };
            const geometry = SpriteUtils.createSpriteGeometry({
                texture: textureAtlas.getTexture(),
                textureArea: textureAtlas.getImageRect(sprite.drawable),
                align: { x: 0, y: -1 },
                offset: { x: hasExtraData ? -Math.max(0, x - extraX) : 0, y: hasExtraData ? -Math.max(0, y - extraY) : 0 },
                camera: this.camera,
                scale: Coords.ISO_WORLD_SCALE,
            });
            sprite.positions = geometry.getAttribute("position").array as Float32Array;
            sprite.uvs = geometry.getAttribute("uv").array as Float32Array;
            sprite.triangles = Array.from(geometry.getIndex()!.array);
        }
        return sprite;
    }
    private createAnimations(parent: THREE.Object3D, isoPalette: any): void {
        for (const tile of this.tiles) {
            const animData = this.theater.tileSets.getTile(tile.tileNum).getAnimation();
            if (animData && tile.subTile === animData.subTile) {
                const lightMult = this.computeAnimLight(tile, new THREE.Vector3());
                this.tileAnimLightMultsByTile.set(tile, lightMult);
                const anim = new Anim(animData.name, this.art.getAnimation(animData.name), {
                    x: animData.offsetX,
                    y: animData.offsetY + (Coords.ISO_TILE_SIZE + 1) / 2,
                }, this.imageFinder, this.theater, this.camera, this.debugFrame, this.gameSpeed, this.useSpriteBatching, lightMult, this.worldSound, isoPalette);
                anim.setPosition(Coords.tile3dToWorld(tile.rx, tile.ry, tile.z));
                anim.create3DObject();
                this.anims.push(anim);
                parent.add(anim.get3DObject());
                this.disposables.add(anim);
            }
        }
    }
    /** Somebody else draws this tile from now on. */
    hide(tile: any): void {
        const cell = this.cellByTile.get(tile);
        if (cell !== undefined && !this.hidden.has(cell)) {
            this.hidden.add(cell);
            this.strips.invalidateCell(cell);
        }
    }
    /** Whether the picture of a tile shows a cliff or the side of a way up that stands behind it: it is higher than its own slope. */
    isCliff(tile: any): boolean {
        const cell = this.cellByTile.get(tile);
        return cell !== undefined && this.sprites[cell].offset!.y > (Math.max(...rampHeights[this.ramps[cell]] ?? [0]) + 0.5) * HALF_HEIGHT;
    }
    /** Where the near, back, right and front corner of a tile are in the atlas, as it was in the beginning of the match. */
    getPicture(tile: any): number[] {
        const cell = this.cellByTile.get(tile);
        if (cell === undefined) {
            return [0, 0, 0, 0, 0, 0, 0, 0];
        }
        const { area, offset } = this.sprites[cell], { width, height } = this.atlas.image as { width: number; height: number }, rise = rampHeights[this.ramps[cell]] ?? rampHeights[0];
        const corners = [[RAGGED * 2, HALF_HEIGHT], [HALF_WIDTH, RAGGED], [HALF_WIDTH * 2 - RAGGED * 2, HALF_HEIGHT], [HALF_WIDTH, HALF_HEIGHT * 2 - 1 - RAGGED]];
        return corners.flatMap(([x, y], corner) => [(area!.x + offset!.x + x) / width, 1 - (area!.y + offset!.y + y - rise[corner] * HALF_HEIGHT) / height]);
    }
    /** Heights of its near, back, right and front corner in the beginning of the match. */
    getFirstHeights(tile: any): number[] {
        const cell = this.cellByTile.get(tile);
        return cell === undefined ? [0, 0, 0, 0] : rampHeights[this.ramps[cell]].map((rise) => Coords.tileHeightToWorld(this.levels[cell] + rise));
    }
    /** How often the pictures of the cliffs use each colour of the palette. */
    countCliffColors(): Uint32Array {
        const counts = new Uint32Array(256), cliffs = new Set(this.sprites.filter(({ offset }) => offset!.y >= CLIFF_PIXELS));
        for (const { drawable: { data, width }, offset } of [...cliffs].slice(0, CLIFF_SAMPLES)) {
            for (let at = 0; at < width * offset!.y; at++) {
                counts[data[at]] += data[at] ? 1 : 0;
            }
        }
        return counts;
    }
    update(deltaTime: number): void {
        for (const anim of this.anims) {
            anim.update(deltaTime);
        }
    }
    updateLighting(tiles?: any[]): void {
        if (tiles) {
            for (const tile of tiles) {
                const cell = this.cellByTile.get(tile);
                if (cell !== undefined) {
                    this.updateCellLight(tile, cell);
                }
                const animLight = this.tileAnimLightMultsByTile.get(tile);
                if (animLight) {
                    this.computeAnimLight(tile, animLight);
                }
            }
        }
        else {
            this.lightVersion++;
            this.strips.invalidate();
            this.tileAnimLightMultsByTile.forEach((light, tile) => this.computeAnimLight(tile, light));
        }
    }
    private updateCellLight(tile: any, cell: number): void {
        const versions = this.blockLightVersions[this.strips.stripOf[cell]], block = this.strips.getBlock(cell);
        // A block that is out of date anyway is computed as a whole when it is shown.
        if (versions[block] === this.lightVersion) {
            const { x, y, z } = this.lighting.compute(LightingType.Full, tile);
            this.lights.fill(cell, x, y, z);
            this.lights.uploadCell(cell);
        }
    }
    private readonly refreshLights = (strip: CellStrip, firstBlock: number, lastBlock: number): void => {
        const versions = this.blockLightVersions[strip.number];
        for (let block = firstBlock; block <= lastBlock; block++) {
            const start = strip.blockStart[block], end = strip.blockStart[block + 1];
            if (versions[block] === this.lightVersion || start === end) {
                continue;
            }
            versions[block] = this.lightVersion;
            for (let slot = start; slot < end; slot++) {
                const cell = strip.cellAtSlot[slot];
                const { x, y, z } = this.lighting.compute(LightingType.Full, this.tiles[cell]);
                this.lights.fill(cell, x, y, z);
            }
            this.lights.upload(strip.number, start, end - start);
        }
    };
    /** Animations add this to their own brightness, so neutral light is 0. */
    private computeAnimLight(tile: any, light: THREE.Vector3): THREE.Vector3 {
        return light.copy(this.lighting.compute(LightingType.Full, tile)).addScalar(-1);
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
