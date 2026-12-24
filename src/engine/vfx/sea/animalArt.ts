import { bayer, IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import type { VfxPalette } from "../core/VfxPalette";
import { VfxRandom } from "../core/VfxRandom";
import { findOutline, foreshorten, type Inks } from "../gore/figureCutter";
import { readAtlas, type Look, type Picture, type PictureFile, type SoldierArt } from "../gore/SoldierArt";
/** Sides from which the game draws its animals. */
export const SIDES = 8;
/** Where the pictures of an animal that swims are in its file. */
export interface SwimFrames {
    readonly start: number;
    /** Of one side. */
    readonly count: number;
    /** Has arms instead of a back and a belly. */
    readonly isSquid: boolean;
}
/** An animal of the sea at the end of its life, from every side. */
export interface AnimalPictures {
    /** A variant for every side, frames from its last movement to the dead body. */
    readonly dying: SpriteRef;
    /** Dead on the water, an image for every side. */
    readonly dead: SpriteRef;
    readonly palette: number;
    /** The same colours without life. */
    readonly pale: number;
}
/** Steps of an arm, from gathered to limp. */
const SPREADS = [0.12, 0.34, 0.2, 0.5, 0.76, 1];
const ARMS = 8;
/** Numbers of the colours that change with the player. */
const isOwnerColor = (color: number) => color >= 16 && color < 32;
/** Makes the pictures of dead animals out of those of living ones. */
export class AnimalArt {
    constructor(private bank: SpriteBank, private palette: VfxPalette, private art: SoldierArt) { }
    /** Undefined if the match has no usable pictures of it. */
    get(look: Look, frames: SwimFrames): AnimalPictures | undefined {
        const { file, colors } = look;
        if (!file || !colors) {
            return undefined;
        }
        const views: Picture[] = [];
        for (let side = 0; side < SIDES; side++) {
            const view = this.art.capture({ name: look.name, file, colors, frame: findFullest(file, frames.start + side * frames.count, frames.count) });
            if (!view) {
                return undefined;
            }
            views.push(view);
        }
        const name = `sea:${look.name}`;
        const { palette, inks } = views[0];
        const draw = frames.isSquid ? () => this.drawSquids(views) : () => this.turnOver(views);
        const isDrawn = this.bank.has(`${name}:dead`);
        const pictures = isDrawn ? undefined : draw();
        const dying = isDrawn ? this.bank.get(`${name}:dying`) : this.bank.capture(`${name}:dying`, pictures!.dying, pictures!.dying.length / SIDES);
        const dead = isDrawn ? this.bank.get(`${name}:dead`) : this.bank.capture(`${name}:dead`, pictures!.dead, 1);
        return dying && dead && { dying, dead, palette, pale: this.bleach(palette, inks) };
    }
    /** First it lies on its side, then its belly shows. */
    private turnOver(views: readonly Picture[]): { dying: IndexedCanvas[]; dead: IndexedCanvas[] } {
        const dying: IndexedCanvas[] = [];
        const dead: IndexedCanvas[] = [];
        views.forEach((view, side) => {
            const random = new VfxRandom(side + 3);
            const swimming = readAtlas(this.bank, view.sprite, 0);
            // On its back it points to the same side as before, so this is the picture for the way that is mirrored up and down.
            const mirrored = readAtlas(this.bank, views[(12 - side) % SIDES].sprite, 0);
            const onItsBack = showBelly(flip(mirrored), view.inks, random);
            dying.push(swimming, wound(foreshorten(swimming, 0.8), view.inks, random), foreshorten(onItsBack, 0.62), onItsBack);
            dead.push(lieInWater(onItsBack, view.inks, 0.66));
        });
        return { dying, dead };
    }
    private drawSquids(views: readonly Picture[]): { dying: IndexedCanvas[]; dead: IndexedCanvas[] } {
        const tones = this.pickTones(views[0]);
        const dying: IndexedCanvas[] = [];
        const dead: IndexedCanvas[] = [];
        for (let side = 0; side < SIDES; side++) {
            SPREADS.forEach((spread, step) => dying.push(drawSquid(tones, side, spread, step)));
            dead.push(dying[dying.length - 1]);
        }
        return { dying, dead };
    }
    /** Colours of an animal from dark to light. */
    private pickTones({ sprite, palette }: Picture): number[] {
        const image = readAtlas(this.bank, sprite, 0);
        const numbers = [...image.data].filter((color) => color && !isOwnerColor(color));
        const light = (color: number) => {
            const hex = this.palette.getColor(palette, color);
            return (hex >> 16) * 0.3 + ((hex >> 8) & 255) * 0.59 + (hex & 255) * 0.11;
        };
        numbers.sort((a, b) => light(a) - light(b));
        return [0.06, 0.3, 0.55, 0.78, 0.96].map((share) => numbers[Math.floor(share * (numbers.length - 1))] ?? 1);
    }
    private bleach(palette: number, inks: Inks): number {
        const kept = new Set([...inks.blood, ...inks.snow, inks.foam]);
        return this.palette.addGamePalette(`sea:pale:${palette}`, (index) => {
            const color = this.palette.getColor(palette, index);
            return kept.has(index) ? color : drainColor(color);
        }) ?? palette;
    }
}
/** The image that shows most of the animal: it dives while it swims. */
function findFullest(file: PictureFile, start: number, count: number): number {
    let best = start;
    let most = 0;
    for (let frame = start; frame < Math.min(start + count, file.numImages); frame++) {
        const pixels = file.getImage(frame).imageData.reduce((sum, color) => sum + (color ? 1 : 0), 0);
        if (pixels > most) {
            most = pixels;
            best = frame;
        }
    }
    return best;
}
/** Grey and a little lighter, like flesh without blood. */
function drainColor(color: number): number {
    const channels = [16, 8, 0].map((shift) => (color >> shift) & 255);
    const light = channels[0] * 0.3 + channels[1] * 0.59 + channels[2] * 0.11;
    return channels.reduce((result, channel, i) => {
        const pale = light * [0.98, 0.98, 0.94][i] + 34;
        return (result << 8) | Math.min(255, Math.round(channel * 0.35 + pale * 0.65));
    }, 0);
}
function flip(image: IndexedCanvas): IndexedCanvas {
    const result = new IndexedCanvas(image.width, image.height);
    result.map((x, y) => image.get(x, image.height - 1 - y));
    return result;
}
/** The upper side is light and shines, with a few wounds. */
function showBelly(image: IndexedCanvas, inks: Inks, random: VfxRandom): IndexedCanvas {
    const result = new IndexedCanvas(image.width, image.height);
    result.map((x, y) => {
        const color = image.get(x, y);
        if (!color) {
            return 0;
        }
        let top = y;
        let bottom = y;
        while (image.get(x, top - 1)) {
            top--;
        }
        while (image.get(x, bottom + 1)) {
            bottom++;
        }
        const depth = (y - top + 0.5) / (bottom - top + 1);
        // Thin parts are fins, they keep their colour.
        return bottom - top < 4 || depth > 0.62 ? color : depth < 0.2 && bottom - top > 5 ? inks.snow[2] : depth < 0.42 ? inks.snow[1] : inks.snow[0];
    });
    return wound(result, inks, random);
}
/** Open flesh with some blood that runs down from it. */
function wound(image: IndexedCanvas, { blood }: Inks, random: VfxRandom): IndexedCanvas {
    const outline = findOutline(image);
    if (outline) {
        const { left, right, top, bottom } = outline;
        for (let i = 0; i < 2; i++) {
            const x = Math.round(left + (right - left) * random.range(0.3, 0.7));
            let y = Math.round(top + (bottom - top) * random.range(0.25, 0.5));
            while (y < bottom && !image.get(x, y)) {
                y++;
            }
            const cover = (px: number, py: number, tone: number) => image.get(px, py) && image.set(px, py, blood[tone]);
            cover(x, y, 1);
            cover(x + 1, y, 2);
            cover(x - 1, y, 2);
            cover(x + 1, y - 1, 3);
            for (let run = random.int(2, 5); run > 0; run--) {
                cover(x + (run > 3 ? 1 : 0), y + run, run > 2 ? 3 : 2);
            }
        }
    }
    return image;
}
/** The lower part only shimmers through the water. */
function lieInWater(image: IndexedCanvas, { foam }: Inks, share: number): IndexedCanvas {
    const outline = findOutline(image);
    const result = new IndexedCanvas(image.width, image.height);
    if (outline) {
        const line = outline.top + Math.ceil((outline.bottom - outline.top + 1) * share);
        result.map((x, y) => {
            const color = image.get(x, y);
            const level = line + ((x >> 2) & 1);
            return y < level ? color : y === level && image.get(x, y - 1) && x % 5 < 3 ? foam
                : y > level && color && bayer(x, y) < 0.5 - (y - level) * 0.12 ? color : 0;
        });
    }
    return result;
}
/** Seen from above at the angle of the game. `spread` 0 = all arms trail behind, 1 = they lie limp to all sides. */
function drawSquid([outline, dark, middle, light, shine]: readonly number[], side: number, spread: number, step: number): IndexedCanvas {
    const canvas = new IndexedCanvas(92, 62);
    const random = new VfxRandom(side * 7 + 1);
    // Side 0 swims to the upper right, the next ones follow clockwise.
    const heading = (side / SIDES) * Math.PI * 2 - Math.PI / 4;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    const put = (along: number, across: number, radius: number, color: number, rise: number = 0) => {
        const x = 46 + along * cos - across * sin;
        const y = 31 + (along * sin + across * cos) * 0.56 - rise;
        if (radius < 0.8) {
            canvas.set(x, y, color);
        }
        else {
            canvas.ellipse(x + 0.5, y + 0.5, radius, radius * 0.75, color);
        }
    };
    interface Joint { along: number; across: number; radius: number; }
    const arms: Joint[][] = [];
    for (let arm = 0; arm < ARMS; arm++) {
        const place = (arm / (ARMS - 1)) * 2 - 1;
        const isLong = arm === 2 || arm === 5;
        const length = isLong ? 21 : 14 + (arm % 3);
        const bend = random.spread(0.16) * spread + Math.sin(step * 2.1 + arm * 1.7) * 0.05;
        let angle = Math.PI + place * (0.25 + 1.7 * spread);
        let along = -5;
        let across = place * 4.5;
        const joints: Joint[] = [];
        for (let i = 0; i < length; i++) {
            joints.push({ along, across, radius: isLong && i > length - 4 ? 1.7 : 2.1 - (i / length) * 1.6 });
            along += Math.cos(angle) * 1.75;
            across += Math.sin(angle) * 1.75;
            angle += bend + Math.sin(i * 0.55 + arm * 2.3) * 0.17 * (0.4 + spread);
        }
        arms.push(joints);
    }
    for (const joints of arms) {
        joints.forEach(({ along, across, radius }) => put(along, across, radius + 0.7, outline, -1));
    }
    for (const joints of arms) {
        joints.forEach(({ along, across, radius }, i) => put(along, across, radius, i % 5 === 3 ? dark : middle));
        joints.forEach(({ along, across }, i) => i % 2 === 0 && i < joints.length - 2 && put(along, across, 0.5, i % 4 ? light : shine, 1));
    }
    // The body is a long sack that ends in a point, with a fin on both sides.
    for (const [grow, color, rise] of [[1, outline, -1], [0, dark, 0], [-1.5, middle, 1], [-3.2, light, 2]] as const) {
        for (let along = -5; along <= 20; along += 0.5) {
            const share = (along + 5) / 25;
            const half = 7 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.3 + share * 0.7)), 0.7) + grow;
            const fin = grow > -1 && share > 0.55 && share < 0.92 ? 4 * (1 - Math.abs(share - 0.72) / 0.2) : 0;
            for (let across = -half - fin; across <= half + fin; across += 0.6) {
                put(along, across, 0.5, Math.abs(across) > half ? (grow > 0 ? outline : dark) : color, rise);
            }
        }
    }
    for (let i = 0; i < 5; i++) {
        put(i * 3 - 1, random.spread(1.6), 0.5, shine, 3);
    }
    for (const across of [-5, 5]) {
        put(-3, across, 1.6, shine, 2);
        put(-3, across, 0.5, outline, 2);
    }
    return canvas;
}
