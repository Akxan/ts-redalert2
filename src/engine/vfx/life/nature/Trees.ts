import type { Blast } from "../../core/VfxSignals";
import type { GroundObject, GroundTile } from "../../core/GroundModel";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { Point } from "../Facade";
import type { ImageOutline } from "../ImageOutline";
import { LeafKind } from "../lifeSprites";
import type { LifeTypes } from "../LifeTypes";
import type { PictureFile, Pictures } from "../Pictures";
import type { Schedule } from "../Schedule";
import type { Mood } from "./Mood";
import type { Scout } from "./Scout";
interface TreeObject extends GroundObject {
    isTerrain(): boolean;
    rules: { name: string; wall?: boolean };
    art: { imageName: string; useTheaterExtension: boolean; paletteType: number; customPaletteName?: string; height?: number };
}
/** What can fall from a tree. */
interface Crown {
    /** Undefined for a bare one. */
    leaf?: LeafKind;
    hasSnow: boolean;
}
export interface TreeLook extends Crown {
    outline: ImageOutline;
    centerX: number;
    centerY: number;
}
const TREE_NAME = /^TREE/i;
const TILE = 256;
/** World units along each ground axis that make one pixel to the side, or half a pixel down. */
const RIGHT = 128 / 30;
/** Part of the height that has leaves, counted from the top. Conifers are widest below it. */
const CROWN = 0.62;
/** From this value of all three colours on a pixel is snow, and this share of them makes a snowy tree. */
const WHITE = 130;
const SNOWY = 0.08;
/** A tree with a smaller share of green or autumn colours is bare. */
const LEAFY = 0.12;
/** Mean brightness that parts dark leaves from light ones. */
const LIGHT = 60;
/** How often each tile is looked at for a tree that loses a leaf, in calm air. */
const TURNS_PER_MINUTE = 1.3;
/** World units per second that double the number of falling leaves. */
const BREEZE = 80;
const MAX_WIND = 400;
const MAX_REACH = 5;
/** Trees that shake at the same time. */
const MAX_SHAKING = 14;
/** World units that the blast wave runs in a second. */
const WAVE_SPEED = 4200;
const point: Point = { x: 0, y: 0, z: 0 };
/** Trees lose leaves and needles, more in wind, and a whole shower when something explodes near them. */
export class Trees {
    /** Those in flames have no green leaves to lose. The match sets it. */
    isAlight: (tree: object) => boolean = () => false;
    private looks = new Map<string, TreeLook | undefined>();
    private shaking = 0;
    constructor(private ctx: VfxContext, private types: LifeTypes, private pictures: Pictures, private scout: Scout, private schedule: Schedule) { }
    update(dt: number, { windSpeed }: Mood): void {
        this.shaking = Math.max(0, this.shaking - dt * MAX_SHAKING);
        for (let i = this.scout.countSearches(TURNS_PER_MINUTE * (1 + Math.min(MAX_WIND, windSpeed) / BREEZE), dt); i > 0; i--) {
            const tile = this.scout.pick(point) ? this.scout.tileAt(point.x, point.z) : undefined;
            const tree = tile && this.findTree(tile);
            const look = tree && this.getLook(tree);
            if (look) {
                this.drop(look, tile!, look.hasSnow && this.ctx.random.chance(0.3), 0);
            }
        }
    }
    /** The wave of an explosion runs through the crowns around it. */
    shake({ x, z, power, kind }: Blast): void {
        const reach = Math.min(MAX_REACH, 1.2 + power * 1.1);
        const tiles = Math.ceil(reach);
        for (let dy = -tiles; dy <= tiles; dy++) {
            for (let dx = -tiles; dx <= tiles; dx++) {
                const distance = Math.hypot(dx, dy);
                if (distance > reach || this.shaking >= MAX_SHAKING) {
                    continue;
                }
                const tile = this.scout.tileAt(x + dx * TILE, z + dy * TILE);
                const tree = tile && this.findTree(tile);
                const look = tree && this.getLook(tree);
                if (look) {
                    this.shaking++;
                    const strength = Math.min(1, power * 0.5 + 0.35) * (1 - (distance / (reach + 1)) * 0.8);
                    const isHot = (kind === "fire" || kind === "nuke") && distance < reach / 2;
                    this.schedule.after((distance * TILE) / WAVE_SPEED, () => this.shower(look, tile!, strength, isHot));
                }
            }
        }
    }
    getLook({ art, rules: { name } }: TreeObject): TreeLook | undefined {
        if (!this.looks.has(name)) {
            const file = this.pictures.find(art.imageName, art.useTheaterExtension);
            const outline = this.pictures.getOutline(art.imageName, art.useTheaterExtension, 0);
            const palette = this.pictures.getPalette(art.paletteType, art.customPaletteName);
            this.looks.set(name, file && outline && palette && {
                outline, centerX: Math.floor(file.width / 2), centerY: Math.floor(file.height / 2),
                ...judgeCrown(file, (index) => palette.getColorAsHex(index)),
            });
        }
        return this.looks.get(name);
    }
    private findTree(tile: GroundTile): TreeObject | undefined {
        return (this.scout.objectsOn(tile) as TreeObject[]).find((object) => object.isTerrain?.() && TREE_NAME.test(object.rules.name) && !this.isAlight(object));
    }
    private shower(look: TreeLook, tile: GroundTile, strength: number, isHot: boolean): void {
        const { random, weather } = this.ctx;
        const isWhite = look.hasSnow || weather.snow > 0.35;
        for (let i = this.ctx.amount(26 * strength); i > 0; i--) {
            this.drop(look, tile, isWhite && random.chance(0.75), strength, isHot && random.chance(0.6));
        }
    }
    /** One leaf or lump of snow comes loose somewhere in the crown. */
    private drop({ outline, centerX, centerY, leaf }: TreeLook, tile: GroundTile, isSnow: boolean, push: number, isBurning: boolean = false): void {
        const { random, particles, kit, ground } = this.ctx;
        const column = random.int(outline.left, outline.right);
        // Leaves of the 3D view: see `FloraModule`.
        if (!outline.has(column) || (!isSnow && (leaf === undefined || (viewFrame.isSolid && !isBurning)))) {
            return;
        }
        const top = outline.topAt(column);
        const row = top + random.next() * (outline.bottomAt(column) - top) * CROWN;
        const side = column - centerX;
        const radius = Math.max(centerX - outline.left, outline.right - centerX);
        // The crown is round: what comes loose at its front lands in front of the trunk.
        const front = random.range(-0.4, 1) * Math.sqrt(Math.max(0, radius * radius - side * side));
        const x = (tile.rx + 0.5) * TILE + (front + side) * RIGHT;
        const z = (tile.ry + 0.5) * TILE + (front - side) * RIGHT;
        const y = ground.groundY(x, z) + Math.max(4, centerY - row + front / 2) * PIXEL_RISE;
        const speed = 170 * push;
        if (isSnow) {
            particles.spawn(this.types.snowLump, x, y, z, random.spread(speed * 0.4), 0, random.spread(speed * 0.4));
        }
        else {
            particles.spawn(isBurning ? kit.ember : this.types.leaves[leaf!], x, y, z,
                random.spread(speed), random.range(0, speed), random.spread(speed));
        }
    }
}
/** Finds out from the colours and the shape of a picture what can fall from a tree. */
export function judgeCrown(file: PictureFile, getColor: (index: number) => number): Crown {
    const { width, height, imageData } = file.getImage(0);
    let count = 0;
    let white = 0;
    let green = 0;
    let warm = 0;
    let brightness = 0;
    let widest = 0;
    let widestRow = 0;
    for (let row = 0; row < height; row++) {
        let first = width;
        let last = -1;
        for (let column = 0; column < width; column++) {
            const index = imageData[column + row * width];
            if (!index) {
                continue;
            }
            first = Math.min(first, column);
            last = column;
            if (row >= height * CROWN) {
                continue;
            }
            const color = getColor(index);
            const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255];
            const isGreen = g > r * 1.08 && g >= b;
            const isWarm = r > g * 1.25 && r > 100;
            count++;
            white += Math.min(r, g, b) > WHITE ? 1 : 0;
            green += isGreen ? 1 : 0;
            warm += isWarm ? 1 : 0;
            brightness += isGreen ? (r + g + b) / 3 : 0;
        }
        if (last - first > widest) {
            widest = last - first;
            widestRow = row;
        }
    }
    const hasSnow = white > count * SNOWY;
    if (green + warm <= (count - white) * LEAFY) {
        return { hasSnow };
    }
    if (widestRow > height * CROWN) {
        return { leaf: LeafKind.Needle, hasSnow };
    }
    return { leaf: warm > green ? LeafKind.Dry : brightness > green * LIGHT ? LeafKind.Light : LeafKind.Green, hasSnow };
}
