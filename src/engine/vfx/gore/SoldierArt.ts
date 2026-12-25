import { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { ATLAS_WIDTH } from "../core/SpriteBank";
import type { VfxPalette } from "../core/VfxPalette";
import { RAMPS } from "../core/VfxPalette";
import { VfxRandom } from "../core/VfxRandom";
import { SequenceType } from "@/game/art/SequenceType";
import {
    behead, countPixels, coverWithSnow, crush, cutAnimal, cutHuman, foreshorten, isWide, layDown, SNOW_STAGES, submerge,
    type Inks,
} from "./figureCutter";
import { standOnMiddle } from "./dying/figureShapes";
import { drawChute, drawStandIn, MASTER_INKS } from "./goreSprites";
import { emptyChute } from "./parachute";
/** An image file of the game as far as it matters here. */
export interface PictureFile {
    readonly width: number;
    readonly height: number;
    readonly numImages: number;
    getImage(index: number): { x: number; y: number; width: number; height: number; imageData: Uint8Array };
}
export interface Sequence {
    startFrame: number;
    frameCount: number;
    facingMult: number;
}
/** The colours of the game that belong to a picture. */
export interface ColorSource {
    /** Equal names have equal colours, apart from those of the player. */
    readonly name: string;
    /** 0xRRGGBB, left out for pictures without player colours. */
    readonly owner?: number;
    create(): { getColorAsHex(index: number): number };
}
/** How a soldier looks, read from the match. */
export interface Look {
    readonly name: string;
    readonly animal: boolean;
    readonly file?: PictureFile;
    readonly sequences: ReadonlyMap<SequenceType, Sequence>;
    readonly colors?: ColorSource;
    /** Player colour for the drawn stand-in. */
    readonly owner: number;
    /** For people who are not in the files of the game, like the crews of vehicles. */
    readonly drawn?: () => IndexedCanvas;
    /** Name in the rules of one of the dead who walk again. */
    readonly risen?: string;
    /** Weight compared to a man, left out for 1. */
    readonly heft?: number;
}
/** One image as the match shows it. */
export interface ShownPicture {
    readonly name: string;
    readonly file: PictureFile;
    readonly frame: number;
    readonly colors: ColorSource;
}
/** An image in the effect atlas. */
export interface Picture {
    readonly sprite: SpriteRef;
    readonly palette: number;
    readonly inks: Inks;
}
/** The images of a soldier with his colours, the middle of each is the place where he stands. */
export interface ImageSource {
    /** Equal names have equal images. */
    readonly name: string;
    readonly palette: number;
    readonly inks: Inks;
    /** Undefined if there is no such image. */
    read(type: SequenceType, facing: number, frame: number): IndexedCanvas | undefined;
}
/** An empty parachute in the effect atlas. */
export interface Chute {
    /** Views while it comes down, one after another. */
    readonly flutter: SpriteRef;
    /** What stays on the ground. */
    readonly cloth: SpriteRef;
    readonly palette: number;
    /** Pixels from the place of the picture in the match up to the middle of the views. */
    readonly rise: number;
    /** The same for a parachute whose cords still hold somebody: so much less. */
    readonly gap: number;
}
/** Palette row of a game picture and the colour numbers that were freed in it for blood and snow. */
interface ColorTable {
    readonly row: number;
    readonly inks: Inks;
    readonly numbers: Uint8Array;
}
type Dye = "charred" | "slimy";
type Shape = "limbs" | "lying" | "headless" | "crushed" | "fall" | "last";
const MAX_LOOKS = 40;
const MAX_TABLES = 14;
const PLAYER_COLORS = 16;
const LIMB_VIEWS = [1, 0.7, 0.42];
/** Lying on the back with the head to the right, seen from two sides. Mirrored they make four. */
const LYING_ANGLES = [0.42, -0.36];
/** The game draws soldiers a little brighter than the ground, but not its animations. */
const SOLDIER_BRIGHTNESS = 1.08;
const FRONT = 4;
const SIDE = 6;
/**
 * Pictures of dead soldiers, cut out of the game's own images when they are first needed.
 * Whatever is missing is replaced by a drawn stand-in, so every call returns something.
 */
export class SoldierArt {
    private looks = new Set<string>();
    private refused = new Set<string>();
    private tables = new Map<string, ColorTable>();
    private numbers = new Map<string, { inks: Inks; numbers: Uint8Array }>();
    private dyedRows = new Map<Inks, Map<Dye, number>>();
    private chutes = new Map<string, Omit<Chute, "palette"> | undefined>();
    constructor(private bank: SpriteBank, private palette: VfxPalette) { }
    /** Variants are the parts in the order of `Limb`, frames the views while they tumble. */
    limbs(look: Look): Picture {
        return this.find(look, "limbs");
    }
    lying(look: Look): Picture {
        return this.find(look, "lying");
    }
    headless(look: Look): Picture {
        return this.find(look, "headless");
    }
    crushed(look: Look): Picture {
        return this.find(look, "crushed");
    }
    /** The whole death sequence, or undefined if there is none. */
    fall(look: Look): Picture | undefined {
        return this.tryFind(look, "fall");
    }
    /** End of the death sequence, a lying body if there is none. */
    last(look: Look): Picture {
        return this.tryFind(look, "last") ?? this.lying(look);
    }
    /** Copy of what the match shows, like the bodies it leaves behind. */
    capture({ name, file, frame, colors }: ShownPicture): Picture | undefined {
        const key = `gore:${name}:${frame}`;
        const table = this.getTable(colors);
        if (!table || this.refused.has(key)) {
            return undefined;
        }
        if (!this.bank.has(key)) {
            const canvas = readImage(file, frame, table.numbers);
            if (!canvas || !this.bank.capture(key, [canvas])) {
                this.refused.add(key);
                return undefined;
            }
        }
        return { sprite: this.bank.get(key), palette: table.row, inks: table.inks };
    }
    /** A parachute like the one the match shows, or a drawn one, after its soldier is gone. */
    chute(shown?: ShownPicture): Chute | undefined {
        const table = shown && this.getTable(shown.colors);
        const own = shown && table && this.cutChute(shown.name, () => readImage(shown.file, shown.frame, table.numbers));
        if (own) {
            return { ...own, palette: table.row };
        }
        const drawn = this.cutChute("drawn-chute", drawChute);
        return drawn && { ...drawn, palette: this.palette.row("master") };
    }
    /** The same picture below snow: `SNOW_STAGES` frames for each of its images. */
    snowed({ sprite, inks }: Picture): SpriteRef | undefined {
        return this.derive(sprite, "snow", SNOW_STAGES,
            (image, stage, random) => coverWithSnow(image, stage + 1, inks, random));
    }
    /** The same picture, floating in water. */
    afloat({ sprite, inks }: Picture): SpriteRef | undefined {
        return this.derive(sprite, "wet", 1, (image) => submerge(image, inks));
    }
    /** Palette row that shows a picture as if it were charred. */
    charred(picture: Picture): number {
        return this.dye(picture, "charred", CHARCOAL, "oil");
    }
    /** The same for somebody who dissolves into slime. */
    slimy(picture: Picture): number {
        return this.dye(picture, "slimy", SLIME, "acid-slime");
    }
    /** Images for new pictures of a soldier. */
    open(look: Look): ImageSource {
        const { file, colors, sequences, name } = look;
        const table = file && colors && this.getTable(colors);
        if (!table) {
            return this.openStandIn(look);
        }
        const { row, inks, numbers } = table;
        return {
            name, palette: row, inks,
            read: (type, facing, frame) => {
                const sequence = sequences.get(type);
                return sequence && frame < sequence.frameCount
                    ? readImage(file, sequence.startFrame + sequence.facingMult * facing + frame, numbers) : undefined;
            },
        };
    }
    /** The drawn figure instead of the images of a soldier. */
    openStandIn({ animal, owner }: Look): ImageSource {
        return {
            name: animal ? "animal" : "human", palette: this.palette.teamRow(owner), inks: MASTER_INKS,
            read: () => standOnMiddle(drawStandIn(animal)),
        };
    }
    /** Player colours are gone afterwards, so one row is enough for all of them. */
    private dye({ palette, inks }: Picture, dye: Dye, tones: readonly number[], fallback: string): number {
        const rows = this.dyedRows.get(inks) ?? new Map<Dye, number>();
        this.dyedRows.set(inks, rows);
        let row = rows.get(dye);
        if (row === undefined) {
            const kept = new Set([...inks.snow, inks.foam]);
            row = this.palette.addGamePalette(`gore:${dye}:${this.dyedRows.size}`, (index) => {
                const color = this.palette.getColor(palette, index);
                return kept.has(index) ? color : pickTone(color, tones);
            }) ?? this.palette.row(fallback);
            rows.set(dye, row);
        }
        return row;
    }
    private find(look: Look, shape: Shape): Picture {
        return this.tryFind(look, shape) ?? this.standIn(look, shape);
    }
    private tryFind(look: Look, shape: Shape): Picture | undefined {
        const key = `gore:${look.name}:${shape}`;
        if (!look.file || !look.colors || this.refused.has(key)) {
            return undefined;
        }
        const table = this.getTable(look.colors);
        if (!table) {
            return undefined;
        }
        if (!this.bank.has(key)) {
            const images = this.canAdd(look) ? this.cut(look, shape, table) : undefined;
            if (!images || !this.bank.capture(key, images, getFrames(shape, images.length))) {
                this.refused.add(key);
                return undefined;
            }
        }
        return { sprite: this.bank.get(key), palette: table.row, inks: table.inks };
    }
    private cutChute(name: string, read: () => IndexedCanvas | undefined): Omit<Chute, "palette"> | undefined {
        if (!this.chutes.has(name)) {
            const image = read();
            const empty = image && emptyChute(image);
            const flutter = empty && this.bank.capture(`gore:${name}:flutter`, empty.flutter);
            const cloth = empty && this.bank.capture(`gore:${name}:cloth`, [empty.cloth]);
            this.chutes.set(name, flutter && cloth && { flutter, cloth, rise: empty.rise, gap: empty.gap });
        }
        return this.chutes.get(name);
    }
    private canAdd(look: Look): boolean {
        if (this.looks.size >= MAX_LOOKS && !this.looks.has(look.name)) {
            return false;
        }
        this.looks.add(look.name);
        return true;
    }
    private cut(look: Look, shape: Shape, table: ColorTable): IndexedCanvas[] | undefined {
        const { file, sequences } = look;
        if (shape === "fall" || shape === "last") {
            const sequence = sequences.get(SequenceType.Die1);
            if (!sequence || sequence.frameCount < 2) {
                return undefined;
            }
            const images: IndexedCanvas[] = [];
            for (let frame = shape === "fall" ? 0 : sequence.frameCount - 1; frame < sequence.frameCount; frame++) {
                const image = readImage(file!, sequence.startFrame + frame, table.numbers);
                if (!image) {
                    return undefined;
                }
                images.push(image);
            }
            return images;
        }
        const ready = sequences.get(SequenceType.Ready) ?? sequences.get(SequenceType.Guard);
        const facing = look.animal ? SIDE : FRONT;
        const image = readImage(file!, (ready?.startFrame ?? 0) + (ready?.facingMult ?? 1) * facing, table.numbers);
        return image && createShape(image, shape, look.animal || isWide(image), table.inks);
    }
    private standIn(look: Look, shape: Shape): Picture {
        const name = `gore:${look.drawn ? look.name : look.animal ? "animal" : "human"}:${shape}`;
        let sprite = this.bank.has(name) ? this.bank.get(name) : undefined;
        if (!sprite) {
            const images = createShape(look.drawn?.() ?? drawStandIn(look.animal), shape, look.animal, MASTER_INKS)!;
            sprite = this.bank.capture(name, images, getFrames(shape, images.length));
            sprite ??= this.bank.leaveOut(name, images.length, getFrames(shape, images.length));
        }
        return { sprite, palette: this.palette.teamRow(look.owner), inks: MASTER_INKS };
    }
    private derive(sprite: SpriteRef, suffix: string, frames: number,
        change: (image: IndexedCanvas, frame: number, random: VfxRandom) => IndexedCanvas): SpriteRef | undefined {
        const name = `${sprite.name}:${suffix}`;
        if (this.bank.has(name)) {
            return this.bank.get(name);
        }
        if (this.refused.has(name)) {
            return undefined;
        }
        const images: IndexedCanvas[] = [];
        for (let i = 0; i < sprite.x.length; i++) {
            const image = readAtlas(this.bank, sprite, i);
            for (let frame = 0; frame < frames; frame++) {
                images.push(change(image, frame, VfxRandom.fromName(name + i)));
            }
        }
        const result = this.bank.capture(name, images, frames);
        if (!result) {
            this.refused.add(name);
        }
        return result;
    }
    private getTable(colors: ColorSource): ColorTable | undefined {
        const key = `gore:${colors.name}:${colors.owner ?? "plain"}`;
        let table = this.tables.get(key);
        if (!table && this.tables.size < MAX_TABLES) {
            const source = colors.create();
            const brightness = colors.owner === undefined ? 1 : SOLDIER_BRIGHTNESS;
            const getColor = (index: number) => brighten(source.getColorAsHex(index), brightness);
            let free = this.numbers.get(colors.name);
            if (!free) {
                free = freeNumbers(getColor);
                this.numbers.set(colors.name, free);
            }
            const { inks, numbers } = free;
            const extra = new Map<number, number>();
            inks.blood.forEach((number, i) => extra.set(number, RAMPS.red[i]));
            inks.snow.forEach((number, i) => extra.set(number, RAMPS.snow[i + 2]));
            extra.set(inks.foam, RAMPS.blue[4]);
            const row = this.palette.addGamePalette(key, (index) => extra.get(index) ?? getColor(index));
            if (row !== undefined) {
                table = { row, inks, numbers };
                this.tables.set(key, table);
            }
        }
        return table;
    }
}
function getFrames(shape: Shape, images: number): number {
    return shape === "limbs" ? LIMB_VIEWS.length : shape === "fall" ? images : 1;
}
function createShape(image: IndexedCanvas, shape: Shape, animal: boolean, inks: Inks): IndexedCanvas[] | undefined {
    const random = VfxRandom.fromName(shape);
    const lay = (figure: IndexedCanvas, angle: number, thickness?: number) =>
        animal ? foreshorten(figure, thickness ? 0.5 : 0.8) : layDown(figure, angle, thickness);
    switch (shape) {
        case "limbs": {
            const parts = animal ? cutAnimal(image, inks) : cutHuman(image, inks);
            return parts?.flatMap((part) => LIMB_VIEWS.map((factor) => foreshorten(part, factor)));
        }
        case "headless":
            return LYING_ANGLES.map((angle) => lay(animal ? image : behead(image, inks), angle));
        case "crushed":
            return LYING_ANGLES.map((angle) => crush(lay(image, angle, 0.5), inks, random));
        default:
            return LYING_ANGLES.map((angle) => lay(image, angle));
    }
}
/** Whole picture of the file with its centre where the game has it. Undefined if there is nothing on it. */
function readImage(file: PictureFile, frame: number, numbers: Uint8Array): IndexedCanvas | undefined {
    if (!(frame >= 0 && frame < file.numImages)) {
        return undefined;
    }
    const image = file.getImage(frame);
    const { width, height, imageData } = image;
    const canvas = new IndexedCanvas(file.width + (file.width & 1), file.height + (file.height & 1));
    const left = image.x + (file.width & 1);
    const top = image.y + (file.height & 1);
    for (let i = 0; i < width * height && i < imageData.length; i++) {
        const color = imageData[i];
        if (color) {
            canvas.set(left + (i % width), top + Math.floor(i / width), numbers[color]);
        }
    }
    return countPixels(canvas) ? canvas : undefined;
}
/** Copy of an image in the atlas, with room around it. */
export function readAtlas(bank: SpriteBank, sprite: SpriteRef, index: number): IndexedCanvas {
    const image = new IndexedCanvas(sprite.w[index] + 2, sprite.h[index] + 4);
    image.map((x, y) => {
        const inside = x > 0 && y > 1 && x <= sprite.w[index] && y <= sprite.h[index] + 1;
        return inside ? bank.data[sprite.x[index] + x - 1 + (sprite.y[index] + y - 2) * ATLAS_WIDTH] : 0;
    });
    return image;
}
/** Finds colours that have a twin and frees them, so that blood and snow fit into the palette of the game. */
function freeNumbers(getColor: (index: number) => number): { inks: Inks; numbers: Uint8Array } {
    const numbers = Uint8Array.from({ length: 256 }, (_, index) => index);
    const isPlayerColor = (index: number) => index >= PLAYER_COLORS && index < PLAYER_COLORS * 2;
    const colors = Array.from({ length: 256 }, (_, index) => getColor(index));
    const pairs: [number, number, number][] = [];
    for (let a = 255; a > 0; a--) {
        let twin = 0;
        let least = Infinity;
        for (let b = 1; b < a && !isPlayerColor(a); b++) {
            const distance = isPlayerColor(b) ? Infinity : compareColors(colors[a], colors[b]);
            if (distance < least) {
                least = distance;
                twin = b;
            }
        }
        if (twin) {
            pairs.push([least, a, twin]);
        }
    }
    pairs.sort((one, other) => one[0] - other[0]);
    const freed: number[] = [];
    const kept = new Set<number>();
    for (const [, number, twin] of pairs) {
        if (freed.length < 8 && !kept.has(number) && !freed.includes(twin)) {
            freed.push(number);
            kept.add(twin);
            numbers[number] = twin;
        }
    }
    return { numbers, inks: { blood: freed.slice(0, 4), snow: freed.slice(4, 7), foam: freed[7] } };
}
function compareColors(a: number, b: number): number {
    return ((a >> 16) - (b >> 16)) ** 2 + (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 + ((a & 255) - (b & 255)) ** 2;
}
function brighten(color: number, factor: number): number {
    const channel = (shift: number) => Math.min(255, Math.round(((color >> shift) & 255) * factor));
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
const CHARCOAL = [RAMPS.ink[0], RAMPS.smoke[0], RAMPS.smoke[1], RAMPS.smoke[1], RAMPS.smoke[2], RAMPS.smoke[3], RAMPS.smoke[4]];
const SLIME = [0x120b0c, 0x2a1a12, 0x4a3414, 0x6b5a16, RAMPS.olive[4], RAMPS.olive[5], 0xe6f26a];
function pickTone(color: number, tones: readonly number[]): number {
    const light = (((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11) / 255;
    return tones[Math.min(tones.length - 1, Math.floor(Math.pow(light, 0.8) * tones.length))];
}
