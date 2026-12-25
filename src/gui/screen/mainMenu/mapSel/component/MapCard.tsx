import React, { useLayoutEffect, useRef } from 'react';
import { formatPlace } from '@/gui/shell/formatPlace';
import { MapPhoto, Plate, Select } from '@/gui/shell/parts';
import { placeOf, type WorldMap } from '@/gui/shell/world';
import { useWorld } from '../../lobby/component/Battlefield';
import type { MapEntry } from '../mapChoice';
import type { MapPicture } from '../mapPhotos';
import type { MapFinderProps, MapMode } from './MapFinder';
import './mapSel.css';
export interface MapCardProps extends Pick<MapFinderProps, 'strings' | 'maps'> {
    map: MapEntry;
    photo?: MapPicture;
    /** Instead of the picture: it is still on its way, or it does not come. */
    note?: string;
    /** Kinds of match the map is made for. */
    modes: readonly MapMode[];
    mode: number;
    world: WorldMap;
    onMode(id: number): void;
}
/** Right side of the choice of a map: its photo, its name and the kind of match. On the map of the world every battlefield is a point of light. */
export const MapCard: React.FC<MapCardProps> = ({ strings, maps, map, photo, note, modes, mode, world, onMode }) => {
    const box = useRef<HTMLDivElement>(null), place = placeOf(map);
    useWorld(world, box, place);
    useLayoutEffect(() => world.points(maps.map((other) => ({ ...placeOf(other), isOfficial: other.isOfficial }))), [world, maps]);
    const options = modes.map(({ id, label, description }) => ({ value: id, text: strings.get(label), hint: description ? strings.get(description) : undefined }));
    return (<>
      <div ref={box} className="lobby-field"><MapPhoto label={map.title} picture={photo?.picture} starts={photo?.starts} corner={note ?? (map.isOfficial ? undefined : strings.get('TS:LanCustomMap'))}/></div>
      <Plate className="lobby-card">
        <div data-r-tooltip={strings.get(map.isOfficial ? 'STT:VerifiedMap' : 'STT:UnverifiedMap')}><b>{map.title}</b><span>{options.length > 1 ? '' : `${options[0]?.text ?? ''} · `}{formatPlace(place)}</span></div>
        {options.length > 1 && <Select className="map-mode" label={strings.get('GUI:GameType')} value={mode} options={options} onChange={onMode}/>}
      </Plate>
    </>);
};
