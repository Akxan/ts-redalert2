import React, { useLayoutEffect, useRef } from 'react';
import classNames from 'classnames';
import { brightness } from './brightness';
export interface StartFlag {
    /** Place in parts of the width and height of the picture. */
    x: number;
    y: number;
    /** Who starts there. Without it the place is free. */
    colour?: string;
    /** The player himself. */
    own?: boolean;
    /** For the foot of the page. */
    hint?: string;
}
export interface MapPhotoProps {
    /** Name of the map. */
    label: string;
    /** The painted picture. Without one the frame stays dark. */
    picture?: CanvasImageSource & { width: number; height: number };
    /** Start places, number one first. */
    starts?: readonly StartFlag[];
    /** Somebody has pressed on a flag; numbers begin with 0. Without it the flags only show who starts where. */
    onPick?(start: number): void;
    /** Words in the lower left corner. */
    corner?: string;
    /** Small and without flags, for the rows of a list. */
    small?: boolean;
    className?: string;
}
/** The battlefield as seen by a reconnaissance plane, with a flag at every start place. */
export const MapPhoto: React.FC<MapPhotoProps> = ({ label, picture, starts = [], onPick, corner, small, className }) => {
    const canvas = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
        const target = canvas.current;
        if (target && picture) {
            target.width = picture.width;
            target.height = picture.height;
            target.getContext('2d', { willReadFrequently: true })?.drawImage(picture, 0, 0);
        }
    }, [picture]);
    return (<div className={classNames('th-photo', { small, empty: !picture }, className)} role="group" aria-label={label}>
      <canvas ref={canvas} aria-hidden="true"/>
      {!small && starts.map(({ x, y, colour, own, hint }, i) => {
            const common = {
                className: classNames('th-pennant', { own, free: !colour, dark: colour && brightness(colour) < 0.36 }), children: <span>{i + 1}</span>, 'data-r-tooltip': hint,
                style: { left: `${x * 100}%`, top: `${y * 100}%`, '--c': colour } as React.CSSProperties,
            };
            return onPick ? <button key={i} type="button" tabIndex={-1} aria-label={hint ?? String(i + 1)} data-part-sound="press" onClick={() => onPick(i)} {...common}/> : <i key={i} {...common}/>;
        })}
      {corner && <small>{corner}</small>}
    </div>);
};
