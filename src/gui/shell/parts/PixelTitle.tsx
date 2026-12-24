import React, { useLayoutEffect, useRef } from 'react';
import classNames from 'classnames';
import { LETTER_TONES, paintLetters, weightOf, type LetterTone } from './letters';
import { useScale } from './scale';
export interface PixelTitleProps {
    text: string;
    /** Height of the letters in rem: 7.6 victory, 6.4 name of the game, 4.7 first entry, 2.7 title of a page. */
    size?: number;
    tone?: LetterTone;
    className?: string;
    /** For a heading, nothing for a picture with a name. */
    level?: 1 | 2 | 3;
}
/** Large letters on the grid of the map, lit from above, with a dark edge. */
export const PixelTitle: React.FC<PixelTitleProps> = React.memo(({ text, size = 2.7, tone = 'gold', className, level }) => {
    const canvas = useRef<HTMLCanvasElement>(null), { px, rem } = useScale();
    const height = Math.max(15, Math.round((size * rem) / px));
    useLayoutEffect(() => {
        let gone = false;
        const draw = (): void => {
            const target = canvas.current;
            if (!gone && target) {
                const lead = paintLetters(target, text, height, LETTER_TONES[tone]);
                target.style.width = `${target.width * px}px`;
                target.style.height = `${target.height * px}px`;
                target.style.marginLeft = `${-(lead + 1) * px}px`;
            }
        };
        draw();
        // The first drawing may have to do with another font.
        document.fonts?.load(`${weightOf(height)} ${height}px "Fira Sans Condensed"`, text).then(draw, () => undefined);
        return () => {
            gone = true;
        };
    }, [text, height, px, tone]);
    return (<span className={classNames('th-title', className)} role={level ? 'heading' : 'img'} aria-level={level} aria-label={text}>
      <canvas ref={canvas} aria-hidden="true"/>
    </span>);
});
