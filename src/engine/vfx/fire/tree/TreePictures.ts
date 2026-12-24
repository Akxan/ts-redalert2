import { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteRef } from "../../core/SpriteBank";
import type { VfxContext } from "../../core/VfxContext";
import { VfxRandom } from "../../core/VfxRandom";
import type { ArtSource, ObjectLook } from "../../wreck/art/ArtSource";
import { AtlasShare } from "../../wreck/art/AtlasShare";
import { GamePalettes } from "../../wreck/art/GamePalettes";
import { createCharMap, type FlameSpot } from "./charMap";
/** Pixels of the atlas for trees that burn, enough for all types of a map. */
const ATLAS_SHARE = 700000;
export interface TreePicture {
    /** For a batch with the burn painter. */
    image: SpriteRef;
    row: number;
    /** Centre of the picture in pixels to the right of the foot of the trunk and above it. */
    centerX: number;
    centerY: number;
    height: number;
    width: number;
    spots: readonly FlameSpot[];
}
/** Pictures of the trees together with the way they burn, made when a type burns for the first time. */
export class TreePictures {
    private pictures = new Map<string, TreePicture | undefined>();
    private share: AtlasShare;
    private palettes: GamePalettes;
    constructor(ctx: VfxContext, private source: ArtSource) {
        this.share = new AtlasShare(ctx.sprites, ATLAS_SHARE);
        this.palettes = new GamePalettes(ctx.palette, source);
    }
    /** Undefined if the picture is missing or empty in the files of the player or there is no room for it. */
    get(look: ObjectLook): TreePicture | undefined {
        const { imageName } = look;
        if (!this.pictures.has(imageName)) {
            this.pictures.set(imageName, this.create(look));
        }
        return this.pictures.get(imageName);
    }
    private create(look: ObjectLook): TreePicture | undefined {
        const file = this.source.getImage(look);
        const row = this.palettes.getRow(look);
        if (!file || row === undefined) {
            return undefined;
        }
        const { width, height, x: left, y: top, imageData } = file.getImage(0);
        const picture = new IndexedCanvas(width, height);
        picture.map((x, y) => imageData[x + y * width]);
        const footX = Math.floor(file.width / 2) - left;
        const footY = Math.floor(file.height / 2) - top;
        const { canvas, spots } = createCharMap(picture, footX, footY, VfxRandom.fromName(look.imageName));
        if (!spots.length) {
            return undefined;
        }
        const both = new IndexedCanvas(width * 2, height);
        both.map((x, y) => x < width ? picture.get(x, y) : canvas.get(x - width, y));
        // An invisible pixel in the corner keeps empty borders, which the atlas would cut off.
        both.set(width * 2 - 1, 0, both.get(width * 2 - 1, 0) || 1);
        const stored = this.share.store("fire.tree:" + look.imageName, [both]);
        return stored && {
            image: { ...stored, w: Uint16Array.of(width) }, row, centerX: width / 2 - footX, centerY: footY - height / 2,
            height: Math.max(8, footY), width, spots,
        };
    }
}
