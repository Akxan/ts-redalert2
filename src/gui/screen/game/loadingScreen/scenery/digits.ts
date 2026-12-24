import type { Color } from './colors';
import type { Layer } from './Layer';
/** Figures of the gauge, nine rows high with strokes of two pixels. */
const FIGURES: Readonly<Record<string, readonly string[]>> = {
    0: ['.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
    1: ['..##..', '.###..', '####..', '..##..', '..##..', '..##..', '..##..', '..##..', '######'],
    2: ['.####.', '##..##', '....##', '....##', '...##.', '..##..', '.##...', '##....', '######'],
    3: ['.####.', '##..##', '....##', '....##', '..###.', '....##', '....##', '##..##', '.####.'],
    4: ['...###', '..####', '.##.##', '##..##', '##..##', '######', '....##', '....##', '....##'],
    5: ['######', '##....', '##....', '#####.', '....##', '....##', '....##', '##..##', '.####.'],
    6: ['..###.', '.##...', '##....', '#####.', '##..##', '##..##', '##..##', '##..##', '.####.'],
    7: ['######', '....##', '....##', '...##.', '...##.', '..##..', '..##..', '.##...', '.##...'],
    8: ['.####.', '##..##', '##..##', '##..##', '.####.', '##..##', '##..##', '##..##', '.####.'],
    9: ['.####.', '##..##', '##..##', '##..##', '##..##', '.#####', '....##', '...##.', '.###..'],
    '%': ['##....##', '##...##.', '.....##.', '....##..', '...##...', '..##....', '.##.....', '.##...##', '##....##'],
};
export const FIGURE_HEIGHT = 9;
const PITCH = 7;
/** The sign for percent, the last one, is two columns wider. */
export const measureFigures = (text: string): number => text.length * PITCH + 1;
/** @param light Colour of the upper rows, `body` of the lower ones */
export function drawFigures(layer: Layer, text: string, x: number, y: number, light: Color, body: Color, shadow: Color): void {
    layer.touch(x, y, x + measureFigures(text), y + FIGURE_HEIGHT + 1);
    for (const own of [false, true]) {
        [...text].forEach((sign, n) => {
            FIGURES[sign]?.forEach((row, j) => {
                for (let i = 0; i < row.length; i++) {
                    if (row[i] === '#') {
                        layer.set(x + n * PITCH + i + (own ? 0 : 1), y + j + (own ? 0 : 1), own ? j < 4 ? light : body : shadow);
                    }
                }
            });
        });
    }
}
