import { MapFile } from '@/data/MapFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MusicType } from '@/engine/sound/Music';
import { OBS_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_COUNTRY_ID } from '@/game/gameopts/constants';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { jsx } from '@/gui/jsx/jsx';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { MapPreviewRenderer } from '@/gui/screen/mainMenu/lobby/MapPreviewRenderer';
import type { PregameController, PregameMapSelectionResult } from '@/gui/screen/mainMenu/lobby/PregameController';
import { createRoomFormProps, findMissingTeam, readRoomOptions } from '@/gui/screen/mainMenu/lobby/roomForm';
import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { MainMenuScreenType } from '@/gui/screen/ScreenType';
import { ChatRecipientType } from '@/network/chat/ChatMessage';
import { RECIPIENT_ALL } from '@/network/gservConfig';
import { choiceOf, type RoomOptions } from '@/network/online/gameOptions';
import type { OnlineClient } from '@/network/online/OnlineClient';
import { findStartObstacles, MAX_CHAT_LENGTH, type OnlineErrorCode, type RoomMember, type RoomState } from '@/network/online/protocol';
import { isRoomOpen } from './component/RoomBrowser';
import { OnlineView, type OnlineDialog, type OnlineRoomView, type OnlineViewProps, type Strings } from './component/OnlineView';
import type { OnlineLobby } from './OnlineLobby';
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

interface SidebarButton {
    label: string;
    tooltip: string;
    disabled?: boolean;
    isBottom?: boolean;
    onClick(): void;
}

/** Rooms on the server, and the room this player is in. */
export class OnlineScreen extends MainMenuScreen {
    declare public title: string;
    declare public musicType: MusicType;

    private form?: any;
    private pregame: PregameController;
    private dialog?: OnlineDialog;
    private selectedRoomId?: string;
    /** The room this screen has dealt with last. */
    private room?: RoomState;
    private frame?: number;
    private shownButtons = '';
    private shownPreview = '';
    private readonly wishes: RoomWishes;

    constructor(
        private readonly lobby: OnlineLobby, private readonly strings: Strings, private readonly jsxRenderer: any,
        private readonly gameModes: GameModes, private readonly messageBoxApi: MessageBoxApi, private readonly createPregame: () => PregameController,
    ) {
        super();
        this.title = strings.get('TS:HomeOnline');
        this.musicType = MusicType.Intro;
        this.pregame = createPregame();
        this.wishes = new RoomWishes((message) => this.client.send(message), () => this.refreshSoon());
    }

    onEnter(): void {
        this.controller.toggleMainVideo(false);
        this.show();
        if (this.client.status === 'offline' && !this.lobby.refusal) {
            this.lobby.connect();
        }
    }

    async onLeave(): Promise<void> {
        this.lobby.onChange.unsubscribe(this.handleChange);
        this.client.onError.unsubscribe(this.handleError);
        this.wishes.flush();
        if (this.frame !== undefined) {
            cancelAnimationFrame(this.frame);
            this.frame = undefined;
        }
        this.form = undefined;
        this.shownPreview = '';
        await this.controller.hideSidebarButtons();
    }

    async onStack(): Promise<void> {
        await this.onLeave();
    }

    async onUnstack(selection?: PregameMapSelectionResult): Promise<void> {
        if (selection) {
            await this.pregame.applyMapSelection(selection);
            const options = this.readOptions();
            if (this.dialog?.kind === 'create') {
                this.dialog = { ...this.dialog, mapLabel: this.describeMap() };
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
        this.shownButtons = '';
        this.handleChange();
        this.refresh();
        this.controller.showSidebarButtons();
    }

    /** Must not wait for a picture: in a hidden tab there is none. */
    private readonly handleChange = (): void => {
        const { room } = this.client;
        if (room !== this.room) {
            const isNew = room?.id !== this.room?.id;
            this.room = room;
            if (isNew) {
                this.dialog = undefined;
            }
            if (room) {
                this.sitDown(room, isNew);
            }
        }
        // Whoever comes with a link lands in the room at once, and has seen no field for his name yet.
        if (this.lobby.isNameMadeUp && this.client.status === 'online' && !this.dialog) {
            this.dialog = { kind: 'name' };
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

    private readonly handleError = (code: OnlineErrorCode): void => {
        if (this.client.room) {
            this.wishes.settle();
        }
        else if (code === 'room-password') {
            const { roomId, password } = this.lobby.attempt!;
            this.askRoomPassword(roomId, password !== undefined);
        }
        else if (this.client.status === 'online') {
            this.tell(`TS:NetError:${code}`);
        }
    };

    private refreshSoon(): void {
        if (this.form && this.frame === undefined) {
            this.frame = requestAnimationFrame(() => {
                this.frame = undefined;
                this.refresh();
            });
        }
    }

    private refresh(): void {
        const props = this.createProps();
        if (this.form) {
            this.form.applyOptions((options: OnlineViewProps) => Object.assign(options, props));
        }
        else {
            const [view] = this.jsxRenderer.render(jsx(HtmlView, {
                width: '100%', height: '100%', innerRef: (form: any) => (this.form = form), component: OnlineView, props,
            }));
            this.controller.setMainComponent(view);
        }
        this.refreshSidebar();
        this.refreshPreview().catch((error) => console.warn('[OnlineScreen] No preview of the map', error));
    }

    private createProps(): OnlineViewProps {
        const { client, lobby } = this;
        return {
            strings: this.strings,
            status: client.status,
            refusal: lobby.refusal,
            isPasswordWrong: lobby.hasPassword,
            name: lobby.name,
            delayMillis: client.delayMillis,
            rooms: client.rooms,
            selectedRoomId: this.selectedRoomId,
            room: client.room && this.createRoomView(client.room),
            dialog: this.dialog,
            onConnect: (password) => this.lobby.connect(password),
            onReload: () => window.location.reload(),
            onRename: (name) => this.lobby.rename(name),
            onSelectRoom: (roomId) => {
                this.selectedRoomId = roomId;
                this.refreshSoon();
            },
            onJoin: (roomId, password) => this.join(roomId, password),
            onDraftChange: (draft) => {
                if (this.dialog?.kind === 'create') {
                    this.dialog = { ...this.dialog, draft };
                }
            },
            onChangeMap: () => this.selectMap(),
            onCreate: () => this.createRoom(),
            onCloseDialog: () => this.openDialog(undefined),
        };
    }

    private createRoomView(room: RoomState): OnlineRoomView {
        const memberId = this.client.member!.id;
        return {
            id: room.id,
            isLocked: room.locked === true,
            notes: describeRoom(this.strings, room, memberId, this.client.map),
            revision: this.wishes.revision,
            form: createRoomFormProps(this.pregame, {
                strings: this.strings,
                room: this.wishes.applyTo(room),
                memberId,
                messages: [...this.lobby.messages],
                channels: [RECIPIENT_ALL],
                send: (wish) => this.wishes.send(wish),
                onSendMessage: (message: any) => this.sendChat(message),
                onRename: () => this.openDialog({ kind: 'name' }),
                onKick: (member) => void this.kick(member),
                onGiveHost: (member) => this.wishes.send({ type: 'give-host', memberId: member.id }),
            }),
        };
    }

    private refreshSidebar(): void {
        const { room } = this.client;
        const buttons = room ? this.createRoomButtons(room) : this.createListButtons();
        const signature = JSON.stringify([buttons, room?.options.mapTitle, room?.options.gameMode]);
        // Setting them again would swallow a click that has just begun.
        if (signature === this.shownButtons) {
            return;
        }
        this.shownButtons = signature;
        this.controller.setSidebarMpContent(room ? {
            text: `${this.strings.get(this.gameModes.getById(room.options.gameMode).label)}\n\n${getMapTitle(room.options, this.strings)}`,
            icon: room.options.mapOfficial ? 'gt18.pcx' : 'settings.png',
            tooltip: this.strings.get(room.options.mapOfficial ? 'STT:LanOfficialMap' : 'STT:LanCustomMap'),
        } : { text: '' });
        this.controller.setSidebarButtons(buttons, room !== undefined);
    }

    private createListButtons(): SidebarButton[] {
        const isOffline = this.client.status !== 'online';
        const selected = this.client.rooms.find(({ id }) => id === this.selectedRoomId);
        return [
            this.createButton('TS:LanCreate', 'STT:OnlineCreate', () => void this.openCreateDialog(), isOffline),
            this.createButton('TS:LanJoin', 'STT:OnlineJoin', () => this.join(this.selectedRoomId!), isOffline || !selected || !isRoomOpen(selected)),
            this.createButton('TS:OnlineEnterCode', 'STT:OnlineEnterCode', () => this.openDialog({ kind: 'code' }), isOffline),
            { ...this.createButton('GUI:Back', 'STT:OnlineBack', () => this.goHome()), isBottom: true },
        ];
    }

    private createRoomButtons(room: RoomState): SidebarButton[] {
        const { isHost } = this.client;
        const { id, ready } = this.client.member!;
        const isBusy = room.phase === 'match' || this.client.status !== 'online';
        const invite = this.createButton('TS:LanInvite', 'STT:OnlineInvite', () =>
            this.openDialog({ kind: 'invite', link: this.lobby.createLink(room.id) }), isBusy);
        const leave = { ...this.createButton('TS:LanLeave', 'STT:OnlineLeave', () => this.leaveRoom()), isBottom: true };
        if (!isHost) {
            const readiness = this.createButton(ready ? 'TS:LanUnready' : 'TS:LanSetReady', 'STT:LanSetReady', () =>
                this.wishes.send({ type: 'ready', ready: !this.client.member!.ready }), isBusy);
            return [invite, readiness, leave];
        }
        const [obstacle] = findStartObstacles(room, id);
        return [
            invite,
            this.createButton('GUI:StartGame', obstacle ? `TS:NetStart:${obstacle}` : 'STT:LanStart', () =>
                this.wishes.send({ type: 'start' }), isBusy || obstacle !== undefined),
            this.createButton('TS:LanChangeMap', 'STT:LanChangeMap', () => this.selectMap(), isBusy),
            leave,
        ];
    }

    private createButton(label: string, tooltip: string, onClick: () => void, disabled = false): SidebarButton {
        return { label: this.strings.get(label), tooltip: this.strings.get(tooltip), disabled, onClick };
    }

    private async refreshPreview(): Promise<void> {
        const { room, isHost, map } = this.client;
        const wanted = room && map.state === 'ready' ? `${room.options.mapDigest} ${isHost}` : 'none';
        if (wanted === this.shownPreview) {
            return;
        }
        this.shownPreview = wanted;
        this.controller.toggleSidebarPreview(wanted !== 'none');
        this.controller.setSidebarPreview();
        if (wanted === 'none') {
            return;
        }
        const file = VirtualFile.fromBytes(await map.load(), room!.options.mapName);
        if (wanted === this.shownPreview) {
            this.controller.setSidebarPreview(new MapPreviewRenderer(this.strings).render(
                new MapFile(file), isHost ? LobbyType.MultiplayerHost : LobbyType.MultiplayerGuest, this.controller.getSidebarPreviewSize(),
            ));
        }
    }

    private openDialog(dialog: OnlineDialog | undefined): void {
        this.dialog = dialog;
        this.refreshSoon();
    }

    private async openCreateDialog(): Promise<void> {
        // The last room may have been somebody else's, with his map.
        const pregame = this.createPregame();
        try {
            await pregame.initialize();
        }
        catch (error) {
            console.error('[OnlineScreen] No map for a new room', error);
            this.tell('TXT_DOWNLOAD_FAILED');
            return;
        }
        if (!this.client.room) {
            this.pregame = pregame;
            const title = this.strings.get('TS:OnlineRoomOf', this.lobby.name);
            this.openDialog({ kind: 'create', draft: { title, password: '' }, mapLabel: this.describeMap() });
        }
    }

    private describeMap(): string {
        const options = this.pregame.getGameOpts();
        return `${this.strings.get(this.gameModes.getById(options.gameMode).label)} · ${getMapTitle(options, this.strings)}`;
    }

    private createRoom(): void {
        const options = this.readOptions();
        if (options && this.dialog?.kind === 'create') {
            const { title, password } = this.dialog.draft;
            this.lobby.createRoom(title, password || undefined, options);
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
        const room = this.client.rooms.find(({ id }) => id === roomId);
        if (room?.locked && password === undefined) {
            this.askRoomPassword(roomId, false);
        }
        else {
            this.lobby.joinRoom(roomId, password);
        }
    }

    private askRoomPassword(roomId: string, isWrong: boolean): void {
        const roomName = this.client.rooms.find(({ id }) => id === roomId)?.title ?? roomId;
        this.openDialog({ kind: 'password', roomId, roomName, isWrong });
    }

    private selectMap(): void {
        const isRoom = this.client.room !== undefined;
        void this.controller.pushScreen(MainMenuScreenType.MapSelection, {
            lobbyType: LobbyType.MultiplayerHost,
            gameOpts: this.pregame.getGameOpts(),
            usedSlots: () => isRoom ? this.pregame.getUsedSlots() : 1,
        });
    }

    private sendChat({ recipient, value }: { recipient: { type: ChatRecipientType }; value: string }): void {
        const text = value.trim().slice(0, MAX_CHAT_LENGTH);
        if (recipient.type !== ChatRecipientType.Channel) {
            this.lobby.addNote(this.strings.get('TS:RoomNoWhisper'));
        }
        else if (text) {
            this.client.send({ type: 'chat', text });
        }
    }

    private async kick(member: RoomMember): Promise<void> {
        const question = this.strings.get('TS:RoomKickConfirm', member.name);
        if (await this.messageBoxApi.confirm(question, this.strings.get('TS:RoomKick'), this.strings.get('GUI:Cancel'))) {
            this.wishes.send({ type: 'kick', memberId: member.id });
        }
    }

    private leaveRoom(): void {
        if (this.client.status === 'online') {
            this.client.send({ type: 'leave-room' });
        }
        else {
            this.goHome();
        }
    }

    private goHome(): void {
        this.lobby.disconnect();
        this.controller.goToScreen(MainMenuScreenType.Home);
    }

    private tell(message: string): void {
        this.messageBoxApi.show(this.strings.get(message), this.strings.get('GUI:Ok'));
    }
}
