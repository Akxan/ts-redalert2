import React, { useLayoutEffect, useRef } from 'react';
/** The letters are drawn this much larger and then reduced, so that every stroke keeps its weight. */
const FINE = 4;
const FONT = '"Fira Sans Condensed", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif';
interface PixelLetteringProps {
    text: string;
    className?: string;
    /** Height of the letters in pixels of the picture. */
    size: number;
    /** Page pixels per pixel of the picture. */
    unit: number;
    /** From the upper to the lower rows. */
    tones: readonly string[];
    shadow: string;
}
/** Large letters on the grid of the picture: lit from above, with a dark line around them. */
export const PixelLettering: React.FC<PixelLetteringProps> = React.memo(({ text, className, size, unit, tones, shadow }) => {
    const canvas = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
        let gone = false;
        const draw = (): void => {
            if (!gone && canvas.current) {
                paintLettering(canvas.current, text, size, tones, shadow);
                canvas.current.style.width = `${canvas.current.width * unit}px`;
                canvas.current.style.height = `${canvas.current.height * unit}px`;
            }
        };
        draw();
        // The first drawing may have to do with another font.
        document.fonts?.load(`700 ${size}px "Fira Sans Condensed"`, text).then(draw, () => undefined);
        return () => {
            gone = true;
        };
    }, [text, size, unit, tones, shadow]);
    return (<div className={className} role="img" aria-label={text}>
      <canvas ref={canvas}/>
    </div>);
});
function paintLettering(canvas: HTMLCanvasElement, text: string, size: number, tones: readonly string[], shadow: string): void {
    const large = document.createElement('canvas'), pen = large.getContext('2d', { willReadFrequently: true });
    const target = canvas.getContext('2d');
    if (!pen || !target) {
        return;
    }
    const font = `700 ${size * FINE}px ${FONT}`;
    pen.font = font;
    const inner = Math.ceil(pen.measureText(text).width / FINE) + 1, height = Math.ceil(size * 1.24);
    large.width = Math.max(1, inner * FINE);
    large.height = height * FINE;
    pen.font = font;
    pen.textBaseline = 'alphabetic';
    pen.fillText(text, 0, size * 0.98 * FINE);
    const { data } = pen.getImageData(0, 0, large.width, large.height), filled = (x: number, y: number): boolean => {
        if (x < 0 || y < 0 || x >= inner || y >= height) {
            return false;
        }
        let sum = 0;
        for (let j = 0; j < FINE; j++) {
            for (let i = 0; i < FINE; i++) {
                sum += data[((y * FINE + j) * large.width + x * FINE + i) * 4 + 3];
            }
        }
        return sum > 255 * FINE * FINE * 0.46;
    };
    canvas.width = inner + 3;
    canvas.height = height + 3;
    for (let y = -1; y <= height + 1; y++) {
        for (let x = -1; x <= inner + 1; x++) {
            if (filled(x, y)) {
                // An upper edge catches the light.
                const tone = !filled(x, y - 1) ? 0 : Math.min(tones.length - 1, Math.floor((y / (size * 1.04)) * tones.length));
                target.fillStyle = tones[tone];
            }
            else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1) || filled(x - 1, y - 1) || filled(x, y - 2)) {
                target.fillStyle = shadow;
            }
            else {
                continue;
            }
            target.fillRect(x + 1, y + 1, 1, 1);
        }
    }
}
