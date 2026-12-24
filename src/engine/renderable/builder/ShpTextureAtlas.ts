import type { ShpImage } from "../../../data/ShpImage";
import { TextureAtlas, type AtlasPicture } from "../../gfx/TextureAtlas";
/** A frame that is unpacked when the atlas is painted. */
class Frame implements AtlasPicture {
    readonly width: number;
    readonly height: number;
    constructor(private readonly image: ShpImage) {
        this.width = image.width;
        this.height = image.height;
    }
    get data(): Uint8Array {
        return this.image.imageData;
    }
}
export class ShpTextureAtlas {
    private images: Frame[];
    private atlas: TextureAtlas;
    fromShpFile(shpFile: any): ShpTextureAtlas {
        const bitmaps: Frame[] = [];
        for (let i = 0; i < shpFile.numImages; i++) {
            bitmaps.push(new Frame(shpFile.getImage(i)));
        }
        const atlas = new TextureAtlas();
        atlas.pack(bitmaps);
        this.images = bitmaps;
        this.atlas = atlas;
        return this;
    }
    getTextureArea(imageIndex: number): any {
        return this.atlas.getImageRect(this.images[imageIndex]);
    }
    getTexture(): any {
        return this.atlas.getTexture();
    }
    /** Does now what would take its time when the picture is seen for the first time. */
    paint(): void {
        this.atlas.paint();
    }
    dispose(): void {
        this.atlas.dispose();
    }
}
