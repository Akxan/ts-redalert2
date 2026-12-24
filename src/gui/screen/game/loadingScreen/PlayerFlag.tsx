import React, { useLayoutEffect, useRef } from 'react';
import { CountryIcon } from '@/gui/component/CountryIcon';
import type { FlagDesign } from './scenery/effects/Flag';
import { flagOf } from './scenery/effects/flags';
interface PlayerFlagProps {
    countryName: string;
    /** Size of the text beside it. */
    textSize: number;
    ink: string;
}
/** Folds of the cloth from left to right: what lies in the light and what in the shade. */
const FOLDS = ['rgba(255,255,255,.16)', '', 'rgba(12,8,30,.2)', '', 'rgba(255,255,255,.1)', '', 'rgba(12,8,30,.16)', 'rgba(12,8,30,.26)'];
/** The flag of a player, made of whole screen pixels in every window. Countries of a mod show their own icon. */
export const PlayerFlag: React.FC<PlayerFlagProps> = React.memo(({ countryName, textSize, ink }) => {
    const canvas = useRef<HTMLCanvasElement>(null), design = flagOf(countryName);
    const ratio = window.devicePixelRatio || 1, high = textSize * ratio, pixel = Math.max(1, Math.round(high / 15)), width = Math.round((high * 1.95) / pixel), height = Math.round((high * 1.24) / pixel);
    useLayoutEffect(() => {
        const context = canvas.current?.getContext('2d');
        if (context && design) {
            paintFlag(context, width, height, design, ink);
        }
    }, [design, width, height, ink]);
    if (!design) {
        return <CountryIcon country={countryName}/>;
    }
    return <canvas ref={canvas} className="player-flag" width={width} height={height} style={{ width: (width * pixel) / ratio, height: (height * pixel) / ratio }}/>;
});
function paintFlag(context: CanvasRenderingContext2D, width: number, height: number, design: FlagDesign, ink: string): void {
    context.fillStyle = ink;
    context.fillRect(0, 0, width, height);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const along = (x - 0.5) / (width - 2), down = (y - 0.5) / (height - 2);
            context.fillStyle = design.colors[design.at(along, down, 1 / (height - 2))];
            context.fillRect(x, y, 1, 1);
            const fold = FOLDS[Math.min(FOLDS.length - 1, Math.floor((along * 0.9 + down * 0.1) * FOLDS.length))];
            if (fold) {
                context.fillStyle = fold;
                context.fillRect(x, y, 1, 1);
            }
        }
    }
}
