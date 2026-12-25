import React, { useLayoutEffect, useRef } from 'react';
import { Field, Icon, List, ListRow, Plate, Select, Words, type SelectOption } from '@/gui/shell/parts';
import type { MapThumbs } from '../MapThumbs';
import { nameOf, pickMaps, sizesOf, sizeText, SortType, type MapEntry, type MapFilter } from '../mapChoice';
import { MapThumb } from './MapThumb';
import './mapSel.css';
export interface MapMode {
    id: number;
    label: string;
    description?: string;
}
export interface MapFinderProps {
    strings: { get(key: string, ...args: unknown[]): string };
    /** All of them. */
    maps: readonly MapEntry[];
    modes: readonly MapMode[];
    filter: MapFilter;
    /** File name of the map the page shows. */
    chosen: string;
    thumbs: MapThumbs;
    onFilter(change: Partial<MapFilter>): void;
    onChoose(fileName: string): void;
    onUse(fileName: string): void;
}
/** So many kinds of match stand beside the name of a map. */
const MODES_SHOWN = 2;
const EVERY = -1, ANY = 'any';
/** Left side of the choice of a map: search and filters, and all maps with their pictures. */
export const MapFinder: React.FC<MapFinderProps> = ({ strings, maps, modes, filter, chosen, thumbs, onFilter, onChoose, onUse }) => {
    const box = useRef<HTMLDivElement>(null), found = pickMaps(maps, filter), official = maps.filter(({ isOfficial }) => isOfficial).length, own = maps.length - official;
    const chosenRow = (): HTMLElement | null | undefined => box.current?.querySelector<HTMLElement>('[role=option][aria-selected=true]');
    // The page gives it the focus when it opens.
    useLayoutEffect(() => chosenRow()?.setAttribute('data-autofocus', ''), []);
    const sizes: SelectOption<number | string>[] = [
        { value: ANY, text: strings.get('TS:MapAnySize') },
        ...sizesOf(maps).map((size) => ({ value: size, text: strings.get('TS:LanPlayers', size), short: strings.get('TS:LanPlayers', size) })),
        ...(own ? [{ value: 'own', text: strings.get('TS:LanCustomMap'), mark: <Icon name="file"/> }] : []),
    ];
    const name = strings.get('TS:SortName'), slots = strings.get('TS:SortMaxSlots');
    const orders = [[SortType.None, strings.get('TS:MapInOrder')], [SortType.NameAsc, `${name} ↓`], [SortType.NameDesc, `${name} ↑`], [SortType.MaxSlotsAsc, `${slots} ↓`], [SortType.MaxSlotsDesc, `${slots} ↑`]] as const;
    return (<Plate className="shell-fill map-finder">
      <div ref={box} className="map-finds">
        <div className="map-filters" onKeyDown={(event) => {
            // One step back is an empty field, not another page.
            if (event.key === 'Escape' && filter.search && event.target instanceof HTMLInputElement) {
                event.stopPropagation();
                onFilter({ search: '' });
            }
        }}>
          <Field icon="search" label={strings.get('TS:MapSearch')} placeholder={strings.get('TS:MapSearch')} value={filter.search} maxLength={40} onChange={(search) => onFilter({ search })} onSubmit={() => {
            if (found.length && !found.some(({ fileName }) => fileName === chosen)) {
                onChoose(found[0].fileName);
            }
            // The row is only chosen once the page is drawn anew.
            setTimeout(() => chosenRow()?.focus());
        }}/>
          <Select label={strings.get('TS:MapSizes')} value={filter.size ?? ANY} options={sizes} onChange={(size) => onFilter({ size: size === ANY ? undefined : size as MapFilter['size'] })}/>
          <Select label={strings.get('STT:SortBy')} value={filter.sort} options={orders.map(([value, text]) => ({ value, text }))} onChange={(sort) => onFilter({ sort })}/>
        </div>
        <Words label={strings.get('GUI:GameType')} value={filter.mode ?? EVERY} onChange={(id) => onFilter({ mode: id === EVERY ? undefined : id })} tabs={[
            { id: EVERY, label: strings.get('TS:MapAllModes') },
            ...modes.map(({ id, label, description }) => ({ id, label: strings.get(label), hint: description ? strings.get(description) : undefined })),
        ]}/>
        <List label={strings.get('GUI:GameMap')} empty={strings.get('TS:NoMapsFound')} foot={<><span>{strings.get('TS:MapCount', found.length)}</span><span>{strings.get('TS:MapCounts', official, own)}</span></>}>
          {found.map((map) => (<ListRow key={map.fileName} title={nameOf(map)} chosen={map.fileName === chosen} picture={<MapThumb fileName={map.fileName} label={map.title} thumbs={thumbs}/>}
                detail={modes.filter(({ id }) => map.modes.includes(id)).slice(0, MODES_SHOWN).map(({ label }) => strings.get(label)).join(' · ')}
                value={<>{!map.isOfficial && <Icon name="file"/>}{sizeText(map.maxSlots)}</>}
                onChoose={() => onChoose(map.fileName)} onUse={() => onUse(map.fileName)}/>))}
        </List>
      </div>
    </Plate>);
};
