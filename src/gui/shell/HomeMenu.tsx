import React, { useLayoutEffect, useRef } from 'react';
import classNames from 'classnames';
import { PixelTitle, useScale } from './parts';
import type { MapLabel, Place, WorldMap } from './world';
export interface HomeEntry {
    id: string;
    label: string;
    /** One sentence about it: below the first entry, for all others in the foot. */
    about: string;
    /** Where on the map it is at home. */
    place: Place;
    /** Words beside the ring there. */
    note?: MapLabel;
    /** Small and at the end: not for playing. */
    isQuiet?: boolean;
    onChoose(): void;
}
export interface HomeMenuProps {
    name: string;
    version: string;
    entries: readonly HomeEntry[];
    /** The one the map shows. */
    chosen: string;
    world: WorldMap;
    onLook(entry: HomeEntry): void;
}
/** Entries on the bare map. A golden line leads from the chosen one to its place in the world. */
export const HomeMenu: React.FC<HomeMenuProps> = ({ name, version, entries, chosen, world, onLook }) => {
    const words = useRef<HTMLElement>(null), { px } = useScale(), { place, note } = entries.find(({ id }) => id === chosen) ?? entries[0];
    useLayoutEffect(() => {
        const lead = (): void => {
            const { x, y, width, height } = placeInFrame(words.current!);
            world.lead({ x: x + width + px * 9, y: y + height * 0.52 });
        };
        world.ring(place, note);
        lead();
        // The large letters get another width when their font is there.
        const observer = new ResizeObserver(lead);
        observer.observe(words.current!);
        return () => observer.disconnect();
    }, [chosen, place.lon, place.lat, note?.title, note?.text, px, world]);
    return (<>
      <div className="shell-brand shell-rise">
        <PixelTitle text={name} size={1.9} tone="plain" level={1}/>
        <span>{version}</span>
      </div>
      <nav className="shell-menu shell-rise">
        {entries.map((entry, i) => {
            const { id, label, about, isQuiet, onChoose } = entry, isChosen = id === chosen;
            return (<button key={id} type="button" className={classNames({ first: !i, quiet: isQuiet, chosen: isChosen })} data-autofocus={isChosen || undefined} onClick={onChoose} onFocus={() => !isChosen && onLook(entry)} onPointerEnter={(event) => event.pointerType === 'mouse' && event.currentTarget.focus({ preventScroll: true })}>
              <span ref={isChosen ? words : undefined}>{i ? label : <PixelTitle text={label} size={4.7}/>}</span>
              {!i && <small>{about}</small>}
            </button>);
        })}
      </nav>
    </>);
};
/** Where an element comes to rest in the frame, also while it still slides in. */
function placeInFrame(element: HTMLElement): { x: number; y: number; width: number; height: number } {
    const { offsetWidth: width, offsetHeight: height } = element;
    let x = 0, y = 0;
    for (let at: HTMLElement | null = element; at && !at.classList.contains('shell'); at = at.offsetParent as HTMLElement | null) {
        x += at.offsetLeft;
        y += at.offsetTop;
    }
    return { x, y, width, height };
}
