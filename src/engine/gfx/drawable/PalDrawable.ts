import { RgbaBitmap } from '../../../data/Bitmap';
import { Palette } from '../../../data/Palette';
export class PalDrawable {
    private pal: Palette;
    constructor(palette: Palette) {
        this.pal = palette;
    }
    draw(): RgbaBitmap {
        const size = this.pal.size;
        const bitmap = new RgbaBitmap(size, 1);
        // The first color stands for nothing at all and stays empty.
        for (let i = 1; i < size; i++) {
            const { r, g, b } = this.pal.getColor(i);
            bitmap.data.set([r, g, b, 255], i * 4);
        }
        return bitmap;
    }
}
