import { createDice, Ground, paintPhoto, softNoise, type PhotoGround, type Spot } from '@/gui/shell/parts/photo/paintPhoto';
import type { Climate } from '@/gui/shell/parts/photo/photoTones';
const COLUMNS = 150, ROWS = 84, CLIMATES: Climate[] = ['green', 'snow', 'desert', 'green', 'city'];
const pictures = new Map<string, HTMLCanvasElement>();
/** Lands that do not exist, only for the page with all parts: there it needs no map and no files of the game. */
function invent(number: number): PhotoGround {
    const dice = createDice(number + 5), east = dice() * 60, south = dice() * 60, kinds = new Uint8Array(COLUMNS * ROWS), levels = new Uint8Array(COLUMNS * ROWS);
    const wood: Spot[] = [], houses: Spot[] = [], ore: Spot[] = [], gems: Spot[] = [], river = 0.3 + dice() * 0.4, bend = dice() * 6;
    for (let row = 0; row < ROWS; row++) {
        for (let column = 0; column < COLUMNS; column++) {
            const i = row * COLUMNS + column, x = column / COLUMNS, y = row / ROWS, land = softNoise(x * 9 + east, y * 5 + south) * 0.65 + softNoise(x * 22 + south, y * 12 + east) * 0.35;
            const bank = Math.abs(y - river - Math.sin(x * 6 + bend) * 0.16) - 0.05 + (land - 0.5) * 0.12, isRoad = Math.abs(x - 0.5 - (y - 0.5) * 0.6) < 0.008;
            kinds[i] = isRoad ? Ground.Road : bank < 0 ? Ground.Water : bank < 0.02 ? Ground.Shore : land > 0.62 ? Ground.Rough : Ground.Clear;
            levels[i] = bank < 0.05 ? 4 : land > 0.7 ? 12 : land > 0.57 ? 8 : 4;
            if (kinds[i] >= Ground.Clear && !isRoad) {
                const trees = softNoise(x * 14 + 9, y * 9 + east);
                trees > 0.62 && dice() < 0.16 && wood.push({ x, y });
                CLIMATES[number % 5] === 'city' && trees < 0.4 && column % 7 === 0 && row % 5 === 0 && houses.push({ x, y });
            }
        }
    }
    for (const [x, y] of [[0.24, 0.24], [0.77, 0.7], [0.72, 0.2]]) {
        for (let k = 0; k < 120; k++) {
            const turn = dice() * Math.PI * 2, away = Math.sqrt(dice());
            (x === 0.72 ? gems : ore).push({ x: x + Math.cos(turn) * away * 0.055, y: y + Math.sin(turn) * away * 0.07 });
        }
    }
    return { climate: CLIMATES[number % 5], width: COLUMNS, height: ROWS, kinds, levels, trees: wood, houses, ore, gems };
}
export function invented(number: number, width: number, height: number): HTMLCanvasElement {
    const key = `${number} ${width}`;
    let picture = pictures.get(key);
    if (!picture) {
        pictures.set(key, picture = paintPhoto(invent(number), width, height));
    }
    return picture;
}
