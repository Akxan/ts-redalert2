import type { LanRecentPlayRecord } from '@/gui/screen/mainMenu/lan/LanRecentPlay';
import type { MapPhotograph } from '@/gui/screen/mainMenu/room/MapPhotos';
import type { RoomActions } from '@/gui/screen/mainMenu/room/RoomPage';
import { createRoomActions, createRoomPage, type RoomPageOptions } from '@/gui/screen/mainMenu/room/RoomPage';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import type { MenuPage, WayBack } from '@/gui/shell/MenuPage';
import { Plate } from '@/gui/shell/parts';
import { mapViews, type Place, type WorldMap } from '@/gui/shell/world';
import type { CodeReading, ReadingWay } from './CodeReading';
import { InviteQuestion, type InviteQuestionProps } from './component/InviteQuestion';
import './component/lan.css';
import { LanDoors, RecentPlays, type Door } from './component/LanEntrance';
import { JoinSteps, LanJoin } from './component/LanJoin';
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
    onJoin(way: ReadingWay): void;
    onBack(): void;
}
/** Who one is, the three ways into a room, and what was played before. */
export function createEntrancePage({ strings, title, name, world, home, place, isSupported, records, chosenPlay, photoOf, onRename, onChoosePlay, onCreate, onJoin, onBack }: EntranceOptions): MenuPage {
    const open = (id: string, label: string, hint: string, onOpen: () => void): Door => (
        { id, label: strings.get(label), hint: strings.get(hint), disabled: !isSupported, why: strings.get('TS:LanUnsupported'), onOpen });
    return {
        title,
        work: (<LanDoors strings={strings} name={name} onRename={onRename} world={world} doors={[
                open('create', 'TS:LanCreate', 'STT:LanCreate', onCreate), open('scan', 'TS:LanJoin', 'STT:LanJoin', () => onJoin('scan')), open('text', 'TS:LanByHand', 'STT:LanByHand', () => onJoin('text')),
            ]}/>),
        side: isSupported ? <RecentPlays strings={strings} records={records} chosen={chosenPlay} photoOf={photoOf} onChoose={onChoosePlay}/>
            : <Plate className="shell-pad" title={strings.get('TS:LanUnsupported')}>{strings.get('TS:LanUnsupportedDesc')}</Plate>,
        view: () => (place === home ? mapViews.home(home) : { ...mapViews.home(place), ...place, at: { x: 0.54, y: 0.36 } }),
        mark: place,
        keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: strings.get('TS:ShellConfirm') }, { key: 'Esc', label: strings.get('GUI:MainMenu') }],
        back: { label: strings.get('GUI:MainMenu'), onClick: onBack },
    };
}
export interface JoinOptions {
    strings: Strings;
    reading: CodeReading;
    /** Empty until the invitation has been read. */
    reply: string;
    back: WayBack;
    /** Reads another invitation. */
    onRepeat(): void;
}
/** The way into the room of somebody else: his code in, my code out. */
export function createJoinPage({ strings, reading, reply, back, onRepeat }: JoinOptions): MenuPage {
    const { way, isCameraOn, isBusy, text } = reading.state, isScan = way === 'scan';
    return {
        title: strings.get('TS:LanJoin'),
        work: <LanJoin strings={strings} reading={reading} reply={reply}/>,
        side: <JoinSteps strings={strings} isScan={isScan} hasReply={!!reply}/>,
        primary: reply ? undefined
            : isScan ? { label: strings.get(isCameraOn ? 'TS:LanCameraStop' : 'TS:LanCameraOn'), disabled: isBusy, why: strings.get('TS:LanReading'), onClick: reading.turnCamera }
            : { label: strings.get('TS:LanImport'), disabled: isBusy || !text.trim(), why: strings.get(isBusy ? 'TS:LanReading' : 'TS:LanNeedCode'), onClick: () => void reading.read(text) },
        second: reply ? { label: strings.get('TS:LanRepeat'), hint: strings.get('STT:LanRepeat'), icon: 'fresh', onClick: onRepeat }
            : { label: strings.get(isScan ? 'TS:LanTextShow' : 'TS:LanUseScan'), icon: isScan ? 'edit' : 'eye', onClick: reading.switchWay },
        view: mapViews.options(),
        mark: null,
        tip: isBusy ? strings.get('TS:LanReading') : strings.get('TS:LanTextHint'),
        keys: [{ key: 'Esc', label: strings.get('GUI:Back') }],
        back,
    };
}
/** Connected, but the host has not told yet what his room looks like. */
export function createReceivingPage({ strings, title, back }: { strings: Strings; title: string; back: WayBack }): MenuPage {
    return { title, work: <Plate className="shell-fill room-waiting">{strings.get('TS:LanReceiving')}</Plate>, side: <span/>, view: mapViews.options(), mark: null, back };
}
export interface WaitingOptions extends Omit<RoomPageOptions, 'primary' | 'second' | 'question'>, RoomActions {
    /** Open as long as somebody is being let in. */
    invitation?: Omit<InviteQuestionProps, 'strings'>;
}
export function createWaitingPage({ invitation, ...options }: WaitingOptions): MenuPage {
    const { strings } = options;
    return createRoomPage({ ...options, ...createRoomActions(strings, options), question: invitation && <InviteQuestion strings={strings} {...invitation}/> });
}
