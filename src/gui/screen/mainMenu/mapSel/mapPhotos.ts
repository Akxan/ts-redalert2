import { MapFile } from '@/data/MapFile';
import type { VirtualFile } from '@/data/vfs/VirtualFile';
import { Engine } from '@/engine/Engine';
import { photographMap } from '@/gui/shell/parts';
export type MapPicture = ReturnType<typeof photographMap>;
/** Pictures of maps, as long as somebody holds the file. */
const pictures = new WeakMap<VirtualFile, MapPicture | undefined>();
export function photograph(file: VirtualFile, width?: number, height?: number): MapPicture {
    const map = new MapFile(file);
    return photographMap(map, Engine.getTheaterIni(Engine.getActiveEngine(), map.theaterType), width, height);
}
/** Picture and start places of a map. Undefined if there is no file yet or nothing can be seen in it: a page without a picture is better than none. */
export function photoOf(file: VirtualFile | undefined): MapPicture | undefined {
    if (file && !pictures.has(file)) {
        try {
            pictures.set(file, photograph(file));
        }
        catch (error) {
            console.error('Failed to paint the picture of a map', error);
            pictures.set(file, undefined);
        }
    }
    return file && pictures.get(file);
}
