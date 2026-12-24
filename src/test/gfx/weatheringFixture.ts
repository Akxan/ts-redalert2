import { Palette } from '@/data/Palette';
import { Color } from '@/util/Color';
import { MARGIN, SurfaceReader } from '@/engine/gfx/weathering/SurfaceReader';
import { readPalette } from '@/engine/gfx/weathering/SurfaceKind';

/** Colours of the made-up pictures. The player colour is at 16 to 31 as in the game. */
export const INK = { light: 1, shade: 2, dark: 3, stone: 4, wood: 5, glass: 6, lamp: 7, copper: 8, brick: 9, team: 18 } as const;
export function createPalette(team: [number, number, number] = [200, 30, 20]): Palette {
    const colors = Array.from({ length: 256 }, () => Color.fromRgb(0, 0, 0));
    colors[INK.light] = Color.fromRgb(196, 198, 200);
    colors[INK.shade] = Color.fromRgb(104, 106, 108);
    colors[INK.dark] = Color.fromRgb(14, 14, 15);
    colors[INK.stone] = Color.fromRgb(168, 160, 138);
    colors[INK.wood] = Color.fromRgb(122, 90, 58);
    colors[INK.glass] = Color.fromRgb(60, 92, 128);
    colors[INK.lamp] = Color.fromRgb(252, 214, 130);
    colors[INK.copper] = Color.fromRgb(178, 108, 52);
    colors[INK.brick] = Color.fromRgb(134, 66, 48);
    return new Palette({ colors }).remap(Color.fromRgb(...team));
}
export interface Picture { imageData: Uint8Array; width: number; height: number }
/**
 * A box as the game draws one: `size` pixels from corner to corner of its square roof, `rise` pixels high.
 * `paint` gives the colour index of a place on one of the three visible sides, `u` runs along the ground.
 */
export function drawBox(size: number, rise: number, paint: (side: 'roof' | 'left' | 'right', u: number, v: number) => number): Picture {
    const width = size, height = size / 2 + rise, imageData = new Uint8Array(width * height), half = size / 2;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const side = x < half ? x : size - 1 - x;
            const back = Math.floor(size / 4 - side / 2), front = Math.floor(size / 4 + side / 2);
            const wall = y - front;
            if (y >= back && wall < 0) {
                imageData[y * width + x] = paint('roof', x / 2 + y, y - x / 2);
            }
            else if (wall >= 0 && wall < rise) {
                imageData[y * width + x] = paint(x < half ? 'left' : 'right', side, wall);
            }
        }
    }
    return { imageData, width, height };
}
/** Plates on the roof, upright joints on the walls, light from the left. */
export const metalBox = (size: number, rise: number) => drawBox(size, rise, (side, u, v) =>
    side === 'roof' ? (Math.floor(u) % 9 && Math.floor(v + 200) % 9 ? INK.light : INK.shade)
        : u % 8 === 0 ? INK.dark : side === 'left' ? INK.light : INK.shade);
export function readSurface(picture: Picture, palette = createPalette()) {
    const reader = new SurfaceReader();
    for (const _ of reader.read(picture, readPalette(palette))) {
        // Everything at once.
    }
    const at = <T extends ArrayLike<number>>(table: T, x: number, y: number) => table[(y + MARGIN) * reader.stride + x + MARGIN];
    return { reader, at };
}
