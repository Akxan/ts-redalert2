import floor from '../data/floor.webp';
import green from '../data/green.webp';
import height from '../data/height.webp';
import lights from '../data/lights.webp';
import { clamp, toU, toV } from '../geo';
import { loadOutlines, type Outlines } from '../outlines';
/** Grey pictures of the Mercator square: height of the land, how green it is, lights of the cities, floor of the sea. */
export interface WorldPictures {
    readonly height: HTMLImageElement;
    readonly green: HTMLImageElement;
    readonly lights: HTMLImageElement;
    readonly floor: HTMLImageElement;
}
export interface WorldData {
    readonly outlines: Outlines;
    readonly pictures: WorldPictures;
    /** Height of the land at a place, 0..1. */
    readonly heightAt: (lon: number, lat: number) => number;
}
const TOPS = 512;
/** The highest mountain of the picture stands so high in the relief. */
const TOP = 0.8;
let loading: Promise<WorldData> | undefined;
/** About 95 KB. It comes with the first map and stays: after a match nothing is loaded again. */
export function loadWorldData(): Promise<WorldData> {
    if (!loading) {
        loading = load();
        // The next map tries again.
        loading.catch(() => { loading = undefined; });
    }
    return loading;
}
async function load(): Promise<WorldData> {
    const [outlines, ...pictures] = await Promise.all([loadOutlines(), ...[height, green, lights, floor].map(loadPicture)]);
    return { outlines, pictures: { height: pictures[0], green: pictures[1], lights: pictures[2], floor: pictures[3] }, heightAt: readHeights(pictures[0]) };
}
async function loadPicture(url: string): Promise<HTMLImageElement> {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    return picture;
}
/** What stands on the map has to know how high it stands. */
function readHeights(picture: HTMLImageElement): WorldData['heightAt'] {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = TOPS;
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    if (!pen) {
        return () => 0;
    }
    pen.drawImage(picture, 0, 0, TOPS, TOPS);
    const { data } = pen.getImageData(0, 0, TOPS, TOPS), tops = new Uint8Array(TOPS * TOPS);
    for (let i = 0; i < tops.length; i++) {
        tops[i] = data[i * 4];
    }
    return (lon, lat) => {
        const u = toU(lon), x = Math.floor((u - Math.floor(u)) * TOPS), y = clamp(Math.floor(toV(lat) * TOPS), 0, TOPS - 1);
        return tops[y * TOPS + x] / 255 * TOP;
    };
}
