import { Coords } from "@/game/Coords";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { ShpTextureAtlas } from "@/engine/renderable/builder/ShpTextureAtlas";
import { Palette } from "@/data/Palette";
import { Color } from "@/util/Color";
import { ShroudType } from "@/game/map/MapShroud";
import { PaletteBasicMaterial } from "@/engine/gfx/material/PaletteBasicMaterial";
import { Engine } from "@/engine/Engine";
import { CellAttribute, CellStrips, readSpriteCorners, CORNER_TRIANGLES } from "./CellStrips";
import * as THREE from "three";
const edgeFrameMap = [
    [1, 32],
    [4, 33],
    [8, 34],
    [2, 35],
    [5, 36],
    [12, 37],
    [10, 38],
    [3, 39],
    [13, 40],
    [14, 41],
    [11, 42],
    [7, 43],
    [9, 44],
    [6, 45],
    [15, 46],
].reduce((map, [key, value]) => ((map[key] = value), map), new Array(16).fill(undefined));
const cornerFrameMap = [
    [24, 16],
    [34, 17],
    [50, 18],
    [65, 19],
    [97, 20],
    [132, 21],
    [152, 22],
    [196, 23],
    [18, 24],
    [33, 25],
    [68, 26],
    [136, 27],
    [26, 28],
    [35, 29],
    [69, 30],
    [140, 31],
].reduce((map, [key, value]) => ((map[key] = value), map), new Array(256).fill(undefined));
const edgeMaskTable = [0, 5, 12, 13, 10, 15, 14, 15, 3, 7, 15, 15, 11, 15, 15, 15];
const FRAME_COUNT = 47;
/** A frame has four corners with two values each. */
const UVS_PER_FRAME = 8;
interface ShroudCoords {
    sx: number;
    sy: number;
}
interface ShroudChange {
    type: "incremental" | "full" | "cover" | "clear";
    coords?: ShroudCoords[];
}
export class MapShroudLayer {
    private shroud: any;
    private imageFinder: any;
    private camera: any;
    private disposables = new CompositeDisposable();
    private pendingCoords: ShroudCoords[] = [];
    private pendingFullUpdate?: ShroudChange["type"];
    private target?: THREE.Object3D;
    private strips!: CellStrips;
    private uvs!: CellAttribute;
    private frameUvs = new Float32Array(FRAME_COUNT * UVS_PER_FRAME);
    /** False for frames that leave the ground as it is, like the one of explored cells. */
    private isFrameVisible: boolean[] = [];
    /** Frame shown by every cell. */
    private frames!: Uint8Array;
    private updateMark!: Uint32Array;
    private updateCount = 0;
    private readonly probe: ShroudCoords = { sx: 0, sy: 0 };
    private readonly onShroudChange = (event: ShroudChange): void => {
        if (event.type === "incremental") {
            for (const coords of event.coords!) {
                this.pendingCoords.push(coords);
            }
        }
        else {
            this.pendingFullUpdate = event.type;
        }
    };
    constructor(shroud: any, imageFinder: any, camera: any) {
        this.shroud = shroud;
        this.imageFinder = imageFinder;
        this.camera = camera;
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.target;
    }
    create3DObject(): void {
        if (!this.target) {
            this.target = new THREE.Object3D();
            this.target.name = "map_shroud_layer";
            this.target.matrixAutoUpdate = false;
            this.createTileObjects(this.target);
            this.shroud.onChange.subscribe(this.onShroudChange);
            this.disposables.add(() => this.shroud.onChange.unsubscribe(this.onShroudChange));
        }
    }
    setShroud(shroud: any): void {
        this.shroud.onChange.unsubscribe(this.onShroudChange);
        this.shroud = shroud;
        this.shroud.onChange.subscribe(this.onShroudChange);
        this.pendingFullUpdate = "full";
    }
    private createTileObjects(parent: THREE.Object3D): void {
        const shroudFile = this.imageFinder.find(Engine.shroudFileName.split(".")[0], false);
        const textureAtlas = new ShpTextureAtlas().fromShpFile(shroudFile);
        const palette = this.createPalette();
        const corners = this.readFrames(shroudFile, textureAtlas, palette);
        const material = new PaletteBasicMaterial({
            map: textureAtlas.getTexture(),
            palette: TextureUtils.textureFromPalette(palette),
            alphaTest: 0.01,
            flatShading: true,
            transparent: true,
            premultipliedAlpha: true,
            depthTest: false,
            blending: THREE.MultiplyBlending,
        });
        this.disposables.add(textureAtlas, material);
        const { width, height } = this.shroud.getSize();
        const count = width * height;
        const columns = new Int32Array(count), rows = new Int32Array(count);
        const positions = new Float32Array(count * 12);
        for (let cell = 0; cell < count; cell++) {
            const sx = cell % width, sy = Math.floor(cell / width);
            const { rx, ry } = this.shroud.shroudCoordsToWorld({ sx, sy });
            const { x, y, z } = Coords.tile3dToWorld(rx, ry, 0);
            columns[cell] = sx - sy;
            rows[cell] = sx + sy;
            const local = corners(this.getFrameNo(sx, sy));
            for (let i = 0; i < 12; i += 3) {
                positions[cell * 12 + i] = local[i] + x;
                positions[cell * 12 + i + 1] = local[i + 1] + y;
                positions[cell * 12 + i + 2] = local[i + 2] + z;
            }
        }
        this.strips = new CellStrips(this.camera, material, 999999, { columns, rows, positions, triangles: CORNER_TRIANGLES });
        this.strips.isCellDrawn = (cell) => this.isFrameVisible[this.frames[cell]];
        this.uvs = new CellAttribute(this.strips, "uv", 2);
        this.frames = new Uint8Array(count).fill(255);
        this.updateMark = new Uint32Array(count);
        this.updateAllCells();
        this.disposables.add(this.strips);
        parent.add(this.strips);
    }
    private createPalette(): Palette {
        const palette = new Palette();
        const colors = [new Color(0, 0, 0), new Color(0, 0, 0)];
        for (let i = 0; i < 254; i++) {
            const brightness = Math.min(255, Math.floor((i / 125) * 255));
            colors.push(new Color(brightness, brightness, brightness));
        }
        palette.setColors(colors);
        return palette;
    }
    /** Fills the frame tables and returns the corners of a frame relative to its cell. */
    private readFrames(shroudFile: any, textureAtlas: ShpTextureAtlas, palette: Palette): (frameNo: number) => Float32Array {
        const cornersByFrame: Float32Array[] = [];
        for (let frameNo = 0; frameNo < FRAME_COUNT; frameNo++) {
            const geometry = SpriteUtils.createSpriteGeometry({
                texture: textureAtlas.getTexture(),
                textureArea: textureAtlas.getTextureArea(frameNo),
                flat: true,
                align: { x: 0, y: -1 },
                camera: this.camera,
                scale: Coords.ISO_WORLD_SCALE,
            });
            cornersByFrame.push(readSpriteCorners(geometry, "position", 3));
            this.frameUvs.set(readSpriteCorners(geometry, "uv", 2), frameNo * UVS_PER_FRAME);
            // The picture is multiplied by the frame: white changes nothing, index 0 is not drawn at all.
            const pixels: Uint8Array = shroudFile.getImage(frameNo).imageData;
            this.isFrameVisible.push(pixels.some((index) => index !== 0 && palette.getColor(index).r < 255));
        }
        return (frameNo) => cornersByFrame[frameNo];
    }
    update(_deltaTime: number): void {
        if (this.target && !this.target.visible) {
            // The 3D view has a shroud of its own. This one catches up when it is shown again.
            if (this.pendingFullUpdate || this.pendingCoords.length) {
                this.pendingFullUpdate = "full";
                this.pendingCoords.length = 0;
            }
            return;
        }
        if (this.pendingFullUpdate) {
            if (this.pendingFullUpdate === "full") {
                this.updateAllCells();
                this.pendingCoords.length = 0;
            }
            else {
                const frameNo = this.pendingFullUpdate === "cover" ? 15 : 0;
                for (let cell = 0; cell < this.frames.length; cell++) {
                    this.setFrame(cell, frameNo);
                }
            }
            this.pendingFullUpdate = undefined;
        }
        if (this.pendingCoords.length) {
            this.updateAround(this.pendingCoords);
            this.pendingCoords.length = 0;
        }
    }
    /** The frame of a cell depends on its eight neighbours. */
    private updateAround(coords: ShroudCoords[]): void {
        const { width, height } = this.shroud.getSize();
        const mark = ++this.updateCount;
        for (const { sx, sy } of coords) {
            for (let y = Math.max(0, sy - 1); y <= Math.min(height - 1, sy + 1); y++) {
                for (let x = Math.max(0, sx - 1); x <= Math.min(width - 1, sx + 1); x++) {
                    const cell = x + y * width;
                    if (this.updateMark[cell] !== mark) {
                        this.updateMark[cell] = mark;
                        this.setFrame(cell, this.getFrameNo(x, y));
                    }
                }
            }
        }
    }
    private updateAllCells(): void {
        const { width } = this.shroud.getSize();
        for (let cell = 0; cell < this.frames.length; cell++) {
            this.setFrame(cell, this.getFrameNo(cell % width, Math.floor(cell / width)));
        }
    }
    private setFrame(cell: number, frameNo: number): void {
        const previous = this.frames[cell];
        if (previous === frameNo) {
            return;
        }
        this.frames[cell] = frameNo;
        const isVisible = this.isFrameVisible[frameNo];
        if (isVisible) {
            this.uvs.set(cell, this.frameUvs, frameNo * UVS_PER_FRAME);
            this.uvs.uploadCell(cell);
        }
        if (isVisible !== this.isFrameVisible[previous]) {
            this.strips.invalidateCell(cell);
        }
    }
    private getFrameNo(sx: number, sy: number): number {
        if (this.isShrouded(sx, sy)) {
            return 15;
        }
        let edgeValue = 0;
        if (this.isShrouded(sx, sy - 1))
            edgeValue += 1;
        if (this.isShrouded(sx + 1, sy))
            edgeValue += 2;
        if (this.isShrouded(sx, sy + 1))
            edgeValue += 4;
        if (this.isShrouded(sx - 1, sy))
            edgeValue += 8;
        let cornerValue = 0;
        for (let dx = -1; dx <= 1; dx += 2) {
            for (let dy = -1; dy <= 1; dy += 2) {
                if (this.isShrouded(sx + dx, sy + dy)) {
                    const bitIndex = dx + 1 + ((dy + 1) >> 1);
                    cornerValue += 1 << bitIndex;
                }
            }
        }
        if (cornerValue > 0) {
            if (edgeValue === 0) {
                edgeValue = edgeFrameMap[cornerValue];
            }
            else {
                const maskedCornerValue = cornerValue & ~edgeMaskTable[edgeValue];
                if (maskedCornerValue > 0) {
                    const mappedFrame = cornerFrameMap[maskedCornerValue + (edgeValue << 4)];
                    if (mappedFrame === undefined) {
                        throw new Error(`Missing mapped corner frame number for cornerValue "${cornerValue}",` +
                            "edgeFrameNo=" +
                            edgeValue);
                    }
                    edgeValue = mappedFrame;
                }
            }
        }
        return edgeValue;
    }
    private isShrouded(sx: number, sy: number): boolean {
        const { probe } = this;
        probe.sx = sx;
        probe.sy = sy;
        return this.shroud.getShroudTypeByShroudCoords(probe) === ShroudType.Unexplored;
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
