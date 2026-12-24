import { IndexedCanvas } from "../core/IndexedCanvas";
import { findOutline } from "./figureCutter";
/** While it flutters: share of its height that the canopy keeps, and how far it leans over. */
const FLUTTER = [{ keep: 0.94, lean: 0.08 }, { keep: 0.78, lean: 0.3 }, { keep: 0.7, lean: 0.06 }, { keep: 0.82, lean: -0.2 }];
/** The same for the length of the cords, and for the canopy on the ground. */
const SLACK = 0.5;
const FLAT = 0.4;
const MARGIN = 3;
export interface EmptyChute {
    /** Views while it comes down, one after another. */
    flutter: IndexedCanvas[];
    /** What stays on the ground. */
    cloth: IndexedCanvas;
    /** Pixels from the middle of the whole picture up to the middle of these views. */
    rise: number;
    /** Pixels by which the slack cords end above the one who hung on them. */
    gap: number;
}
/** Nobody pulls at the parachute any more: the canopy caves in and the cords go slack. */
export function emptyChute(image: IndexedCanvas): EmptyChute | undefined {
    const outline = findOutline(image);
    if (!outline) {
        return undefined;
    }
    const { left, top, from, to } = outline;
    const span = outline.right - left + 1;
    const rows = outline.bottom - top + 1;
    const widths = from.map((start, row) => to[row] - start);
    /** Rows of the canopy, which ends where the picture is widest. */
    const canopy = widths.lastIndexOf(Math.max(...widths)) + 1;
    const side = Math.ceil(canopy * 0.3) + MARGIN;
    const height = Math.ceil(canopy + (rows - canopy) * SLACK) + MARGIN * 2;
    const flutter = FLUTTER.map(({ keep, lean }, frame) => {
        const view = new IndexedCanvas(span + side * 2, height);
        view.map((x, y) => {
            const down = y - MARGIN + Math.sin(x * 0.45 + frame * 1.7) * 0.9;
            const slack = down - canopy * keep;
            const row = slack < 0 ? down / keep : canopy + slack / SLACK;
            const shift = lean * (canopy * keep * 0.5 - down) + (slack < 0 ? 0 : Math.sin(y * 0.8 + frame * 2) * 1.4);
            return image.get(Math.floor(left + x - side - shift), Math.floor(top + row));
        });
        return view;
    });
    const cloth = new IndexedCanvas(span + MARGIN * 2, Math.ceil(canopy * FLAT) + MARGIN * 2);
    cloth.map((x, y) => {
        const row = (y - MARGIN + Math.sin(x * 0.55) * 0.5 + Math.sin(x * 0.21 + 2) * 0.8) / FLAT;
        return row < canopy ? image.get(left + x - MARGIN, Math.floor(top + row)) : 0;
    });
    const gap = rows - canopy * FLUTTER[0].keep - (rows - canopy) * SLACK;
    return { flutter, cloth, rise: image.height / 2 - (top - MARGIN + height / 2), gap };
}
