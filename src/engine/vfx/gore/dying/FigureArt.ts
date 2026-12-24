import { SequenceType } from "@/game/art/SequenceType";
import type { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { SpriteFlag } from "../../core/SpriteBatch";
import { foreshorten, Limb, type Inks } from "../figureCutter";
import type { ImageSource, Look, Picture, SoldierArt } from "../SoldierArt";
import { crop, wade, type Cutout } from "./figureShapes";
import { PictureSheet } from "./PictureSheet";
import { Gesture, GESTURES, Lay, POSTURES } from "./postures";
import { sprawl, UPRIGHT } from "./sprawl";
/** One image of a soldier and where it belongs. */
export interface Figure extends Picture {
    readonly image: number;
    readonly flags: number;
    /** Middle of the image: pixels to the right of and below the place on the ground where he stands or lies. */
    readonly dx: number;
    readonly dy: number;
    /** It shines by itself. */
    readonly glows?: boolean;
}
/** How somebody lies. */
interface Posture {
    readonly lay: Lay;
    /** Direction of the head in eighths of a turn, 0 = to the right. */
    readonly eighth: number;
    readonly lost: string;
}
/** A picture as it was drawn. */
interface Print {
    readonly name: string;
    readonly key: string;
    readonly canvas: IndexedCanvas;
    readonly sprite: SpriteRef;
    readonly image: number;
    readonly dx: number;
    readonly dy: number;
    readonly posture?: Posture;
}
type Drawer = (source: ImageSource) => Cutout | undefined;
const NOBODY: Look = { name: "", animal: false, owner: 0x808080, sequences: new Map() };
const REAR = 0;
const FRONT = 4;
const OTHER_SIDE: Partial<Record<Limb, Limb>> = {
    [Limb.LeftArm]: Limb.RightArm, [Limb.RightArm]: Limb.LeftArm, [Limb.LeftLeg]: Limb.RightLeg, [Limb.RightLeg]: Limb.LeftLeg,
};
const SIDE = 6;
/** An animal lies the way its own death ends. */
const LAID_ANIMAL: Record<Lay, SequenceType> = {
    [Lay.Back]: SequenceType.Die1, [Lay.Belly]: SequenceType.Die2, [Lay.Flung]: SequenceType.Die1, [Lay.Curled]: SequenceType.Die2,
    [Lay.Crawling]: SequenceType.Die2,
};
const EIGHTH = Math.PI / 4;
/** Eighths of a turn. A body that points straight towards the viewer looks like one that stands. */
const STEEPEST = 1.5;
/** Depth of a lying body on the screen compared to its length, and how much less that is for each eighth it is turned: then its length runs into the depth. */
const THICKNESS = 0.72;
const FORESHORTENING = 0.1;
/** Height of an animal that lies on its side, compared to one that stands. */
const FALLEN = 0.8;
/** Pictures of bodies that stay in the atlas, all together and of one kind of soldier. */
const MAX_KEPT = 320;
const MAX_KEPT_PER_KIND = 28;
/**
 * Pictures for the moments between life and death: standing, kneeling, lying in every direction, with limbs missing.
 * They are made of the images that every soldier has, when they are needed.
 */
export class FigureArt {
    /** Arms and legs stay the way the game draws them, for weak devices. */
    isPlain = false;
    private sheet?: PictureSheet;
    /** Undefined = he has no such image. */
    private prints = new Map<string, Print | undefined>();
    private shown = new Map<number, Print>();
    private kept = new Map<string, Print[]>();
    private keptCount = 0;
    /** For the case that the atlas is full. */
    private last: Figure;
    constructor(private bank: SpriteBank, private art: SoldierArt) {
        const { palette, inks, read } = art.openStandIn(NOBODY);
        const { image, dx, dy } = crop(read(SequenceType.Ready, 0, 0)!)!;
        this.last = { sprite: bank.capture("figure", [image])!, palette, inks, image: 0, flags: SpriteFlag.None, dx, dy };
    }
    /** Takes its part of the atlas, after everybody else has got what they need. */
    prepare(): void {
        if (!this.sheet) {
            this.sheet = new PictureSheet(this.bank);
            // The first pictures take by far the longest. No fight should have to wait for them.
            [Lay.Back, Lay.Belly].forEach((lay) => this.lying(NOBODY, 1, 0, lay, [Limb.LeftArm], 0));
        }
    }
    nextFrame(): void {
        this.sheet?.nextFrame();
    }
    /** Somebody shows it in this frame. */
    hold({ sprite, image }: Figure): void {
        if (sprite === this.sheet?.sprite) {
            this.sheet.hold(image);
        }
    }
    /**
     * For bodies that stay longer than the pictures of a moment do.
     * @returns The most similar one that is there if there is no room for more, undefined if there is none
     */
    keep(figure: Figure): Figure | undefined {
        const print = figure.sprite === this.sheet?.sprite ? this.shown.get(figure.image) : undefined;
        if (!print) {
            return figure;
        }
        const album = this.kept.get(print.name) ?? [];
        this.kept.set(print.name, album);
        const own = album.find(({ key }) => key === print.key) ?? this.store(album, print);
        const { sprite, dx, dy } = own ?? findSimilar(album, print.posture) ?? {};
        return sprite && { ...figure, sprite, image: 0, dx: figure.flags & SpriteFlag.FlipX ? -dx! : dx!, dy: dy! };
    }
    /** Number of images of a sequence for one direction, 0 if he has none. */
    count({ sequences, file }: Look, type: SequenceType): number {
        return file ? sequences.get(type)?.frameCount ?? 0 : 0;
    }
    /** An image of the game, or him standing there if it is missing. */
    pose(look: Look, type: SequenceType, facing: number, frame: number = 0): Figure {
        const draw = (source: ImageSource, shown: SequenceType, index: number) => {
            const image = source.read(shown, facing, index);
            return image && crop(image);
        };
        return this.find(look, `${type}:${facing}:${frame}`, (source) => draw(source, type, frame)) ??
            this.get(look, `${SequenceType.Ready}:${facing}:0`, (source) => draw(source, SequenceType.Ready, 0));
    }
    /** The same with other arms and legs: raised, limp or missing. */
    gesture(look: Look, gesture: Gesture, type: SequenceType, facing: number, frame: number, lost: readonly Limb[]): Figure {
        if (this.isPlain && !lost.length) {
            return this.pose(look, type, facing, frame);
        }
        return this.get(look, `moved:${gesture}:${type}:${facing}:${frame}:${lost}`, (source) => {
            const image = source.read(type, facing, frame) ?? source.read(SequenceType.Ready, facing, 0);
            return image && moveLimbs(image, gesture, lost, source.inks, facing);
        });
    }
    /** In the water up to a height in pixels. */
    wading(look: Look, gesture: Gesture, facing: number, depth: number): Figure {
        return this.get(look, `wading:${gesture}:${facing}:${depth}`, (source) => {
            const image = source.read(SequenceType.Ready, facing, 0);
            const body = image && moveLimbs(image, gesture, [], source.inks, facing);
            const seen = body && crop(wade(body.image, depth, source.inks));
            return seen && { image: seen.image, dx: body.dx + seen.dx, dy: body.dy + seen.dy };
        });
    }
    /**
     * On the ground.
     * @param headX Direction of the head on the map
     * @param variety Any whole number, to choose between similar pictures
     */
    lying(look: Look, headX: number, headZ: number, lay: Lay, lost: readonly Limb[], variety: number): Figure {
        const angle = Math.atan2(headX + headZ, headX - headZ) / EIGHTH;
        // To the left is the mirror image of to the right.
        const isMirrored = Math.abs(angle) > 2;
        if (look.animal) {
            const figure = this.lyingAnimal(look, LAID_ANIMAL[lay]);
            return isMirrored ? mirror(figure) : figure;
        }
        const right = isMirrored ? Math.sign(angle) * 4 - angle : angle;
        const eighth = Math.sign(right) * Math.min(STEEPEST, Math.round(Math.abs(right)));
        const posture = { lay, eighth, lost: `${lost}` };
        const choice = variety % POSTURES[lay].length;
        const isFromBehind = lay === Lay.Belly || lay === Lay.Crawling;
        const figure = this.get(look, `lying:${lay}:${choice}:${eighth}:${lost}`, (source) => {
            const image = source.read(SequenceType.Ready, isFromBehind ? REAR : FRONT, 0);
            const standing = image && crop(image);
            const view = { angle: eighth * EIGHTH, thickness: THICKNESS - FORESHORTENING * Math.abs(eighth), isFromBehind };
            return standing && crop(sprawl(standing.image, POSTURES[lay][choice], getSeen(lost, isFromBehind), source.inks, view), true);
        }, posture);
        return isMirrored ? mirror(figure) : figure;
    }
    private lyingAnimal(look: Look, type: SequenceType): Figure {
        const last = this.count(look, type) - 1;
        const posture = { lay: Lay.Back, eighth: 0, lost: "" };
        const fallen = last > 0 ? this.find(look, `lying:${type}`, (source) => {
            const image = source.read(type, 0, last);
            return image && crop(image, true);
        }, posture) : undefined;
        return fallen ?? this.get(look, "lying", (source) => {
            const image = source.read(SequenceType.Ready, SIDE, 0);
            return image && crop(foreshorten(image, FALLEN), true);
        }, posture);
    }
    /** Made of the drawn figure if he does not have what it takes. */
    private get(look: Look, key: string, draw: Drawer, posture?: Posture): Figure {
        return this.find(look, key, draw, posture) ?? this.print(this.art.openStandIn(look), key, draw, posture) ?? this.last;
    }
    private find(look: Look, key: string, draw: Drawer, posture?: Posture): Figure | undefined {
        return look.file && this.print(this.art.open(look), key, draw, posture);
    }
    private print(source: ImageSource, key: string, draw: Drawer, posture?: Posture): Figure | undefined {
        const { name, palette, inks } = source;
        const id = `${name}:${key}`;
        if (!this.prints.has(id)) {
            const cutout = draw(source);
            const print = cutout && this.show(name, key, cutout, posture);
            if (cutout && !print) {
                return undefined;
            }
            this.prints.set(id, print);
        }
        const print = this.prints.get(id);
        if (!print) {
            return undefined;
        }
        const { sprite, image, dx, dy } = print;
        const figure = { sprite, palette, inks, image, flags: SpriteFlag.None, dx, dy };
        this.hold(figure);
        return figure;
    }
    /** Puts a picture into the sheet, or into the atlas if it is too large for it. */
    private show(name: string, key: string, { image: canvas, dx, dy }: Cutout, posture?: Posture): Print | undefined {
        const { sheet, shown, prints } = this;
        const id = `${name}:${key}`;
        const image = sheet?.put(canvas, () => prints.delete(id));
        if (image === undefined) {
            const album = this.kept.get(name) ?? [];
            this.kept.set(name, album);
            return this.store(album, { name, key, canvas, sprite: this.last.sprite, image: 0, dx, dy, posture });
        }
        const print = { name, key, canvas, sprite: sheet!.sprite!, image, dx, dy, posture };
        shown.set(image, print);
        return print;
    }
    private store(album: Print[], print: Print): Print | undefined {
        const { name, key, canvas } = print;
        const hasRoom = this.keptCount < MAX_KEPT && album.length < MAX_KEPT_PER_KIND;
        const sprite = hasRoom ? this.bank.capture(`figure:${name}:${key}`, [canvas]) : undefined;
        if (!sprite) {
            return undefined;
        }
        const stored = { ...print, sprite, image: 0 };
        album.push(stored);
        this.keptCount++;
        return stored;
    }
}
/** Limbs are named by their side in the picture from the front. */
function getSeen(limbs: readonly Limb[], isFromBehind: boolean): readonly Limb[] {
    return isFromBehind ? limbs.map((limb) => OTHER_SIDE[limb] ?? limb) : limbs;
}
/** He still stands on the same spot afterwards, whatever his legs do. */
function moveLimbs(image: IndexedCanvas, gesture: Gesture, lost: readonly Limb[], inks: Inks, facing: number): Cutout | undefined {
    const standing = crop(image);
    if (!standing) {
        return undefined;
    }
    const isFromBehind = facing < 2 || facing > 6;
    const view = { angle: UPRIGHT, thickness: 1, isFromBehind };
    const moved = crop(sprawl(standing.image, GESTURES[gesture], getSeen(lost, isFromBehind), inks, view));
    return moved && { image: moved.image, dx: standing.dx + moved.dx, dy: standing.dy + (standing.image.height - moved.image.height) / 2 };
}
export function mirror(figure: Figure): Figure {
    return { ...figure, flags: figure.flags ^ SpriteFlag.FlipX, dx: -figure.dx };
}
function findSimilar(album: readonly Print[], posture?: Posture): Print | undefined {
    const rate = ({ posture: other }: Print) => !posture || !other ? -100 : (other.lost === posture.lost ? 8 : 0) +
        (other.lay === posture.lay ? 2 : 0) - Math.abs(other.eighth - posture.eighth);
    return album.reduce<Print | undefined>((best, one) => (!best || rate(one) > rate(best) ? one : best), undefined);
}
