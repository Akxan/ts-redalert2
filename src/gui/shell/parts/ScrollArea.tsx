import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import classNames from 'classnames';
export interface ScrollAreaProps extends React.HTMLAttributes<HTMLDivElement> {
    /** The thing that scrolls. */
    areaRef?: React.RefObject<HTMLDivElement | null>;
    /** For the box around it. */
    className?: string;
    /** There is only text in it: the keyboard can reach it, and the arrows move it. */
    readable?: boolean;
}
/** Length of the lamp on the bar at least. */
const LAMP = 28;
/** Part of the way that has been scrolled when the pointer is at a height of the bar, 0 to 1. */
export function shareAt(pointer: number, bar: number, seen: number, all: number): number {
    const lamp = Math.max(LAMP, (seen / all) * bar);
    return Math.min(1, Math.max(0, (pointer - lamp / 2) / Math.max(1, bar - lamp)));
}
/** How far a key moves a text, undefined if the key has nothing to do with it. */
export function scrollBy(key: string, seen: number): number | undefined {
    return ({ ArrowUp: -48, ArrowDown: 48, PageUp: -seen * 0.9, PageDown: seen * 0.9, Home: -Infinity, End: Infinity } as Partial<Record<string, number>>)[key];
}
/** What does not fit scrolls, with a bar of our own: a thin line and a lamp that shows the place. */
export const ScrollArea: React.FC<ScrollAreaProps> = ({ children, className, areaRef, readable, onKeyDown, onScroll, ...rest }) => {
    const own = useRef<HTMLDivElement>(null), area = areaRef ?? own, inside = useRef<HTMLDivElement>(null), rail = useRef<HTMLDivElement>(null);
    const [isLong, setLong] = useState(false), [isHeld, setHeld] = useState(false);
    const measure = useCallback((): void => {
        const { scrollHeight, clientHeight, scrollTop } = area.current!;
        // One pixel may be left over when the page is enlarged.
        setLong(scrollHeight > clientHeight + 1);
        rail.current?.style.setProperty('--len', String(clientHeight / Math.max(1, scrollHeight)));
        rail.current?.style.setProperty('--at', String(scrollTop / Math.max(1, scrollHeight - clientHeight)));
    }, [area]);
    useLayoutEffect(() => {
        measure();
        const watcher = new ResizeObserver(measure);
        watcher.observe(area.current!);
        watcher.observe(inside.current!);
        return () => watcher.disconnect();
    }, [area, measure]);
    const drag = (event: React.PointerEvent<HTMLDivElement>): void => {
        const { top, height } = event.currentTarget.getBoundingClientRect(), box = area.current!;
        box.scrollTop = shareAt(event.clientY - top, height, box.clientHeight, box.scrollHeight) * (box.scrollHeight - box.clientHeight);
    };
    return (<div className={classNames('th-scroll', { long: isLong }, className)}>
      <div {...rest} ref={area} className="th-scrolled" tabIndex={readable && isLong ? 0 : undefined} onScroll={(event) => {
            measure();
            onScroll?.(event);
        }} onKeyDown={(event) => {
            onKeyDown?.(event);
            const box = area.current!, way = readable && !event.defaultPrevented && event.target === box ? scrollBy(event.key, box.clientHeight) : undefined;
            // At the end the key goes on to what lies below the text.
            if (way !== undefined && (way < 0 ? box.scrollTop > 0 : box.scrollTop < box.scrollHeight - box.clientHeight - 1)) {
                event.preventDefault();
                event.stopPropagation();
                box.scrollTop = Math.min(box.scrollHeight, Math.max(0, box.scrollTop + way));
            }
        }}>
        <div ref={inside}>{children}</div>
      </div>
      <div ref={rail} className={classNames('th-rail', { held: isHeld })} hidden={!isLong} aria-hidden="true" onPointerDown={(event) => {
            // The focus stays where it is.
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setHeld(true);
            drag(event);
        }} onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && drag(event)} onLostPointerCapture={() => setHeld(false)}><i/></div>
    </div>);
};
