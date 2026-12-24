import type { IniFile } from '@/data/IniFile';
import { paintPhoto, type Spot } from './paintPhoto';
import { readGround, type PhotoMap } from './readGround';
/** A land may be drawn this much wider or higher than it is, so that it fills its frame. */
const STRETCH = 1.25;
/** Size of a land in a frame of another shape. */
export function fitLand(proportion: number, width: number, height: number): { across: number; down: number } {
    const drawn = proportion * Math.min(STRETCH, Math.max(1 / STRETCH, width / height / proportion));
    return drawn < width / height ? { across: Math.round(height * drawn), down: height } : { across: width, down: Math.round(width / drawn) };
}
/**
 * Picture and start places of a map, for `MapPhoto`. It takes some milliseconds: keep it as long as the page is there.
 * @param theater `Engine.getTheaterIni(Engine.getActiveEngine(), map.theaterType)`
 */
export function photographMap(map: PhotoMap, theater: IniFile, width = 232, height = 130): { picture: HTMLCanvasElement; starts: Spot[] } {
    const { ground, starts } = readGround(map, theater);
    // A cell is twice as wide as high on the screen, and so are its halves.
    const { across, down } = fitLand((2 * ground.width) / ground.height, width, height);
    return {
        picture: paintPhoto(ground, width, height, across, down),
        starts: starts.map(({ x, y }) => ({ x: 0.5 + (x - 0.5) * (across / width), y: 0.5 + (y - 0.5) * (down / height) })),
    };
}
