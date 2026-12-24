import React, { useLayoutEffect, useRef } from 'react';
import type { FlagDesign } from './scenery/effects/Flag';
interface CrestProps {
    design: FlagDesign;
    /** Height in pixels of the picture. */
    size: number;
    unit: number;
    /** Metal of the rim from light to dark. */
    metal: readonly string[];
    ink: string;
}
/** The colours of a country on a shield. */
export const Crest: React.FC<CrestProps> = React.memo(({ design, size, unit, metal, ink }) => {
    const canvas = useRef<HTMLCanvasElement>(null), width = Math.round(size * 0.42) * 2;
    useLayoutEffect(() => {
        const context = canvas.current?.getContext('2d');
        if (context) {
            paintCrest(context, width, size, design, metal, ink);
        }
    }, [design, width, size, metal, ink]);
    return <canvas ref={canvas} className="loading-crest" width={width} height={size} style={{ width: width * unit, height: size * unit }}/>;
});
/** Pixels to the border of a shield, up to 5. */
function depthAt(x: number, y: number, width: number, height: number): number {
    // Straight sides down to the shoulder, then they run together.
    const shoulder = Math.round(height * 0.52);
    const half = (py: number): number => (py < 0 || py >= height ? -1 : py < shoulder ? width / 2 - (py === 0 ? 1 : 0) : (width / 2) * Math.sqrt(1 - ((py - shoulder + 1) / (height - shoulder + 1)) ** 2.1));
    const inside = (px: number, py: number): boolean => Math.abs(px + 0.5 - width / 2) < half(py);
    if (!inside(x, y)) {
        return -1;
    }
    for (let d = 1; d <= 5; d++) {
        for (let j = -d; j <= d; j++) {
            for (let i = -d; i <= d; i++) {
                if (Math.abs(i) + Math.abs(j) <= d + 1 && !inside(x + i, y + j)) {
                    return d - 1;
                }
            }
        }
    }
    return 5;
}
function paintCrest(context: CanvasRenderingContext2D, width: number, height: number, design: FlagDesign, metal: readonly string[], ink: string): void {
    context.clearRect(0, 0, width, height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const depth = depthAt(x, y, width, height);
            if (depth < 0) {
                continue;
            }
            // Light from the upper left.
            const side = (x / width + y / height) / 2;
            if (depth === 0 || depth === 4) {
                context.fillStyle = ink;
            }
            else if (depth < 4) {
                const lit = depth === 1 ? side : depth === 2 ? side * 0.6 + 0.2 : 1 - side;
                context.fillStyle = metal[Math.max(0, Math.min(metal.length - 1, Math.floor(lit * metal.length)))];
            }
            else {
                const u = (x - 5) / (width - 10), v = (y - 5) / (height - 11), sheen = ((x + y * 0.62) * 50) / height;
                context.fillStyle = design.colors[design.at(Math.min(0.999, Math.max(0, u)), Math.min(0.999, Math.max(0, v)))];
                context.fillRect(x, y, 1, 1);
                context.fillStyle = sheen > 21 && sheen < 28 ? 'rgba(255,255,255,.2)' : sheen > 30 && sheen < 32 ? 'rgba(255,255,255,.13)' : `rgba(12,8,30,${(Math.floor(v * 5) / 5) * 0.42})`;
            }
            context.fillRect(x, y, 1, 1);
        }
    }
}
