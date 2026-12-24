import { createElement } from 'react';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { Engine } from '@/engine/Engine';
import type { MapManifest } from '@/engine/MapManifest';
import { MusicType } from '@/engine/sound/Music';
import { OBS_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_COUNTRY_ID } from '@/game/gameopts/constants';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import type { PregameController, PregameMapSelectionResult } from '@/gui/screen/mainMenu/lobby/PregameController';
import { createRoomFormProps, findMissingTeam, readRoomOptions } from '@/gui/screen/mainMenu/lobby/roomForm';
import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { MapPhotos } from '@/gui/screen/mainMenu/room/MapPhotos';
import { createRoomActions, createRoomPage, mayLeave } from '@/gui/screen/mainMenu/room/RoomPage';
import { PeopleOnMap } from '@/gui/screen/mainMenu/room/roomMap';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { turnPage } from '@/gui/screen/mainMenu/room/turnPage';
import { MainMenuScreenType } from '@/gui/screen/ScreenType';
import { placeOf, type Place } from '@/gui/shell/world';
import { choiceOf, type RoomOptions } from '@/network/online/gameOptions';
import type { OnlineClient } from '@/network/online/OnlineClient';
import { findStartObstacles, MAX_CHAT_LENGTH, type OnlineErrorCode, type RoomMember, type RoomState, type RoomSummary } from '@/network/online/protocol';
import { ConnectingQuestion, OnlineQuestions, RefusalQuestion, type OnlineQuestion } from './component/OnlineQuestions';
import type { OnlineLobby } from './OnlineLobby';
import { createRoomsPage } from './onlinePages';
import { findQuickRoom, listRooms, type RoomFilter } from './onlineRooms';
import { describeRoom } from './roomNotes';
import { RoomWishes } from './RoomWishes';
import { getMapTitle } from '@/gui/mapTitle';

interface GameModes {
    getById(id: number): { label: string; mpDialogSettings: { mustAlly: boolean } };
}

interface MessageBoxApi {
    show(message: string, buttonText: string): void;
    confirm(message: string, confirmLabel: string, cancelLabel: string): Promise<boolean>;
}

/** Rooms on the server, and the room this player is in. */
export class OnlineScreen extends MainMenuScreen {
    declare public title: string;
    declare public musicType: MusicType;

    private pregame: PregameController;
    /** The page that is shown, nothing while another screen is in front. */
    private page?: 'list' | 'room';
    private question?: OnlineQuestion;
    /** The question stands on the page. */
    private isAsking = false;
    private chosenRoomId?: string;
    private filter: RoomFilter = 'all';
    private search = '';
    private lookedAt?: string;
    /** The room this screen has dealt with last. */
    private room?: RoomState;
    private frame?: number;
    private readonly people = new PeopleOnMap();
    private readonly wishes: RoomWishes;
    private readonly photos: MapPhotos;

    constructor(
        private readonly lobby: OnlineLobby, private readonly strings: Strings, _jsxRenderer: unknown,
        private readonly gameModes: GameModes, private readonly messageBoxApi: MessageBoxApi, private readonly createPregame: () => PregameController,
        mapFileLoader: { load(fileName: string): Promise<VirtualFile> },
    ) {
        super();
        this.title = strings.get('TS:HomeOnline');
        this.musicType = MusicType.Intro;
        this.pregame = createPregame();
        this.photos = new MapPhotos(mapFileLoader, () => this.refreshSoon());
        this.wishes = new RoomWishes((message) => this.client.send(message), () => this.refreshSoon());
    }

    onEnter(): void {
        this.show();
        if (this.client.status === 'offline' && !this.lobby.refusal) {
            this.lobby.connect();
        }
    }

    onLeave(): void {
        this.page = undefined;
        this.lobby.onChange.unsubscribe(this.handleChange);
        this.client.onError.unsubscribe(this.handleError);
        this.wishes.flush();
        if (this.frame !== undefined) {
            cancelAnimationFrame(this.frame);
            this.frame = undefined;
        }
    }

    onStack(): void {
        this.onLeave();
    }

    async onUnstack(selection?: PregameMapSelectionResult): Promise<void> {
        if (selection) {
            await this.pregame.applyMapSelection(selection);
            const options = this.readOptions();
            if (this.question?.kind === 'create') {
                this.question = { ...this.question, mapLabel: this.describeMap() };
            }
            else if (options && this.client.isHost) {
                this.wishes.send({ type: 'set-options', options });
            }
        }
        this.show();
    }

    private get client(): OnlineClient {
        return this.lobby.client;
    }

    private show(): void {
        this.lobby.onChange.subscribe(this.handleChange);
        this.client.onError.subscribe(this.handleError);
        this.page = this.client.room ? 'room' : 'list';
        this.people.forget();
        this.handleChange();
        this.refresh();
    }

    /** Must not wait for a picture: in a hidden tab there is none. */
    private readonly handleChange = (): void => {
        const { room } = this.client;
        if (room !== this.room) {
            const isNew = room?.id !== this.room?.id;
            this.room = room;
            if (isNew) {
                this.question = undefined;
            }
            if (room) {
                this.sitDown(room, isNew);
            }
        }
        // Whoever comes with a link lands in the room at once, and has seen no field for his name yet.
        if (this.lobby.isNameMadeUp && this.client.status === 'online' && !this.question) {
            this.question = { kind: 'name' };
        }
        if (this.client.status !== 'online') {
            this.forgetPassword();
        }
        const loss = this.lobby.takeLoss();
        if (loss) {
            this.tell(`TS:OnlineLoss:${loss}`);
        }
        this.refreshSoon();
    };

    /** What a player would have to choose anyway: his country and colour of the last time, and a team where it is a must. */
    private sitDown(room: RoomState, isNew: boolean): void {
        const { id } = this.client.member!;
        const seat = room.seats.findIndex(({ memberId }) => memberId === id);
        if (room.phase !== 'lobby' || seat < 0) {
            return;
        }
        const choice = choiceOf(room.seats[seat]);
        const look = this.pregame.loadPlayerLook();
        if (isNew && choice.countryId === RANDOM_COUNTRY_ID && choice.colorId === RANDOM_COLOR_ID && look.countryId !== OBS_COUNTRY_ID) {
            this.wishes.send({ type: 'set-choice', seat, choice: { ...choice, ...look } });
        }
        const missingTeam = this.gameModes.getById(room.options.gameMode).mpDialogSettings.mustAlly && findMissingTeam(this.wishes.applyTo(room), id);
        if (missingTeam) {
            this.wishes.send(missingTeam);
        }
    }

    /** No password opens this room any more. A code can be corrected, so that question stays. */
    private forgetPassword(): void {
        if (this.question?.kind === 'password') {
            this.ask(undefined);
        }
    }

    private readonly handleError = (code: OnlineErrorCode): void => {
        if (this.client.room) {
            this.wishes.settle();
        }
        else if (code === 'room-password') {
            const { roomId, password } = this.lobby.attempt!;
            this.askRoomPassword(roomId, password !== undefined);
        }
        else if (this.client.status === 'online') {
            this.forgetPassword();
            this.tell(`TS:NetError:${code}`);
        }
    };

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
        const { room } = this.client, next = room ? 'room' : 'list';
        if (!this.page) {
            return;
        }
        if (room && next !== this.page && this.isAsking) {
            // The question has to be gone before the page turns: nothing on the new one could take the focus.
            this.showList();
            this.refreshSoon();
            return;
        }
        if (next !== this.page) {
            turnPage(this.controller, room ? 'in' : 'back');
            this.page = next;
            this.people.forget();
        }
        if (room) {
            this.showRoom(room);
        }
        else {
            this.showList();
        }
    }

    private showList(): void {
        const { client, lobby, strings, controller } = this;
        // One key is enough to play. If this room goes away later, no other one moves under the finger.
        this.chosenRoomId ??= listRooms(this.rooms, 'open', '')[0]?.id;
        controller.setPage(createRoomsPage({
            strings,
            title: this.title,
            isOnline: client.status === 'online',
            name: lobby.name,
            delayMillis: client.delayMillis,
            rooms: this.rooms,
            filter: this.filter,
            search: this.search,
            chosen: this.chosenRoomId,
            photoOf: (mapTitle, isSmall) => this.findPhoto(mapTitle, isSmall),
            placeOf: (mapTitle) => this.findBattlefield(mapTitle),
            question: this.createQuestion(),
            onSearch: (search) => this.change(() => this.search = search),
            onFilter: (filter) => this.change(() => this.filter = filter),
            onChoose: (roomId) => this.change(() => this.chosenRoomId = roomId),
            onJoin: (roomId) => this.join(roomId),
            onName: () => this.ask({ kind: 'name' }),
            onEnterCode: () => this.ask({ kind: 'code' }),
            onQuick: () => void this.joinQuick(),
            onCreate: () => void this.askForRoom(),
            onBack: () => this.goHome(),
        }));
        const chosen = this.rooms.find(({ id }) => id === this.chosenRoomId);
        controller.world.points(this.rooms.map(({ mapTitle }) => ({ ...this.findBattlefield(mapTitle), isOfficial: true })));
        controller.world.ring(chosen && this.findBattlefield(chosen.mapTitle), chosen && { title: chosen.title, text: chosen.mapTitle });
    }

    private showRoom(room: RoomState): void {
        const { strings, controller, client, lobby } = this, { id: memberId, ready } = client.member!, { options } = room;
        const form = createRoomFormProps(this.pregame, {
            strings, memberId,
            room: this.wishes.applyTo(room),
            send: (wish) => this.wishes.send(wish),
            onRename: () => this.ask({ kind: 'name' }),
            onKick: (member) => void this.kick(member),
            onGiveHost: (member) => this.wishes.send({ type: 'give-host', memberId: member.id }),
        });
        const isBusy = room.phase === 'match' || client.status !== 'online';
        controller.setPage(createRoomPage({
            strings, form, options,
            title: this.title,
            mode: this.describeMode(options.gameMode),
            code: room.id,
            isLocked: room.locked,
            photo: client.map.state === 'ready' ? this.photos.get(options.mapDigest, async () => VirtualFile.fromBytes(await client.map.load(), options.mapName)) : undefined,
            notes: describeRoom(strings, room, memberId, client.map),
            invite: {
                hint: strings.get('STT:OnlineInvite'), disabled: isBusy, why: strings.get('TS:NetStart:playing'),
                onClick: () => this.ask({ kind: 'invite', link: lobby.createLink(room.id), roomId: room.id, isLocked: room.locked === true }),
            },
            messages: lobby.messages,
            maxLength: MAX_CHAT_LENGTH,
            lookedAt: this.lookedAt,
            ...createRoomActions(strings, {
                isHost: client.isHost, isReady: ready, isBusy,
                obstacle: findStartObstacles(room, memberId)[0],
                onStart: () => this.wishes.send({ type: 'start' }),
                onReady: () => this.wishes.send({ type: 'ready', ready: !this.client.member!.ready }),
                onChangeMap: () => this.selectMap(),
            }),
            back: { label: strings.get('TS:LanLeave'), onClick: () => void this.leaveRoom() },
            question: this.createQuestion(),
            onSay: (text) => client.send({ type: 'chat', text }),
            onLook: (country) => this.change(() => this.lookedAt = country),
        }));
        this.people.show(controller.world, form.playerSlots, form.activeSlotIndex);
    }

    /** What lies over the page. The line comes first: without it nothing else can be answered. */
    private createQuestion(): React.ReactNode {
        const { strings, client, lobby, question } = this, onLeave = () => this.goHome();
        this.isAsking = !!question;
        if (!client.room && lobby.refusal) {
            return createElement(RefusalQuestion, {
                key: `${lobby.refusal} ${lobby.hasPassword}`, strings, onLeave,
                reason: lobby.refusal, isPasswordWrong: lobby.hasPassword,
                onConnect: (password) => this.lobby.connect(password),
                onReload: () => window.location.reload(),
            });
        }
        if (client.status !== 'online') {
            return createElement(ConnectingQuestion, { strings, onLeave, isBack: client.room !== undefined || client.status === 'reconnecting' });
        }
        return question && createElement(OnlineQuestions, {
            key: question.kind, strings, question,
            name: lobby.name,
            onRename: (name) => this.lobby.rename(name),
            onJoin: (roomId, password) => this.join(roomId, password),
            onDraft: (draft) => {
                if (this.question?.kind === 'create') {
                    this.question = { ...this.question, draft };
                }
            },
            onChangeMap: () => this.selectMap(),
            onCreate: () => this.createRoom(),
            onClose: () => this.ask(undefined),
        });
    }

    private change(what: () => void): void {
        what();
        this.refreshSoon();
    }

    private ask(question: OnlineQuestion | undefined): void {
        this.change(() => this.question = question);
    }

    /** The last room may have been somebody else's, with his map. */
    private async prepareRoom(): Promise<boolean> {
        const pregame = this.createPregame();
        try {
            await pregame.initialize();
        }
        catch (error) {
            console.error('[OnlineScreen] No map for a new room', error);
            this.tell('TXT_DOWNLOAD_FAILED');
            return false;
        }
        if (this.client.room) {
            return false;
        }
        this.pregame = pregame;
        return true;
    }

    private async askForRoom(): Promise<void> {
        if (await this.prepareRoom()) {
            this.ask({ kind: 'create', draft: { title: this.nameRoom(), password: '' }, mapLabel: this.describeMap() });
        }
    }

    private nameRoom(): string {
        return this.strings.get('TS:OnlineRoomOf', this.lobby.name);
    }

    private describeMode(gameMode: number): string {
        return this.strings.get(this.gameModes.getById(gameMode).label);
    }

    private describeMap(): string {
        const options = this.pregame.getGameOpts();
        return `${this.describeMode(options.gameMode)} · ${getMapTitle(options, this.strings)}`;
    }

    private createRoom(): void {
        const options = this.readOptions();
        if (options && this.question?.kind === 'create') {
            const { title, password } = this.question.draft;
            this.lobby.createRoom(title.trim() || this.nameRoom(), password || undefined, options);
        }
    }

    /** Into the best room without asking anything; where there is none, others will come into one of his own. */
    private async joinQuick(): Promise<void> {
        const room = findQuickRoom(this.rooms);
        if (room) {
            this.join(room.id);
        }
        else if (await this.prepareRoom()) {
            const options = this.readOptions();
            if (options) {
                this.lobby.createRoom(this.nameRoom(), undefined, options);
            }
        }
    }

    /** Not every map a player has made himself can be passed on; he is told so. */
    private readOptions(): RoomOptions | undefined {
        const options = readRoomOptions(this.pregame);
        if (!options) {
            this.tell('TS:RoomMapUnfit');
        }
        return options;
    }

    private join(roomId: string, password?: string): void {
        const room = this.rooms.find(({ id }) => id === roomId);
        if (room?.locked && password === undefined) {
            this.askRoomPassword(roomId, false);
        }
        else {
            this.lobby.joinRoom(roomId, password);
        }
    }

    private askRoomPassword(roomId: string, isWrong: boolean): void {
        const roomName = this.rooms.find(({ id }) => id === roomId)?.title ?? roomId;
        this.ask({ kind: 'password', roomId, roomName, isWrong });
    }

    private selectMap(): void {
        const isRoom = this.client.room !== undefined;
        void this.controller.pushScreen(MainMenuScreenType.MapSelection, {
            lobbyType: LobbyType.MultiplayerHost,
            gameOpts: this.pregame.getGameOpts(),
            usedSlots: () => isRoom ? this.pregame.getUsedSlots() : 1,
            from: this.title,
        });
    }

    private async kick(member: RoomMember): Promise<void> {
        const question = this.strings.get('TS:RoomKickConfirm', member.name);
        if (await this.messageBoxApi.confirm(question, this.strings.get('TS:RoomKick'), this.strings.get('GUI:Cancel'))) {
            this.wishes.send({ type: 'kick', memberId: member.id });
        }
    }

    private async leaveRoom(): Promise<void> {
        if (this.client.status !== 'online') {
            this.goHome();
        }
        else if (await mayLeave(this.strings, this.messageBoxApi, (this.client.room?.members.length ?? 1) - 1)) {
            this.client.send({ type: 'leave-room' });
        }
    }

    private goHome(): void {
        this.lobby.disconnect();
        this.controller.goToScreen(MainMenuScreenType.Home);
    }

    /** The list of the server only knows titles of maps. */
    /** The rooms of the server, their maps named in the language of the player. */
    private get rooms(): RoomSummary[] {
        return this.client.rooms.map((room) => ({ ...room, mapTitle: getMapTitle(room, this.strings as any) }));
    }

    private findMap(title: string): MapManifest | undefined {
        return Engine.getMapList()?.getAll().find((map) => map.getFullMapTitle(this.strings as any) === title);
    }

    private findPhoto(title: string, isSmall: boolean) {
        const map = this.findMap(title);
        return map && (isSmall ? this.photos.small(map.fileName) : this.photos.large(map.fileName));
    }

    private findBattlefield(title: string): Place {
        return placeOf(this.findMap(title) ?? { fileName: '', uiName: `NOSTR:${title}` });
    }

    private tell(message: string): void {
        this.messageBoxApi.show(this.strings.get(message), this.strings.get('GUI:Ok'));
    }
}
