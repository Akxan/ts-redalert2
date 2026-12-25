import React, { useLayoutEffect, useRef } from 'react';
import { useScale } from '@/gui/shell/parts';
import { fitScale, paintScale, rulerHeight } from '@/gui/shell/ruler';
import { formatTimeDuration } from '@/util/format';
import { minuteTicks, rulerMinutes } from './minuteMarks';
import { useBeat } from './useBeat';
export interface MatchRulerProps {
    /** Milliseconds, as the clock of the side bar counts them. */
    game: { readonly currentTime: number };
    /** Length of a recording. A match has none. */
    total?: number;
}
/** In a match the ruler at the foot of the menus measures how long it has been going on, in a recording how much is left of it. */
export const MatchRuler: React.FC<MatchRulerProps> = ({ game, total }) => {
    const canvas = useRef<HTMLCanvasElement>(null), { px, rem } = useScale();
    useBeat();
    const seconds = Math.floor(game.currentTime / 1000), minutes = total ? Math.max(total, seconds) / 60 : rulerMinutes(seconds);
    useLayoutEffect(() => {
        const draw = (): void => {
            const wide = fitScale(canvas.current!, rem);
            if (wide !== undefined) {
                paintScale(canvas.current!, wide, { px, rem, end: (seconds / 60 / minutes) * wide, isMarked: true, ticks: minuteTicks(minutes, wide) });
            }
        };
        draw();
        const observer = new ResizeObserver(draw);
        observer.observe(canvas.current!.parentElement!);
        return () => observer.disconnect();
    }, [px, rem, seconds, minutes]);
    return (<div className="shell-ruler">
      <div className="shell-scale"><canvas ref={canvas} height={rulerHeight(rem)} aria-hidden="true"/></div>
      <span className="shell-place" role="timer">{formatTimeDuration(seconds, true)}{total ? ` / ${formatTimeDuration(total, true)}` : ''}</span>
    </div>);
};
