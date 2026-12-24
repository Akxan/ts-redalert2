import { createHash } from 'node:crypto';
import { encodePng } from './render/png.mjs';

/** Four times the size of a cameo of the game. */
export const ICON = { width: 240, height: 192 };
/** Border of repeated edge pixels, so that the smaller levels of the texture do not mix neighbours. */
const GUTTER = 4;
const COLUMNS = 10;

const blank = (width, height, tone) => ({ width, height, rgb: new Uint8Array(width * height * 3).fill(tone) });
function put(target, picture, x0, y0, border = 0) {
    for (let y = -border; y < ICON.height + border; y++) {
        const from = Math.min(ICON.height - 1, Math.max(0, y)) * ICON.width;
        for (let x = -border; x < ICON.width + border; x++) {
            const p = (from + Math.min(ICON.width - 1, Math.max(0, x))) * 3, q = ((y0 + y) * target.width + x0 + x) * 3;
            target.rgb.set(picture.subarray(p, p + 3), q);
        }
    }
}

/** All icons in rows of `COLUMNS`, in the order of `names`. */
export function buildAtlas(names, pictures) {
    const w = ICON.width + GUTTER * 2, h = ICON.height + GUTTER * 2;
    const atlas = blank(COLUMNS * w, Math.ceil(names.length / COLUMNS) * h, 0);
    pictures.forEach((picture, i) => put(atlas, picture, (i % COLUMNS) * w + GUTTER, Math.floor(i / COLUMNS) * h + GUTTER, GUTTER));
    const version = createHash('sha256').update(atlas.rgb).digest('hex').slice(0, 8);
    return { ...atlas, index: { version, width: atlas.width, height: atlas.height, columns: COLUMNS, gutter: GUTTER, icon: ICON, names } };
}

export function contactSheet(pictures, columns = 10, gap = 8) {
    const w = ICON.width + gap, h = ICON.height + gap;
    const sheet = blank(columns * w + gap, Math.ceil(pictures.length / columns) * h + gap, 34);
    pictures.forEach((picture, i) => put(sheet, picture, gap + (i % columns) * w, gap + Math.floor(i / columns) * h));
    return sheet;
}

export async function encodeWebp({ width, height, rgb }, quality = 0.9) {
    const { chromium } = await import('@playwright/test');
    const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
    try {
        const page = await browser.newPage();
        const base64 = await page.evaluate(async ({ png, quality }) => {
            const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
            const canvas = new OffscreenCanvas(picture.width, picture.height);
            canvas.getContext('2d').drawImage(picture, 0, 0);
            const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
            let text = '';
            for (let i = 0; i < bytes.length; i += 32768) {
                text += String.fromCharCode(...bytes.subarray(i, i + 32768));
            }
            return btoa(text);
        }, { png: encodePng(width, height, rgb).toString('base64'), quality });
        return Buffer.from(base64, 'base64');
    }
    finally {
        await browser.close();
    }
}
