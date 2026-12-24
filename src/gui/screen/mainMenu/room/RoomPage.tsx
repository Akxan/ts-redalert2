import React from 'react';
import { PlayersPlate } from '@/gui/screen/mainMenu/lobby/component/PlayersPlate';
import { RulesPlate } from '@/gui/screen/mainMenu/lobby/component/RulesPlate';
import { accessTo, take } from '@/gui/screen/mainMenu/lobby/component/seats';
import type { LobbyFormModel } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobbyForm';
import type { RoomNote } from '@/gui/screen/mainMenu/online/roomNotes';
import { getMapTitle } from '@/gui/mapTitle';
import type { MenuPage, PrimaryAction, SecondAction, WayBack } from '@/gui/shell/MenuPage';
import { mapViews, nationOfCountry } from '@/gui/shell/world';
import type { RoomOptions } from '@/network/online/gameOptions';
import type { MapPhotograph } from './MapPhotos';
import './room.css';
import { RoomCard, type RoomCardProps } from './RoomCard';
import { RoomChat, toLines, type RoomMessage } from './RoomChat';
import { findStarts, placeOfRoomMap } from './roomMap';
import type { Strings } from './Strings';
export interface RoomPageOptions {
    strings: Strings;
    title: string;
    form: LobbyFormModel;
    options: RoomOptions;
    /** Name of the kind of match. */
    mode: string;
    code: string;
    isLocked?: boolean;
    photo?: MapPhotograph;
    /** The first one says how things stand, the others are for the card. */
    notes: readonly RoomNote[];
    invite: RoomCardProps['invite'];
    messages: readonly RoomMessage[];
    /** Letters in one message. */
    maxLength: number;
    /** A country is looked at in an open list. */
    lookedAt?: string;
    primary: PrimaryAction;
    second?: SecondAction;
    back: WayBack;
    /** Lies over the page. */
    question?: React.ReactNode;
    onSay(text: string): void;
    onLook(country: string | undefined): void;
}
/** The waiting room, the same with a server and without one: seats and rules at the left, room and chat at the right, the people as flags on the map. */
export function createRoomPage({ strings, title, form, options, mode, code, isLocked, photo, notes, invite, messages, maxLength, lookedAt, primary, second, back, question, onSay, onLook }: RoomPageOptions): MenuPage {
    const seat = form.activeSlotIndex, place = seat < 0 ? undefined : accessTo(form, seat, 'startPos'), nation = nationOfCountry(lookedAt), [state, ...others] = notes;
    // The table says already whether the player himself is ready.
    const known = ['TS:LanIsReady', 'TS:LanNotReady'].map((key) => strings.get(key)), troubles = others.filter(({ text }) => !known.includes(text));
    return {
        title,
        work: (<>
          <PlayersPlate form={form} onLook={onLook}/>
          <RulesPlate form={form}/>
          {question}
        </>),
        side: (<>
          <RoomCard strings={strings} code={code} isLocked={isLocked} map={{ title: getMapTitle(options, strings), mode, isOfficial: options.mapOfficial }} photo={photo} starts={photo ? findStarts(photo.starts, form.playerSlots, seat) : []} onPick={place && !place.disabled ? (start) => void take(form, seat, 'startPos', start) : undefined} notes={troubles} invite={invite}/>
          <RoomChat strings={strings} lines={toLines(messages, form.playerSlots)} maxLength={maxLength} onSay={onSay}/>
        </>),
        primary,
        second,
        view: nation ? mapViews.nation(nation) : mapViews.room(),
        mark: placeOfRoomMap(options.mapName, options.mapTitle),
        tip: state?.text,
        tipTitle: strings.get('TS:OnlineRoom'),
        keys: [
            { key: 'Tab', label: strings.get('TS:RoomNextField') }, { key: 'Enter', label: strings.get('TS:RoomSend') }, { key: 'Esc', label: back.label ?? strings.get('TS:LanLeave') },
        ],
        back,
    };
}
export interface RoomActions {
    isHost: boolean;
    /** The player himself, if he has a seat. */
    isReady: boolean;
    /** Nothing can be changed now: a match is on, or there is no line. */
    isBusy: boolean;
    /** Why the host cannot start yet. */
    obstacle?: string;
    onStart(): void;
    onReady(): void;
    onChangeMap(): void;
}
/** The amber button and the quiet one beside it: the host starts or takes another map, everybody else says whether he is ready. */
export function createRoomActions(strings: Strings, { isHost, isReady, isBusy, obstacle, onStart, onReady, onChangeMap }: RoomActions): Pick<RoomPageOptions, 'primary' | 'second'> {
    const busy = { disabled: isBusy, why: strings.get('TS:NetStart:playing') };
    return isHost
        ? {
            primary: { label: strings.get('GUI:StartGame'), disabled: isBusy || obstacle !== undefined, why: strings.get(`TS:NetStart:${obstacle ?? 'playing'}`), onClick: onStart },
            second: { label: strings.get('TS:LanChangeMap'), icon: 'search', hint: strings.get('STT:LanChangeMap'), ...busy, onClick: onChangeMap },
        }
        : { primary: { label: strings.get(isReady ? 'TS:LanUnready' : 'TS:LanSetReady'), ...busy, onClick: onReady } };
}
/** Nobody leaves a room with others in it by one key too many. */
export async function mayLeave(strings: Strings, questions: { confirm(message: string, yes: string, no: string): Promise<boolean> }, others: number): Promise<boolean> {
    return others === 0 || questions.confirm(strings.get('TS:RoomLeaveConfirm'), strings.get('TS:LanLeave'), strings.get('TS:RoomStay'));
}
