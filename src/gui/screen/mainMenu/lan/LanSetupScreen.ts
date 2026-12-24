import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { jsx } from '@/gui/jsx/jsx';
import { LanSetup } from '@/gui/screen/mainMenu/lan/component/LanSetup';
import { MusicType } from '@/engine/sound/Music';
import { LanMeshSession, type LanMeshNotice } from '@/network/lan/LanMeshSession';
import { ChatHistory } from '@/gui/chat/ChatHistory';
import { LanRoomSession, type LanRoomSnapshot } from '@/network/lan/LanRoomSession';
import { PregameController, PregameMapSelectionResult } from '@/gui/screen/mainMenu/lobby/PregameController';
import { MainMenuScreenType, ScreenType } from '@/gui/screen/ScreenType';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { MapPreviewRenderer } from '@/gui/screen/mainMenu/lobby/MapPreviewRenderer';
import { MapFile } from '@/data/MapFile';
import { MainMenuRoute } from '@/gui/screen/mainMenu/MainMenuRoute';
import { StorageKey } from '@/LocalPrefs';
import { LanRecentPlayRecord } from '@/gui/screen/mainMenu/lan/LanRecentPlay';
import { findMissingTeam, readRoomOptions } from '@/gui/screen/mainMenu/lobby/roomForm';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { computeFingerprint, createMapLibrary } from '@/network/online/browserClient';
import { choiceOf } from '@/network/online/gameOptions';
import type { OnlineMatch } from '@/network/online/OnlineClient';
import type { RoomState } from '@/network/online/protocol';
import { getMapTitle } from '@/gui/mapTitle';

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
}

const MAX_RECENT_LAN_PLAYS = 8;

export class LanSetupScreen extends MainMenuScreen {
    declare public title: string;
    declare public musicType: MusicType;

    private form?: any;
    private resetNonce = 0;
    private inviteNonce = 0;
    private joinNonce = 0;
    private previewRequestId = 0;

    private readonly meshSession = new LanMeshSession();
    private readonly chatHistory = new ChatHistory();
    private readonly roomSession: LanRoomSession;
    private pregameController: PregameController;

    constructor(
        private readonly rootController: RootController,
        private readonly strings: any,
        private readonly jsxRenderer: any,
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
        this.pregameController = this.createPregameController();
        this.roomSession = new LanRoomSession(this.meshSession, createMapLibrary(this.mapFileLoader), computeFingerprint);
    }

    onEnter(): void {
        this.controller.toggleMainVideo(false);
        this.initView();
        this.subscribeRoomEvents();
        this.refreshSidebarButtons();
        this.refreshSidebarMpText();
        void this.refreshSidebarPreview();
        this.controller.showSidebarButtons();
    }

    async onLeave(): Promise<void> {
        this.previewRequestId += 1;
        this.roomSession.onSnapshotChange.unsubscribe(this.handleRoomSnapshot);
        this.meshSession.onSnapshotChange.unsubscribe(this.handleMeshSnapshot);
        this.meshSession.onNotice.unsubscribe(this.handleNotice);
        this.roomSession.onMatch.unsubscribe(this.handleMatch);
        await this.controller.hideSidebarButtons();
        this.form = undefined;
    }

    async onStack(): Promise<void> {
        await this.onLeave();
    }

    /** Leaving the screen keeps the room; this gives it up as well. */
    dispose(): void {
        this.meshSession.leaveRoom();
    }

    async onUnstack(params?: PregameMapSelectionResult): Promise<void> {
        if (params) {
            await this.useMap(params);
        }
        this.subscribeRoomEvents();
        this.refreshSidebarButtons();
        this.refreshSidebarMpText();
        void this.refreshSidebarPreview();
        this.refreshView();
        this.controller.showSidebarButtons();
    }

    /** The first map opens the room; later ones only change its options, everybody keeps his seat. */
    private async useMap(selection: PregameMapSelectionResult): Promise<void> {
        await this.pregameController.applyMapSelection(selection);
        const options = readRoomOptions(this.pregameController);
        if (!options) {
            this.messageBoxApi.show(this.strings.get('TS:RoomMapUnfit'), this.strings.get('GUI:Ok'));
        }
        else if (this.roomSession.getSnapshot().isHost) {
            this.roomSession.send({ type: 'set-options', options });
        }
        else {
            this.roomSession.startHosting(options, choiceOf(this.pregameController.getGameOpts().humanPlayers[0]));
        }
    }

    private handleMeshSnapshot = () => {
        this.refreshSidebarButtons();
    };

    private handleRoomSnapshot = ({ room }: LanRoomSnapshot) => {
        const wish = room && this.gameModes.getById(room.options.gameMode).mpDialogSettings.mustAlly &&
            findMissingTeam(room, this.meshSession.getSelf().id);
        if (wish) {
            this.roomSession.send(wish);
        }
        this.refreshSidebarButtons();
        this.refreshSidebarMpText();
        void this.refreshSidebarPreview();
    };

    private handleNotice = ({ kind }: LanMeshNotice) => {
        if (kind === 'no-answer' && !this.roomSession.getSnapshot().room) {
            this.messageBoxApi.show(this.strings.get('TS:LanNotice:no-answer'), this.strings.get('GUI:Ok'));
        }
    };

    private handleMatch = ({ session, map }: OnlineMatch) => {
        this.recordRecentPlay(session.descriptor.gameId, session.descriptor.timestamp);
        this.rootController.goToScreen(ScreenType.Game, {
            matchSession: session,
            map,
            returnTo: new MainMenuRoute(MainMenuScreenType.LanSetup, {}),
        });
    };

    private subscribeRoomEvents(): void {
        this.roomSession.onSnapshotChange.unsubscribe(this.handleRoomSnapshot);
        this.meshSession.onSnapshotChange.unsubscribe(this.handleMeshSnapshot);
        this.meshSession.onNotice.unsubscribe(this.handleNotice);
        this.roomSession.onMatch.unsubscribe(this.handleMatch);
        this.roomSession.onSnapshotChange.subscribe(this.handleRoomSnapshot);
        this.meshSession.onSnapshotChange.subscribe(this.handleMeshSnapshot);
        this.meshSession.onNotice.subscribe(this.handleNotice);
        this.roomSession.onMatch.subscribe(this.handleMatch);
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

    private initView(): void {
        const [component] = this.jsxRenderer.render(jsx(HtmlView, {
            width: '100%',
            height: '100%',
            innerRef: (ref: any) => (this.form = ref),
            component: LanSetup,
            props: this.buildComponentProps(),
        }));
        this.controller.setMainComponent(component);
    }

    private refreshView(): void {
        if (!this.form) {
            this.initView();
            return;
        }
        this.form.applyOptions((options: any) => {
            Object.assign(options, this.buildComponentProps());
        });
    }

    private buildComponentProps(): any {
        return {
            strings: this.strings,
            meshSession: this.meshSession,
            roomSession: this.roomSession,
            chatHistory: this.chatHistory,
            pregameController: this.pregameController,
            resetNonce: this.resetNonce,
            inviteNonce: this.inviteNonce,
            joinNonce: this.joinNonce,
            recentSessions: this.getRecentPlays(),
            onCommitName: (name: string) => {
                this.persistLanPlayerName(name);
            },
        };
    }

    private async handleCreateRoom(): Promise<void> {
        if (!this.pregameController.isInitialized()) {
            try {
                await this.pregameController.initialize();
            }
            catch (error) {
                console.error('[LanSetupScreen] No map for a new room', error);
                this.messageBoxApi.show(this.strings.get('TXT_DOWNLOAD_FAILED'), this.strings.get('GUI:Ok'));
                return;
            }
        }
        this.pregameController.updateSelfName(this.meshSession.getSelf().name);
        await this.controller.pushScreen(MainMenuScreenType.MapSelection, {
            lobbyType: LobbyType.MultiplayerHost,
            gameOpts: this.pregameController.getGameOpts(),
            usedSlots: () => this.pregameController.getUsedSlots(),
        });
    }

    private async handleChangeMap(): Promise<void> {
        if (!this.roomSession.getSnapshot().isHost) {
            return;
        }
        await this.controller.pushScreen(MainMenuScreenType.MapSelection, {
            lobbyType: LobbyType.MultiplayerHost,
            gameOpts: this.pregameController.getGameOpts(),
            usedSlots: () => this.pregameController.getUsedSlots(),
        });
    }

    private async handleLeaveRoom(): Promise<void> {
        this.meshSession.leaveRoom();
        this.chatHistory.reset();
        this.pregameController = this.createPregameController();
        this.resetNonce += 1;
        this.refreshSidebarButtons();
        this.refreshSidebarMpText();
        this.controller.setSidebarPreview();
        this.refreshView();
    }

    private openInviteDialog(): void {
        const roomSnapshot = this.roomSession.getSnapshot();
        if (!roomSnapshot.canInvite) {
            this.messageBoxApi.show(this.strings.get('TS:LanNoSlot'), this.strings.get('GUI:Ok'));
            return;
        }
        this.inviteNonce += 1;
        this.form?.applyOptions?.((options: any) => {
            options.inviteNonce = this.inviteNonce;
        });
    }

    private openJoinDialog(): void {
        this.joinNonce += 1;
        this.form?.applyOptions?.((options: any) => {
            options.joinNonce = this.joinNonce;
        });
    }

    private refreshSidebarButtons(): void {
        const meshSnapshot = this.meshSession.getSnapshot();
        const roomSnapshot = this.roomSession.getSnapshot();
        const inWaitingRoom = Boolean(roomSnapshot.room) || meshSnapshot.isInRoom;

        if (!inWaitingRoom) {
            this.controller.setSidebarButtons([
                {
                    label: this.strings.get('TS:LanCreate'),
                    tooltip: this.strings.get('STT:LanCreate'),
                    onClick: () => {
                        void this.handleCreateRoom();
                    },
                },
                {
                    label: this.strings.get('TS:LanJoin'),
                    tooltip: this.strings.get('STT:LanJoin'),
                    onClick: () => this.openJoinDialog(),
                },
                {
                    label: this.strings.get('GUI:Back'),
                    tooltip: this.strings.get('STT:LanBack'),
                    isBottom: true,
                    onClick: () => this.controller.goToScreen(MainMenuScreenType.Home),
                },
            ]);
            return;
        }

        const { room, member, isHost, obstacles } = roomSnapshot;
        const buttons: any[] = [];

        if (meshSnapshot.isInRoom) {
            buttons.push({
                label: this.strings.get('TS:LanInvite'),
                tooltip: this.strings.get(roomSnapshot.canInvite ? 'STT:LanInvite' : 'STT:LanInviteFull'),
                disabled: !roomSnapshot.canInvite,
                onClick: () => this.openInviteDialog(),
            });
        }

        buttons.push({
            label: this.strings.get('GUI:StartGame'),
            tooltip: this.strings.get(!isHost ? 'STT:LanStartGuest' : obstacles.length ? `TS:NetStart:${obstacles[0]}` : 'STT:LanStart'),
            disabled: !isHost || obstacles.length > 0,
            onClick: () => this.roomSession.send({ type: 'start' }),
        });

        if (isHost) {
            buttons.push({
                label: this.strings.get('TS:LanChangeMap'),
                tooltip: this.strings.get('STT:LanChangeMap'),
                disabled: room?.phase === 'match',
                onClick: () => {
                    void this.handleChangeMap();
                },
            });
        }
        else if (member) {
            buttons.push({
                label: this.strings.get(member.ready ? 'TS:LanUnready' : 'TS:LanSetReady'),
                tooltip: this.strings.get('STT:LanSetReady'),
                disabled: room?.phase === 'match',
                onClick: () => this.roomSession.send({ type: 'ready', ready: !member.ready }),
            });
        }

        buttons.push({
            label: this.strings.get('TS:LanLeave'),
            tooltip: this.strings.get('STT:LanLeave'),
            isBottom: true,
            onClick: () => {
                void this.handleLeaveRoom();
            },
        });

        this.controller.setSidebarButtons(buttons, true);
    }

    private refreshSidebarMpText(): void {
        const { room } = this.roomSession.getSnapshot();
        if (room) {
            const gameOpts = room.options;
            this.controller.setSidebarMpContent({
                text: this.strings.get(this.gameModes.getById(gameOpts.gameMode).label) + '\n\n' + getMapTitle(gameOpts, this.strings),
                icon: gameOpts.mapOfficial ? 'gt18.pcx' : 'settings.png',
                tooltip: this.strings.get(gameOpts.mapOfficial ? 'STT:LanOfficialMap' : 'STT:LanCustomMap'),
            });
            return;
        }
        this.controller.setSidebarMpContent({
            text: '',
        });
    }

    private async refreshSidebarPreview(): Promise<void> {
        const { room, isHost } = this.roomSession.getSnapshot();
        const mapState = this.roomSession.map.state;
        if (!room || mapState === 'missing') {
            this.controller.toggleSidebarPreview(false);
            this.controller.setSidebarPreview();
            return;
        }

        const requestId = ++this.previewRequestId;
        try {
            const bytes = await this.roomSession.map.load();
            if (requestId !== this.previewRequestId) {
                return;
            }
            const preview = new MapPreviewRenderer(this.strings).render(
                new MapFile(VirtualFile.fromBytes(bytes, room.options.mapName)),
                isHost ? LobbyType.MultiplayerHost : LobbyType.MultiplayerGuest,
                this.controller.getSidebarPreviewSize()
            );
            this.controller.toggleSidebarPreview(true);
            this.controller.setSidebarPreview(preview);
        }
        catch (error) {
            if (requestId !== this.previewRequestId) {
                return;
            }
            console.warn('[LanSetupScreen] Failed to refresh sidebar preview', error);
            this.controller.setSidebarPreview();
        }
    }

    private persistLanPlayerName(name: string): void {
        this.localPrefs.setItem(StorageKey.LanPlayerName, name);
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
