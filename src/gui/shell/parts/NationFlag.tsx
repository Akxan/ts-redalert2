import React, { useLayoutEffect, useRef } from 'react';
import classNames from 'classnames';
import { RANDOM_COUNTRY_NAME } from '@/game/gameopts/constants';
import { CountryIcon } from '@/gui/component/CountryIcon';
import type { FlagDesign } from '@/gui/screen/game/loadingScreen/scenery/effects/Flag';
import { flagOf } from '@/gui/screen/game/loadingScreen/scenery/effects/flags';
export interface NationFlagProps {
    /** Name of the country in the rules (`Americans`). Without one, or with that of the random country, a question mark. */
    nation?: string;
    /** Width in rem: 2.2 in rows. */
    size?: number;
    /** Not decided yet, or out of the match. */
    dim?: boolean;
    className?: string;
}
const WIDTH = 34, HEIGHT = 21;
/** The cloth hangs in folds, lit from the left. */
const FOLDS = ['rgba(255, 255, 255, .16)', '', 'rgba(12, 8, 30, .2)', '', 'rgba(255, 255, 255, .1)', '', 'rgba(12, 8, 30, .16)', 'rgba(12, 8, 30, .26)'];
/** A question mark for a country that is drawn by lot. */
const UNKNOWN: FlagDesign = {
    colors: ['#1a2947', '#9db3d2'],
    at(along, down) {
        const x = (along - 0.5) * 1.6, y = down - 0.47, away = Math.hypot(x, y + 0.13);
        const isBow = away < 0.235 && away > 0.125 && !(x < 0 && y > -0.13), isStem = Math.abs(x) < 0.058 && (y > 0.03 && y < 0.16 || y > 0.24 && y < 0.35);
        return isBow || isStem ? 1 : 0;
    },
};
const pictures = new Map<FlagDesign, HTMLCanvasElement>();
function paint(design: FlagDesign): HTMLCanvasElement {
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    if (pen) {
        const dot = (x: number, y: number, colour: string): void => {
            pen.fillStyle = colour;
            pen.fillRect(x, y, 1, 1);
        };
        pen.fillStyle = '#060b18';
        pen.fillRect(0, 0, WIDTH, HEIGHT);
        for (let y = 1; y < HEIGHT - 1; y++) {
            for (let x = 1; x < WIDTH - 1; x++) {
                const along = (x - 0.5) / (WIDTH - 2), down = (y - 0.5) / (HEIGHT - 2), fold = design === UNKNOWN ? '' : FOLDS[Math.min(7, Math.floor((along * 0.9 + down * 0.1) * 8))];
                dot(x, y, design.colors[design.at(along, down, 1 / (HEIGHT - 2))]);
                fold && dot(x, y, fold);
            }
        }
    }
    return canvas;
}
/** The flag of a country in small pixels. Countries of a mod show their own icon. */
export const NationFlag: React.FC<NationFlagProps> = React.memo(({ nation, size = 2.2, dim, className }) => {
    const canvas = useRef<HTMLCanvasElement>(null), design = !nation || nation === RANDOM_COUNTRY_NAME ? UNKNOWN : flagOf(nation);
    useLayoutEffect(() => {
        if (design) {
            const picture = pictures.get(design) ?? paint(design);
            pictures.set(design, picture);
            canvas.current?.getContext('2d', { willReadFrequently: true })?.drawImage(picture, 0, 0);
        }
    }, [design]);
    return design
        ? <canvas ref={canvas} className={classNames('th-flag', { dim }, className)} width={WIDTH} height={HEIGHT} style={{ width: `${size}rem`, height: `${(size * HEIGHT) / WIDTH}rem` }} aria-hidden="true"/>
        : <CountryIcon country={nation}/>;
});
