import type { LanRecentPlayRecord } from '@/gui/screen/mainMenu/lan/LanRecentPlay';
import type { MapPhotograph } from '@/gui/screen/mainMenu/room/MapPhotos';
import type { RoomActions } from '@/gui/screen/mainMenu/room/RoomPage';
import { createRoomActions, createRoomPage, type RoomPageOptions } from '@/gui/screen/mainMenu/room/RoomPage';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import type { MenuPage, WayBack } from '@/gui/shell/MenuPage';
import { Plate } from '@/gui/shell/parts';
import { mapViews, type Place, type WorldMap } from '@/gui/shell/world';
import { CODE_LENGTH } from '@/network/lan/roomCode';
import { InviteQuestion, type InviteQuestionProps } from './component/InviteQuestion';
import './component/lan.css';
import { LanDoors, RecentPlays, type Door } from './component/LanEntrance';
import { JoinSteps, LanJoin, type LanJoinProps } from './component/LanJoin';
export interface EntranceOptions {
    strings: Strings;
    title: string;
    name: string;
    world: WorldMap;
    /** Where the flag of the player stands. */
    home: Place;
    /** What the golden line leads to: the same, or the battlefield of the chosen match. */
    place: Place;
    /** This browser can reach other computers. */
    isSupported: boolean;
    records: readonly LanRecentPlayRecord[];
    chosenPlay?: string;
    photoOf(record: LanRecentPlayRecord): MapPhotograph | undefined;
    onRename(name: string): string;
    onChoosePlay(gameId: string): void;
    onCreate(): void;
    onJoin(): void;
    onBack(): void;
}
/** Who one is, the two ways into a room, and what was played before. */
export function createEntrancePage({ strings, title, name, world, home, place, isSupported, records, chosenPlay, photoOf, onRename, onChoosePlay, onCreate, onJoin, onBack }: EntranceOptions): MenuPage {
    const open = (id: string, label: string, hint: string, onOpen: () => void): Door => (
        { id, label: strings.get(label), hint: strings.get(hint), disabled: !isSupported, why: strings.get('TS:LanUnsupported'), onOpen });
    return {
        title,
        work: (<LanDoors strings={strings} name={name} onRename={onRename} world={world} doors={[
                open('create', 'TS:LanCreate', 'STT:LanCreate', onCreate), open('join', 'TS:LanJoin', 'STT:LanJoin', onJoin),
            ]}/>),
        side: isSupported ? <RecentPlays strings={strings} records={records} chosen={chosenPlay} photoOf={photoOf} onChoose={onChoosePlay}/>
            : <Plate className="shell-pad" title={strings.get('TS:LanUnsupported')}>{strings.get('TS:LanUnsupportedDesc')}</Plate>,
        view: () => (place === home ? mapViews.home(home) : { ...mapViews.home(place), ...place, at: { x: 0.54, y: 0.36 } }),
        mark: place,
        keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: strings.get('TS:ShellConfirm') }, { key: 'Esc', label: strings.get('GUI:MainMenu') }],
        back: { label: strings.get('GUI:MainMenu'), onClick: onBack },
    };
}
export interface JoinOptions extends LanJoinProps {
    back: WayBack;
}
/** The way into the room of somebody else. */
export function createJoinPage({ back, ...options }: JoinOptions): MenuPage {
    const { strings, code, isBusy, onSubmit } = options, isWhole = code.length === CODE_LENGTH;
    return {
        title: strings.get('TS:LanJoin'),
        work: <LanJoin {...options}/>,
        side: <JoinSteps strings={strings}/>,
        primary: { label: strings.get('TS:LanJoin'), disabled: isBusy || !isWhole, why: strings.get(isBusy ? 'TS:LanEntering' : 'TS:LanNeedCode'), onClick: onSubmit },
        view: mapViews.options(),
        mark: null,
        tip: strings.get(isBusy ? 'TS:LanEntering' : 'TS:LanCodeHint'),
        keys: [{ key: 'Enter', label: strings.get('TS:LanJoin') }, { key: 'Esc', label: strings.get('GUI:Back') }],
        back,
    };
}
/** Connected, but the host has not told yet what his room looks like. */
export function createReceivingPage({ strings, title, back }: { strings: Strings; title: string; back: WayBack }): MenuPage {
    return { title, work: <Plate className="shell-fill room-waiting">{strings.get('TS:LanReceiving')}</Plate>, side: <span/>, view: mapViews.options(), mark: null, back };
}
export interface WaitingOptions extends Omit<RoomPageOptions, 'primary' | 'second' | 'question'>, RoomActions {
    /** Open as long as the player tells the others the code. */
    invitation?: Omit<InviteQuestionProps, 'strings'>;
}
export function createWaitingPage({ invitation, ...options }: WaitingOptions): MenuPage {
    const { strings } = options;
    return createRoomPage({ ...options, ...createRoomActions(strings, options), question: invitation && <InviteQuestion strings={strings} {...invitation}/> });
}
