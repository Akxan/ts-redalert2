import { ImageOutline, type GameImage } from "./ImageOutline";
export interface PictureFile {
    readonly width: number;
    readonly height: number;
    /** The second half are the shadows. */
    readonly numImages: number;
    getImage(index: number): GameImage;
}
interface GamePalette {
    getColorAsHex(index: number): number;
}
export interface PictureSource {
    imageFinder: { tryFind(name: string, useTheaterExtension: boolean): PictureFile | undefined };
    theater?: { getPalette(type: number, customName?: string): GamePalette | undefined };
}
const MAX_OUTLINES = 600;
/** The pictures of the game, as far as the player has them. Without a match there are none. */
export class Pictures {
    private source?: PictureSource;
    private files = new Map<string, PictureFile | undefined>();
    private outlines = new Map<string, ImageOutline | undefined>();
    open(source: PictureSource): void {
        this.source = source;
        this.files.clear();
        this.outlines.clear();
    }
    find(name: string | undefined, useTheaterExtension: boolean): PictureFile | undefined {
        if (!name || !this.source) {
            return undefined;
        }
        const key = name + useTheaterExtension;
        if (!this.files.has(key)) {
            this.files.set(key, this.source.imageFinder.tryFind(name, useTheaterExtension));
        }
        return this.files.get(key);
    }
    getPalette(type: number, customName?: string): GamePalette | undefined {
        try {
            return this.source?.theater?.getPalette(type, customName);
        }
        catch {
            // The theater does not know the palette that the art file of a mod asks for.
            return undefined;
        }
    }
    /** Undefined if the picture does not exist or is empty. */
    getOutline(name: string | undefined, useTheaterExtension: boolean, index: number): ImageOutline | undefined {
        const file = this.find(name, useTheaterExtension);
        if (!file || index >= file.numImages) {
            return undefined;
        }
        const key = `${name}:${useTheaterExtension}:${index}`;
        if (!this.outlines.has(key)) {
            if (this.outlines.size >= MAX_OUTLINES) {
                this.outlines.clear();
            }
            this.outlines.set(key, ImageOutline.read(file.getImage(index)));
        }
        return this.outlines.get(key);
    }
}
