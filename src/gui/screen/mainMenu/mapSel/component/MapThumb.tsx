import React, { useEffect, useRef, useState } from 'react';
import { MapPhoto } from '@/gui/shell/parts';
import { MapThumbs } from '../MapThumbs';
import './mapSel.css';
export interface MapThumbProps {
    fileName: string;
    /** Name of the map. */
    label: string;
    thumbs: MapThumbs;
}
/** Small picture of a map at the left of a `ListRow`. It comes when the row does. */
export const MapThumb: React.FC<MapThumbProps> = React.memo(({ fileName, label, thumbs }) => {
    const box = useRef<HTMLDivElement>(null), [, redraw] = useState(0), picture = MapThumbs.get(fileName);
    useEffect(() => {
        if (picture) {
            return;
        }
        let takeBack: (() => void) | undefined;
        const see = (isSeen: boolean): void => {
            takeBack?.();
            takeBack = isSeen ? thumbs.want(fileName, () => redraw((count) => count + 1)) : undefined;
        };
        const watcher = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver((entries) => see(entries[entries.length - 1].isIntersecting));
        watcher ? watcher.observe(box.current!) : see(true);
        return () => {
            watcher?.disconnect();
            takeBack?.();
        };
    }, [fileName, thumbs, !picture]);
    return <div ref={box} className="map-thumb"><MapPhoto small label={label} picture={picture}/></div>;
});
