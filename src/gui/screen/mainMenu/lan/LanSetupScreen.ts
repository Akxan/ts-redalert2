import { MusicType } from '@/engine/sound/Music';
import type { PregameMapSelectionResult } from '@/gui/screen/mainMenu/lobby/PregameController';
import { PregameController } from '@/gui/screen/mainMenu/lobby/PregameController';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { createRoomFormProps, findMissingTeam, readRoomOptions } from '@/gui/screen/mainMenu/lobby/roomForm';
import type { LanRecentPlayRecord } from '@/gui/screen/mainMenu/lan/LanRecentPlay';
import { MainMenuRoute } from '@/gui/screen/mainMenu/MainMenuRoute';
import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { findRoomChanges } from '@/gui/screen/mainMenu/online/roomChanges';
import { describeRoom } from '@/gui/screen/mainMenu/online/roomNotes';
import { MapPhotos } from '@/gui/screen/mainMenu/room/MapPhotos';
import type { RoomMessage } from '@/gui/screen/mainMenu/room/RoomChat';
import { mayLeave } from '@/gui/screen/mainMenu/room/RoomPage';
import { PeopleOnMap } from '@/gui/screen/mainMenu/room/roomMap';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { MainMenuScreenType, ScreenType } from '@/gui/screen/ScreenType';
import type { MenuPage, WayBack } from '@/gui/shell/MenuPage';
import { nationOfCountry, nations, placeOf, seatOf, type Place } from '@/gui/shell/world';
import { StorageKey } from '@/LocalPrefs';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { LanMeshSession, type LanMeshChatEntry, type LanMeshNotice } from '@/network/lan/LanMeshSession';
import { LanRoomSession, type LanRoomSnapshot } from '@/network/lan/LanRoomSession';
import { CODE_LENGTH, showRoomCode } from '@/network/lan/roomCode';
import { RoomDoor } from '@/network/lan/RoomDoor';
import { computeFingerprint, createMapLibrary } from '@/network/online/browserClient';
import { choiceOf } from '@/network/online/gameOptions';
import { getMapTitle } from '@/gui/mapTitle';
import type { OnlineMatch } from '@/network/online/OnlineClient';
import { MAX_CHAT_LENGTH, type OnlineErrorCode, type RoomState } from '@/network/online/protocol';
import { describeLanError } from './lanFaults';
import { createEntrancePage, createJoinPage, createReceivingPage, createWaitingPage } from './lanPages';

interface RootController {
    goToScreen(screenType: number, params?: any): void;
}

interface Rules {
    getMultiplayerCountries(): any[];
    getMultiplayerColors(): Map<number, any>;
    mpDialogSettings: any;
    general?: any;
}

interface GameMode {
    id: number;
    label: string;
    mpDialogSettings: any;
}

interface GameModes {
    getAll(): GameMode[];
    getById(id: number): GameMode;
}

interface MapListEntry {
    fileName: string;
    uiName: string;
    maxSlots: number;
    getFullMapTitle(strings: any): string;
}

interface MapList {
    getAll(): MapListEntry[];
    getByName(name: string): MapListEntry;
    addFromMapFile(file: any): void;
}

interface MapFileLoader {
    load(mapName: string): Promise<any>;
}

interface LocalPrefs {
    getItem(key: string): string | undefined;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

interface MessageBoxApi {
    show(message: string, buttonText?: string, onClose?: () => void): void;
    confirm(message: string, confirmLabel: string, cancelLabel: string): Promise<boolean>;
}

const MAX_RECENT_LAN_PLAYS = 8;
const MAX_MESSAGES = 180;
/** Pages of this screen, from the outer to the inner one. */
const PAGES = ['entrance', 'join', 'room'] as const;
type LanPage = typeof PAGES[number];

/** Play without a server. Its room outlives this screen: one can look at other pages and come back. */
export class LanSetupScreen extends MainMenuScreen {
    declare public title: string;
    declare public musicType: MusicType;

    /** The page that is shown, nothing while another screen is in front. */
    private page?: LanPage;
    private isJoining = false;
    private isInviting = false;
    /** On the way into the room of somebody else. */
    private isEntering = false;
    private typed = '';
    private fault?: string;
    private chosenPlay?: string;
    private lookedAt?: string;
    private messages: readonly RoomMessage[] = [];
    /** The room as it was before the last change. */
    private room?: RoomState;
    private frame?: number;
    private readonly people = new PeopleOnMap();

    private readonly meshSession = new LanMeshSession();
    private readonly roomSession: LanRoomSession;
    private pregameController: PregameController;
    private readonly door: RoomDoor;
    private readonly photos: MapPhotos;

    constructor(
        private readonly rootController: RootController,
        private readonly strings: Strings,
        private readonly rules: Rules,
        private readonly mapFileLoader: MapFileLoader,
        private readonly mapList: MapList,
        private readonly gameModes: GameModes,
        private readonly localPrefs: LocalPrefs,
        private readonly messageBoxApi: MessageBoxApi
    ) {
        super();
        this.title = this.strings.get('TS:HomeLan');
        this.musicType = MusicType.Intro;
        const savedLanPlayerName = this.localPrefs.getItem(StorageKey.LanPlayerName)?.trim();
        this.meshSession.updateSelfName(savedLanPlayerName || this.strings.get('TS:PlayerNameOf', this.meshSession.getSelf().id.slice(0, 4).toUpperCase()));
        this.photos = new MapPhotos(this.mapFileLoader, () => this.refreshSoon());
        this.pregameController = this.createPregameController();
        this.roomSession = new LanRoomSession(this.meshSession, createMapLibrary(this.mapFileLoader), computeFingerprint);
        this.door = new RoomDoor(this.meshSession, () => this.refreshSoon());
        // What is said while the player looks at another page is there when he comes back.
        this.meshSession.onNotice.subscribe(this.handleNotice);
        this.meshSession.onChat.subscribe(this.handleChat);
        this.roomSession.onError.subscribe(this.handleError);
        // Others can come in as long as there is a room, whatever its host is looking at.
        this.roomSession.onSnapshotChange.subscribe(this.keepDoor);
    }

    onEnter(): void {
        this.isJoining = false;
        this.show();
    }

    onLeave(): void {
        this.page = undefined;
        this.roomSession.onSnapshotChange.unsubscribe(this.handleRoomSnapshot);
        this.roomSession.onMatch.unsubscribe(this.handleMatch);
        this.stopEntering();
        if (this.frame !== undefined) {
            cancelAnimationFrame(this.frame);
            this.frame = undefined;
        }
    }

    onStack(): void {
        this.onLeave();
    }

    async onUnstack(params?: PregameMapSelectionResult): Promise<void> {
        if (params) {
            await this.useMap(params);
        }
        this.show();
    }

    /** Leaving the screen keeps the room; this gives it up as well. */
    dispose(): void {
        this.door.leave();
        this.meshSession.leaveRoom();
        this.door.keep(undefined);
    }

    private show(): void {
        this.roomSession.onSnapshotChange.subscribe(this.handleRoomSnapshot);
        this.roomSession.onMatch.subscribe(this.handleMatch);
        this.page = this.findPage();
        this.people.forget();
        this.refresh();
    }

    private findPage(): LanPage {
        const { mesh, room } = this.roomSession.getSnapshot();
        return !room && this.isEntering ? 'join' : room || mesh.isInRoom ? 'room' : this.isJoining ? 'join' : 'entrance';
    }

    /** Many things can change at once, the page is made only once for them. */
    private refreshSoon(): void {
        if (this.page) {
            this.frame ??= requestAnimationFrame(() => {
                this.frame = undefined;
                this.refresh();
            });
        }
    }

    private refresh(): void {
        const next = this.findPage(), snapshot = this.roomSession.getSnapshot();
        if (!this.page) {
            return;
        }
        if (next !== this.page) {
            this.controller.turnPage(PAGES.indexOf(next) > PAGES.indexOf(this.page) ? 'in' : 'back');
            this.page = next;
            this.people.forget();
        }
        if (next !== 'join') {
            this.isJoining = false;
        }
        this.isInviting &&= snapshot.canInvite;
        ((window as any).__ra2debug ??= {}).lan = { meshSnapshot: snapshot.mesh, roomSnapshot: snapshot };
        if (next === 'entrance') {
            this.showEntrance();
        }
        else if (next === 'join') {
            this.controller.setPage(this.createJoin());
        }
        else if (snapshot.room) {
            this.showRoom(snapshot, snapshot.room);
        }
        else {
            this.controller.setPage(createReceivingPage({ strings: this.strings, title: this.title, back: this.leaving() }));
        }
    }

    private showEntrance(): void {
        const { strings, controller } = this, records = this.getRecentPlays().map((record) => ({ ...record, mapTitle: getMapTitle(record, this.strings) })), { name } = this.meshSession.getSelf();
        const { countryId, colorId } = this.pregameController.loadPlayerLook(), nation = nationOfCountry(this.pregameController.getCountryNameById(countryId));
        const chosen = records.find(({ gameId }) => gameId === this.chosenPlay);
        const home = nation ? seatOf(nation) : this.findBattlefield(records[0]?.mapTitle);
        const place = chosen ? this.findBattlefield(chosen.mapTitle) : home;
        controller.setPage(createEntrancePage({
            strings, name, records,
            title: this.title,
            world: controller.world,
            place, home,
            chosenPlay: chosen?.gameId,
            isSupported: typeof RTCPeerConnection !== 'undefined',
            photoOf: ({ mapTitle }) => {
                const map = this.findMap(mapTitle);
                return map && this.photos.small(map.fileName);
            },
            onRename: (text) => this.rename(text),
            onChoosePlay: (gameId) => {
                this.chosenPlay = gameId;
                this.refresh();
            },
            onCreate: () => void this.handleCreateRoom(),
            onJoin: () => this.openJoin(),
            onBack: () => controller.goToScreen(MainMenuScreenType.Home),
        }));
        // Beside the battlefield of an old match his own flag would only be in the way.
        controller.world.flags(nation && !chosen ? [{ ...seatOf(nation), nation, name, colour: this.pregameController.getColorNameById(colorId) || undefined }] : []);
        controller.world.ring(place, chosen ? { title: chosen.mapTitle, text: chosen.modeLabel } : nation ? undefined : { title: name });
        controller.world.light(nation ? [{ id: nation, side: nations[nation].side }] : []);
    }

    private createJoin(): MenuPage {
        return createJoinPage({
            strings: this.strings,
            code: this.typed,
            isBusy: this.isEntering,
            error: this.fault,
            onChange: (code) => {
                const isNew = code !== this.typed;
                this.typed = code;
                this.fault = isNew ? undefined : this.fault;
                this.refresh();
                if (isNew && code.length === CODE_LENGTH) {
                    void this.enterRoom();
                }
            },
            onSubmit: () => void this.enterRoom(),
            back: { label: this.title, onClick: () => this.leaveJoin() },
        });
    }

    private showRoom({ mesh, member, isHost, canInvite, obstacles }: LanRoomSnapshot, room: RoomState): void {
        const { strings, controller, roomSession } = this, { options } = room, isBusy = room.phase === 'match';
        const form = createRoomFormProps(this.pregameController, {
            strings, room, memberId: mesh.self.id,
            send: (wish) => roomSession.send(wish),
        });
        controller.setPage(createWaitingPage({
            strings, form, options, isHost, isBusy,
            isReady: !!member?.ready,
            obstacle: obstacles[0],
            title: this.title,
            mode: strings.get(this.gameModes.getById(options.gameMode).label),
            code: showRoomCode(mesh.roomId ?? ''),
            photo: roomSession.map.state !== 'ready' ? undefined
                : this.photos.get(options.mapDigest, async () => VirtualFile.fromBytes(await roomSession.map.load(), options.mapName)),
            notes: describeRoom(strings, room, mesh.self.id, roomSession.map, true),
            invite: { hint: strings.get('STT:LanInvite'), disabled: !canInvite, why: strings.get(isBusy ? 'TS:NetStart:playing' : 'STT:LanInviteFull'), onClick: () => this.turnInvite(true) },
            invitation: this.isInviting ? { code: mesh.roomId ?? '', page: this.door.page ?? location.origin + location.pathname, isOpen: this.door.isOpen, onClose: () => this.turnInvite(false) } : undefined,
            messages: this.messages,
            maxLength: MAX_CHAT_LENGTH,
            lookedAt: this.lookedAt,
            back: this.leaving(),
            onSay: (text) => this.say(text),
            onLook: (country) => {
                this.lookedAt = country;
                this.refreshSoon();
            },
            onStart: () => roomSession.send({ type: 'start' }),
            onReady: () => member && roomSession.send({ type: 'ready', ready: !member.ready }),
            onChangeMap: () => void this.selectMap(),
        }));
        this.people.show(controller.world, form.playerSlots, form.activeSlotIndex);
    }

    private leaving(): WayBack {
        return { label: this.strings.get('TS:LanLeave'), onClick: () => void this.leaveRoom() };
    }

    /** The first map opens the room; later ones only change its options, everybody keeps his seat. */
    private async useMap(selection: PregameMapSelectionResult): Promise<void> {
        await this.pregameController.applyMapSelection(selection);
        const options = readRoomOptions(this.pregameController);
        if (!options) {
            this.tell('TS:RoomMapUnfit');
        }
        else if (this.roomSession.getSnapshot().isHost) {
            this.roomSession.send({ type: 'set-options', options });
        }
        else {
            this.roomSession.startHosting(options, choiceOf(this.pregameController.getGameOpts().humanPlayers[0]));
        }
    }

    private readonly handleRoomSnapshot = ({ room }: LanRoomSnapshot): void => {
        if (room && this.room?.id === room.id) {
            // Who comes and goes is told by the mesh.
            findRoomChanges(this.room, room).filter(({ kind }) => kind === 'map' || kind === 'match-over').forEach(({ kind, name = '' }) =>
                this.addMessage({ text: this.strings.get(`TS:OnlineChange:${kind}`, name) }));
        }
        this.room = room;
        const wish = room && this.gameModes.getById(room.options.gameMode).mpDialogSettings.mustAlly &&
            findMissingTeam(room, this.meshSession.getSelf().id);
        if (wish) {
            this.roomSession.send(wish);
        }
        this.refreshSoon();
    };

    private readonly handleNotice = (notice: LanMeshNotice): void => {
        const text = this.strings.get(`TS:LanNotice:${notice.kind}`, ...('name' in notice ? [notice.name] : []));
        const last = this.messages[this.messages.length - 1];
        // Every new invitation could tell the same once more.
        if (!last || last.text !== text || last.from !== undefined) {
            this.addMessage({ text });
        }
        if (this.page && !this.roomSession.getSnapshot().room) {
            // There is no chat yet that could say it.
            this.controller.say(text);
        }
    };

    private readonly handleChat = ({ from, text, timestamp }: LanMeshChatEntry): void => {
        this.addMessage({ from: from.name, text, time: new Date(timestamp) });
    };

    private readonly handleError = (code: OnlineErrorCode): void => {
        this.addMessage({ text: this.strings.get(`TS:NetError:${code}`) });
    };

    private readonly handleMatch = ({ session, map }: OnlineMatch): void => {
        this.recordRecentPlay(session.descriptor.gameId, session.descriptor.timestamp);
        this.rootController.goToScreen(ScreenType.Game, {
            matchSession: session,
            map,
            returnTo: new MainMenuRoute(MainMenuScreenType.LanSetup, {}),
        });
    };

    private addMessage(message: RoomMessage): void {
        this.messages = [...this.messages.slice(1 - MAX_MESSAGES), message];
        this.refreshSoon();
    }

    private say(text: string): void {
        try {
            this.meshSession.sendChat(text);
        }
        catch (error) {
            this.addMessage({ text: describeLanError(this.strings, error) });
        }
    }

    private rename(name: string): string {
        this.meshSession.updateSelfName(name);
        const { name: holding } = this.meshSession.getSelf();
        this.localPrefs.setItem(StorageKey.LanPlayerName, holding);
        this.refreshSoon();
        return holding;
    }

    private createPregameController(): PregameController {
        return new PregameController(
            this.strings,
            this.rules,
            this.mapFileLoader,
            this.mapList,
            this.gameModes,
            this.localPrefs,
            this.meshSession.getSelf().name
        );
    }

    private async handleCreateRoom(): Promise<void> {
        if (!this.pregameController.isInitialized()) {
            try {
                await this.pregameController.initialize();
            }
            catch (error) {
                console.error('[LanSetupScreen] No map for a new room', error);
                this.tell('TXT_DOWNLOAD_FAILED');
                return;
            }
        }
        this.pregameController.updateSelfName(this.meshSession.getSelf().name);
        await this.selectMap();
    }

    private async selectMap(): Promise<void> {
        await this.controller.pushScreen(MainMenuScreenType.MapSelection, {
            lobbyType: LobbyType.MultiplayerHost,
            gameOpts: this.pregameController.getGameOpts(),
            usedSlots: () => this.pregameController.getUsedSlots(),
            from: this.title,
        });
    }

    private readonly keepDoor = ({ mesh, isHost, canInvite }: LanRoomSnapshot): void => this.door.keep(isHost && canInvite ? mesh.roomId : undefined);

    private openJoin(): void {
        this.isJoining = true;
        this.typed = '';
        this.fault = undefined;
        this.refresh();
    }

    private leaveJoin(): void {
        this.stopEntering();
        this.isJoining = false;
        this.refreshSoon();
    }

    private stopEntering(): void {
        this.door.leave();
        if (this.isEntering) {
            this.isEntering = false;
            this.meshSession.leaveRoom();
        }
    }

    private async enterRoom(): Promise<void> {
        const { typed } = this;
        if (this.isEntering || typed.length !== CODE_LENGTH) {
            return;
        }
        this.isEntering = true;
        this.fault = undefined;
        this.refreshSoon();
        try {
            await this.door.enter(typed);
            this.isEntering = false;
        }
        catch (error) {
            // Whoever has gone back does not want to know any more.
            if ((error as Error)?.name !== 'AbortError') {
                this.isEntering = false;
                this.fault = describeLanError(this.strings, error);
            }
        }
        this.refreshSoon();
    }

    private turnInvite(isOn: boolean): void {
        this.isInviting = isOn;
        this.refresh();
    }

    private async leaveRoom(): Promise<void> {
        if (!await mayLeave(this.strings, this.messageBoxApi, (this.roomSession.getSnapshot().room?.members.length ?? 1) - 1)) {
            return;
        }
        this.meshSession.leaveRoom();
        this.messages = [];
        this.isInviting = false;
        this.pregameController = this.createPregameController();
        this.refreshSoon();
    }

    private findMap(title: string | undefined): MapListEntry | undefined {
        return title === undefined ? undefined : this.mapList.getAll().find((map) => map.getFullMapTitle(this.strings) === title);
    }

    /** Where a map lies in the world, of which only the title is known. */
    private findBattlefield(title = ''): Place {
        return placeOf(this.findMap(title) ?? { fileName: '', uiName: `NOSTR:${title}` });
    }

    private tell(message: string): void {
        this.messageBoxApi.show(this.strings.get(message), this.strings.get('GUI:Ok'));
    }

    private getRecentPlays(): LanRecentPlayRecord[] {
        const raw = this.localPrefs.getItem(StorageKey.LanRecentPlays);
        if (!raw) {
            return [];
        }
        try {
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
                return [];
            }
            return parsed
                .filter((entry): entry is LanRecentPlayRecord => Boolean(
                    entry &&
                    typeof entry.gameId === 'string' &&
                    typeof entry.roomId === 'string' &&
                    (entry.role === 'host' || entry.role === 'guest') &&
                    typeof entry.modeLabel === 'string' &&
                    typeof entry.mapTitle === 'string' &&
                    typeof entry.timestamp === 'number' &&
                    Array.isArray(entry.memberNames)
                ))
                .sort((left, right) => right.timestamp - left.timestamp)
                .slice(0, MAX_RECENT_LAN_PLAYS);
        }
        catch (error) {
            console.warn('[LanSetupScreen] Failed to read recent LAN plays', error);
            return [];
        }
    }

    private saveRecentPlays(records: LanRecentPlayRecord[]): void {
        this.localPrefs.setItem(
            StorageKey.LanRecentPlays,
            JSON.stringify(records.slice(0, MAX_RECENT_LAN_PLAYS))
        );
    }

    private recordRecentPlay(gameId: string, timestamp: number): void {
        const { mesh, isHost, room } = this.roomSession.getSnapshot();
        const { options, members } = room as RoomState;
        const recentRecord: LanRecentPlayRecord = {
            gameId,
            roomId: mesh.roomId ?? '',
            role: isHost ? 'host' : 'guest',
            modeLabel: this.strings.get(this.gameModes.getById(options.gameMode).label),
            mapName: options.mapName,
            mapTitle: options.mapTitle,
            mapOfficial: options.mapOfficial,
            memberNames: members.map((member) => member.name),
            memberCount: members.length,
            timestamp,
        };
        const nextRecentPlays = [
            recentRecord,
            ...this.getRecentPlays().filter((entry) => entry.gameId !== recentRecord.gameId),
        ];
        this.saveRecentPlays(nextRecentPlays);
    }
}
