import type { VirtualFile } from '@/data/vfs/VirtualFile';
import { photograph, type MapPicture } from '@/gui/screen/mainMenu/mapSel/mapPhotos';
export type MapPhotograph = MapPicture;
/** The size a row of a list needs. */
const SMALL = { width: 96, height: 54 };
/** Pictures of battlefields. Each is painted once, one after the other, and the page goes on meanwhile. */
export class MapPhotos {
    private readonly photos = new Map<string, MapPhotograph | undefined>();
    private queue = Promise.resolve();
    /** @param onPhoto One more is there */
    constructor(private readonly loader: { load(fileName: string): Promise<VirtualFile> }, private readonly onPhoto: () => void) { }
    /** The picture, or nothing as long as it is not painted. */
    get(key: string, load: () => Promise<VirtualFile>, width?: number, height?: number): MapPhotograph | undefined {
        if (!this.photos.has(key)) {
            this.photos.set(key, undefined);
            this.queue = this.queue.then(async () => {
                const file = await load();
                // The page is painted in between.
                await new Promise((resolve) => setTimeout(resolve));
                this.photos.set(key, photograph(file, width, height));
                this.onPhoto();
            }).catch((error) => console.warn(`[MapPhotos] No picture of "${key}"`, error));
        }
        return this.photos.get(key);
    }
    /** Of a map in the list of the game. */
    large(fileName: string): MapPhotograph | undefined {
        return this.get(fileName, () => this.loader.load(fileName));
    }
    /** The same for a row of the list. */
    small(fileName: string): MapPhotograph | undefined {
        return this.get(`small ${fileName}`, () => this.loader.load(fileName), SMALL.width, SMALL.height);
    }
}
