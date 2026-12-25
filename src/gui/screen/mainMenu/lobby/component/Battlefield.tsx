import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { VirtualFile } from '@/data/vfs/VirtualFile';
import { formatPlace } from '@/gui/shell/formatPlace';
import { Button, MapPhoto, PixelTitle, Plate, useScale, type StartFlag } from '@/gui/shell/parts';
import { placeIn } from '@/gui/shell/parts/rootElement';
import { mapViews, nationOfCountry, nations, placeOf, seatOf, type ListedMap, type MapView, type Place, type WorldMap } from '@/gui/shell/world';
import { photoOf } from '../../mapSel/mapPhotos';
import './lobby.css';
import { accessTo, countryOptions, isObserver, nameOf, take } from './seats';
import { SlotOccupation } from './viewmodel/lobby';
import type { LobbyFormModel } from './viewmodel/lobbyForm';
/** Time of the flight to a country: shorter than to another page, one runs through a list. */
const TO_NATION = 520;
export interface LookedAt {
    view: MapView;
    mark: Place;
    flight?: number;
}
/** What the map behind a lobby shows: the battlefield, or the country that is looked at in a list. For `setPage`. */
export function lookAt(map: ListedMap, country?: string): LookedAt {
    const nation = nationOfCountry(country), place = placeOf(map);
    return nation ? { view: mapViews.nation(nation), mark: seatOf(nation), flight: TO_NATION } : { view: mapViews.battlefield(place), mark: place };
}
export interface BattlefieldProps {
    form: LobbyFormModel;
    world: WorldMap;
    map: ListedMap;
    /** Without it the photo stays dark: a guest who has not got the map yet. */
    file?: VirtualFile;
    /** Name of the kind of match. */
    mode: string;
    isOfficial?: boolean;
    /** The country that is looked at in an open list. */
    country?: string;
    /** Only the host has a button for it. */
    onChooseMap?(): void;
}
/** Right side of a lobby: the photo of the battlefield with a flag for everybody, its name, and on the map of the world where it lies. */
export const Battlefield: React.FC<BattlefieldProps> = ({ form, world, map, file, mode, isOfficial, country, onChooseMap }) => {
    const { strings, playerSlots, activeSlotIndex, mapTitle } = form, box = useRef<HTMLDivElement>(null), photo = photoOf(file), place = placeOf(map), nation = nationOfCountry(country);
    const canPick = activeSlotIndex >= 0 && !!accessTo(form, activeSlotIndex, 'startPos') && !accessTo(form, activeSlotIndex, 'startPos')!.disabled;
    const starts = photo?.starts.map(({ x, y }, start): StartFlag => {
        const seat = playerSlots.findIndex((slot) => slot?.occupation === SlotOccupation.Occupied && !isObserver(slot) && slot.startPos === start), slot = playerSlots[seat];
        const name = slot && nameOf(form, slot), own = !!slot && seat === activeSlotIndex;
        return { x, y, own, colour: slot && (slot.color || UNDECIDED), hint: own || !canPick ? name : name ? strings.get('TS:LobbySwap', name) : strings.get('TS:LobbyStartHere') };
    });
    useWorld(world, box, place, nation);
    return (<>
      {nation && <NationWords form={form} country={country!} at={box}/>}
      <div ref={box} className="lobby-field"><MapPhoto label={mapTitle} picture={photo?.picture} starts={starts} corner={isOfficial === false ? strings.get('TS:LanCustomMap') : undefined} onPick={canPick ? (start) => take(form, activeSlotIndex, 'startPos', start) : undefined}/></div>
      <Plate className="lobby-card">
        <div data-r-tooltip={isOfficial === undefined ? undefined : strings.get(isOfficial ? 'STT:VerifiedMap' : 'STT:UnverifiedMap')}><b>{mapTitle}</b><span>{mode} · {formatPlace(place)}</span></div>
        {onChooseMap && <Button icon="search" label={strings.get('TS:LanChangeMap')} hint={strings.get('STT:SkirmishButtonChooseMap')} onClick={onChooseMap}/>}
      </Plate>
    </>);
};
/** A flag for somebody whose colour is still to be drawn by lot. */
const UNDECIDED = '#9db3d2';
/** The ring at the battlefield with a line to its photo, or a country that shines while somebody thinks about it. */
export function useWorld(world: WorldMap, box: React.RefObject<HTMLElement | null>, { lon, lat }: Place, nation?: ReturnType<typeof nationOfCountry>): void {
    const { rem } = useScale();
    useLayoutEffect(() => {
        const element = box.current!, page = element.closest<HTMLElement>('.shell');
        if (nation) {
            world.light([{ id: nation, side: nations[nation].side }], 200);
            world.ring();
            world.lead();
            return () => world.light([], 200);
        }
        const lead = (): void => {
            // The map belongs to the next page already while this one fades.
            if (page && !element.closest('.leaving')) {
                const { left, top, width, height } = placeIn(page, element);
                world.lead({ x: left, y: top, width, height });
            }
        };
        world.ring({ lon, lat });
        lead();
        if (typeof ResizeObserver !== 'undefined' && page) {
            const observer = new ResizeObserver(lead);
            observer.observe(element);
            observer.observe(page);
            return () => observer.disconnect();
        }
    }, [world, lon, lat, nation, rem]);
}
/** Name and weapon of the country at the free part of the page, where the map shows it. */
const NationWords: React.FC<{ form: LobbyFormModel; country: string; at: React.RefObject<HTMLElement | null> }> = ({ form, country, at }) => {
    const place = at.current?.closest('.shell-side')?.querySelector('.shell-open'), words = useMemo(() => countryOptions(form, form.activeSlotIndex).find(({ value }) => value === country), [form, country]);
    const nation = nationOfCountry(country);
    return place && words && nation ? createPortal(<div className="lobby-nation">
        <PixelTitle text={words.text} size={2.7} tone={nations[nation].side === 'soviet' ? 'red' : 'blue'}/>
        <p>{words.more && <b>{words.more}</b>}{words.hint}</p>
      </div>, place) : null;
};
