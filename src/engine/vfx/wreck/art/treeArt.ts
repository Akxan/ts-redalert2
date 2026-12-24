import { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteRef } from "../../core/SpriteBank";
import type { SourceImage } from "../cut/imageCut";
import type { Foliage } from "../sprites/natureSprites";
import type { AtlasShare } from "./AtlasShare";
import type { GamePalette, ImageFile } from "./ArtSource";
/** A tree, pole or sign of the map as one picture that can fall over. */
export interface TreeArt {
    image: SpriteRef;
    /** Centre of the picture in screen pixels from the foot of the trunk. */
    centerX: number;
    centerY: number;
    /** From the foot to the top, in pixels. */
    height: number;
    /** Pixels above the foot where the trunk breaks. The picture has nothing below it. */
    breaksAt: number;
    width: number;
    foliage: Foliage;
}
const TREE = /^(tree|tibtre)/i;
/** Splinters at the lower end of a broken trunk, in pixels. */
const SPLINTERS = [3, 0, 4, 1, 2, 5, 0, 3, 1, 4];
export function cutTree(name: string, file: ImageFile, palette: GamePalette, share: AtlasShare): TreeArt | undefined {
    const image = file.getImage(0);
    const left = image.x - Math.floor(file.width / 2);
    const top = image.y - Math.floor(file.height / 2);
    const height = Math.max(8, -top);
    // Trees leave a stump, poles and signs give way at the foot.
    const breaksAt = TREE.test(name) ? Math.min(9, Math.floor(height * 0.2)) : 0;
    const canvas = new IndexedCanvas(image.width, image.height);
    canvas.map((x, y) => breaksAt && top + y > SPLINTERS[x % SPLINTERS.length] - breaksAt ? 0 : image.imageData[x + y * image.width]);
    const sprite = share.store("wreck.tree:" + name, [canvas]);
    return sprite && {
        image: sprite, centerX: left + image.width / 2, centerY: top + image.height / 2,
        height, breaksAt, width: image.width, foliage: findFoliage(image, palette),
    };
}
/** Looks at the colours of the crown. */
export function findFoliage(image: SourceImage, palette: GamePalette): Foliage {
    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;
    for (let i = 0; i < image.width * Math.ceil(image.height / 2); i++) {
        if (image.imageData[i]) {
            const color = palette.getColorAsHex(image.imageData[i]);
            red += color >> 16;
            green += (color >> 8) & 255;
            blue += color & 255;
            count++;
        }
    }
    return blue > green * 0.95 && green > 90 * count ? "snowy" : green >= red ? "green" : "dry";
}
