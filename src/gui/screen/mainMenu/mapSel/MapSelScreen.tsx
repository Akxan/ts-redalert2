import { type CancellationToken, CancellationTokenSource, OperationCanceledError } from '@puzzl/core/lib/async/cancellation';
import { MapFile } from '@/data/MapFile';
import { FileNotFoundError } from '@/data/vfs/FileNotFoundError';
import { IOError } from '@/data/vfs/IOError';
import { NameNotAllowedError } from '@/data/vfs/NameNotAllowedError';
import { StorageQuotaError } from '@/data/vfs/StorageQuotaError';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import type { Strings } from '@/data/Strings';
import { Engine } from '@/engine/Engine';
import type { MapList } from '@/engine/MapList';
import { MapManifest } from '@/engine/MapManifest';
import { MapSupport } from '@/engine/MapSupport';
import { OBS_COUNTRY_ID } from '@/game/gameopts/constants';
import type { GameModeEntry, GameModes } from '@/game/ini/GameModes';
import { GameModeType } from '@/game/ini/GameModeType';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import type { PregameMapSelectionResult } from '@/gui/screen/mainMenu/lobby/PregameController';
import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { mapViews, placeOf } from '@/gui/shell/world';
import { StorageKey } from '@/LocalPrefs';
import { MapCard } from './component/MapCard';
import { MapFinder } from './component/MapFinder';
import { type MapEntry, type MapFilter, readSort, SortType } from './mapChoice';
import { type MapPicture, photoOf } from './mapPhotos';
import { MapThumbs } from './MapThumbs';
interface MapFileLoader {
    load(fileName: string, cancellationToken?: CancellationToken): Promise<VirtualFile>;
}
interface ErrorHandler {
    handle(error: any, message: string, onClose: () => void): void;
}
interface MessageBoxApi {
    alert(message: string, buttonText: string): Promise<void>;
    confirm(message: string, confirmText: string, cancelText: string): Promise<boolean>;
    destroy(): void;
}
interface LocalPrefs {
    getItem(key: string): string | undefined;
    setItem(key: string, value: string): void;
}
interface MapDirectory {
    writeFile(file: VirtualFile): Promise<void>;
}
interface FsAccessLib {
    showOpenFilePicker(options: any): Promise<any>;
}
interface Sentry {
    captureException(error: Error): void;
}
export interface MapSelScreenParams {
    gameOpts: {
        gameMode: number;
        mapName: string;
        humanPlayers?: readonly { countryId: number }[];
    };
    /** Seats up to the last one somebody sits on. */
    usedSlots: () => number;
    lobbyType: LobbyType;
    /** Title of the page it leads back to. */
    from?: string;
}
/** A map that is looked at so shortly after another one is not fetched yet: somebody runs through the list. */
const RUNNING_MS = 180;
/** So long the photo of the last map stays before there is nothing in the frame. */
const KEEP_MS = 400;
/**
 * Choice of a map. Looking at one is not choosing it: only 使用地图, Enter or a double click take the new one, everything else
 * leads back to the earlier one. Returns a `PregameMapSelectionResult`, or nothing.
 */
export class MapSelScreen extends MainMenuScreen {
    private modes: GameModeEntry[] = [];
    private maps: MapEntry[] = [];
    private filter: MapFilter = { search: '', sort: SortType.None };
    /** File name of the map that is looked at. */
    private chosen = '';
    /** The kind of match the player wants. A map may not be made for it. */
    private wantedMode = 0;
    /** The map the lobby has already. */
    private present?: string;
    private file?: VirtualFile;
    private photo?: MapPicture;
    private note?: string;
    /** Why the file did not come. */
    private failure?: unknown;
    /** `hurry` ends the pause before a file is fetched. */
    private loading?: { promise: Promise<void>; source: CancellationTokenSource; hurry(): void };
    private lastLook = 0;
    /** What the player has pressed the amber button for, as long as its file is on its way. */
    private isTaking = false;
    private thumbs?: MapThumbs;
    private params?: MapSelScreenParams;
    /** Ends with the visit. */
    private visit = new CancellationTokenSource();
    constructor(private readonly strings: Strings, _jsxRenderer: unknown, private readonly mapFileLoader: MapFileLoader, private readonly errorHandler: ErrorHandler, private readonly messageBoxApi: MessageBoxApi, private readonly localPrefs: LocalPrefs, private readonly mapList: MapList, private readonly gameModes: GameModes, private readonly mapDir: MapDirectory | undefined, private readonly fsAccessLib: FsAccessLib, private readonly sentry?: Sentry) {
        super();
        this.title = this.strings.get('GUI:ChooseMap');
    }
    onEnter(params: MapSelScreenParams): void {
        const { gameMode, mapName } = params.gameOpts;
        this.params = params;
        this.visit = new CancellationTokenSource();
        this.thumbs = new MapThumbs((fileName, token) => this.mapFileLoader.load(fileName, token));
        this.filter = { search: '', sort: readSort(this.localPrefs.getItem(StorageKey.LastSortMap)) };
        this.readLists();
        this.wantedMode = gameMode;
        // Whoever takes over a room may have come without its map.
        const present = this.maps.find(({ fileName }) => fileName === mapName);
        this.present = present?.fileName;
        this.chosen = '';
        this.file = this.photo = this.note = undefined;
        this.isTaking = false;
        this.look((present ?? this.maps.find(({ modes }) => modes.includes(gameMode)) ?? this.maps[0]).fileName);
        this.lastLook = 0;
    }
    onLeave(): void {
        this.visit.cancel();
        this.loading?.source.cancel();
        this.loading = this.params = undefined;
        this.thumbs?.stop();
        this.messageBoxApi.destroy();
    }
    private readLists(): void {
        const { strings } = this;
        const all = this.gameModes.getAll().filter(({ type }) => type !== GameModeType.Cooperative).sort((a, b) => a.id - b.id), known = new Set(all.map(({ id }) => id));
        this.maps = this.mapList.getAll().map((map) => ({
            fileName: map.fileName, uiName: map.uiName, title: map.getFullMapTitle(strings), maxSlots: map.maxSlots, isOfficial: map.official,
            modes: map.gameModes.map(({ id }) => id).filter((id) => known.has(id)),
        })).filter(({ modes }) => modes.length);
        this.modes = all.filter(({ id }) => this.maps.some(({ modes }) => modes.includes(id)));
    }
    private get map(): MapEntry {
        return this.maps.find(({ fileName }) => fileName === this.chosen)!;
    }
    /** The kind of match with the map that is looked at. */
    private get mode(): number {
        const { modes } = this.map;
        return modes.includes(this.wantedMode) ? this.wantedMode : modes[0];
    }
    private get isGone(): boolean {
        return this.visit.token.isCancelled();
    }
    /** Again after every change. */
    private show(): void {
        const { strings, controller, map, isTaking } = this, tooSmall = this.findTooSmall(), use = strings.get('GUI:UseMap');
        if (this.isGone) {
            return;
        }
        controller.setPage({
            title: this.title,
            work: <MapFinder strings={strings} maps={this.maps} modes={this.modes} filter={this.filter} chosen={this.chosen} thumbs={this.thumbs!} onFilter={(change) => this.changeFilter(change)} onChoose={(fileName) => this.look(fileName)} onUse={(fileName) => {
                this.look(fileName);
                void this.take();
            }}/>,
            side: <MapCard strings={strings} maps={this.maps} map={map} photo={this.photo} note={this.note} modes={this.modes.filter(({ id }) => map.modes.includes(id))} mode={this.mode} world={controller.world} onMode={(id) => {
                this.wantedMode = id;
                this.show();
            }}/>,
            primary: { label: use, disabled: isTaking || !!tooSmall, why: tooSmall ?? strings.get('TS:MapLoading'), onClick: () => void this.take() },
            second: this.mapDir && { label: strings.get('TS:ImportMap'), icon: 'load', hint: strings.get('STT:ImportMap'), onClick: () => void this.addMap() },
            view: mapViews.battlefield(placeOf(map)),
            mark: placeOf(map),
            tip: tooSmall ?? strings.get('TS:MapTip'),
            tipTitle: tooSmall && strings.get('TS:DialogNotice'),
            keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: use }, { key: 'Esc', label: strings.get('TS:ShellBack') }],
            back: { label: this.params!.from ?? strings.get(this.params!.lobbyType === LobbyType.Singleplayer ? 'TS:HomeSkirmish' : 'TS:ShellBack'), onClick: () => void controller.popScreen() },
        });
    }
    private changeFilter(change: Partial<MapFilter>): void {
        this.filter = { ...this.filter, ...change };
        if (change.sort !== undefined) {
            this.localPrefs.setItem(StorageKey.LastSortMap, change.sort);
        }
        const { mode } = this.filter;
        if ('mode' in change && mode !== undefined) {
            this.wantedMode = mode;
            if (!this.map.modes.includes(mode)) {
                return this.look(this.maps.find(({ modes }) => modes.includes(mode))!.fileName);
            }
        }
        this.show();
    }
    /** Shows a map. Its file is fetched for the photo, and it is the one the match gets. */
    private look(fileName: string): void {
        if (fileName === this.chosen && (this.loading || this.file)) {
            return;
        }
        const now = performance.now(), isRunning = now - this.lastLook < RUNNING_MS;
        this.lastLook = now;
        this.chosen = fileName;
        this.isTaking = false;
        this.file = this.note = undefined;
        this.load(isRunning ? RUNNING_MS : 0);
        this.show();
    }
    private load(wait: number): void {
        const source = new CancellationTokenSource();
        let hurry = (): void => undefined;
        const pause = wait ? new Promise<void>((resolve) => {
            hurry = resolve;
            setTimeout(resolve, wait);
        }) : undefined;
        this.loading?.source.cancel();
        this.loading = { source, hurry, promise: this.fetch(this.chosen, source.token, pause) };
    }
    private async fetch(fileName: string, token: CancellationToken, pause?: Promise<void>): Promise<void> {
        const patience = setTimeout(() => {
            if (!token.isCancelled()) {
                this.photo = undefined;
                this.note = this.strings.get('TS:MapLoading');
                this.show();
            }
        }, KEEP_MS);
        try {
            if (pause) {
                await pause;
                token.throwIfCancelled();
            }
            const file = await this.mapFileLoader.load(fileName, token);
            token.throwIfCancelled();
            this.file = file;
            this.photo = photoOf(file);
            this.note = undefined;
        }
        catch (error) {
            if (token.isCancelled() || error instanceof OperationCanceledError) {
                return;
            }
            // One map that cannot be had is no reason to throw the player out of the list: he hears about it when he wants to use it.
            console.error(`[MapSelScreen] Could not fetch "${fileName}"`, error);
            this.photo = undefined;
            this.note = this.strings.get('TS:MapMissing');
            this.failure = error;
        }
        finally {
            clearTimeout(patience);
        }
        this.loading = undefined;
        this.show();
    }
    /** In a room everybody needs a place. Computers give way, that is asked before. */
    private findTooSmall(): string | undefined {
        const { params, map, strings } = this, people = params!.gameOpts.humanPlayers?.filter(({ countryId }) => countryId !== OBS_COUNTRY_ID).length ?? 1;
        return params!.lobbyType !== LobbyType.Singleplayer && people > map.maxSlots ? strings.get('TS:MapTooSmall', map.title, map.maxSlots, people) : undefined;
    }
    /** The map that is looked at becomes the one of the match. */
    private async take(): Promise<void> {
        const { strings, chosen, controller } = this, tooSmall = this.findTooSmall();
        if (tooSmall) {
            return controller.say(tooSmall);
        }
        if (this.isTaking) {
            return;
        }
        this.isTaking = true;
        /** The player has gone on to another map meanwhile, or left. */
        const isOver = (): boolean => this.isGone || this.chosen !== chosen || !this.isTaking;
        try {
            const isNew = chosen !== this.present;
            if (isNew && !await this.haveFile(isOver)) {
                return;
            }
            if (isOver() || (isNew && !await this.checkFile())) {
                return;
            }
            if (!isOver() && this.params!.usedSlots() > this.map.maxSlots && !await this.messageBoxApi.confirm(strings.get('GUI:EjectPlayers'), strings.get('GUI:Ok'), strings.get('GUI:Cancel'))) {
                return;
            }
            if (!isOver()) {
                const result: PregameMapSelectionResult = { gameMode: this.gameModes.getById(this.mode), mapName: chosen, changedMapFile: isNew ? this.file : undefined };
                await controller.popScreen(result);
            }
        }
        finally {
            if (!isOver()) {
                this.isTaking = false;
                this.show();
            }
        }
    }
    /** Waits until the file is there. If it had not come before it is tried once more. */
    private async haveFile(isOver: () => boolean): Promise<boolean> {
        if (!this.file && !this.loading) {
            this.load(0);
        }
        if (this.loading) {
            this.loading.hurry();
            this.show();
            await this.loading.promise;
        }
        if (!this.file && !isOver()) {
            this.errorHandler.handle(this.failure, this.strings.get('TXT_DOWNLOAD_FAILED'), () => undefined);
        }
        return !!this.file;
    }
    private async checkFile(): Promise<boolean> {
        const { strings } = this;
        let problem: string | undefined;
        try {
            problem = MapSupport.check(new MapFile(this.file!), strings);
        }
        catch (error) {
            console.error(error);
            problem = strings.get('TXT_MAP_ERROR');
        }
        if (problem) {
            await this.messageBoxApi.alert(problem, strings.get('GUI:Ok'));
        }
        return !problem;
    }
    private async addMap(): Promise<void> {
        const { token } = this.visit;
        try {
            await this.importMap(token);
        }
        catch (error) {
            if (!(error instanceof OperationCanceledError)) {
                this.handleImportError(error);
            }
        }
    }
    private async pickFile(): Promise<File | undefined> {
        try {
            const picked = await this.fsAccessLib.showOpenFilePicker({
                types: [{ description: this.strings.get('TS:FileTypeMap'), accept: { 'text/plain': Engine.supportedMapTypes.map((type) => '.' + type) } }],
                excludeAcceptAllOption: true,
            });
            return await (Array.isArray(picked) ? picked[0] : picked).getFile();
        }
        catch (error: any) {
            if (error.name === 'AbortError') {
                return undefined;
            }
            if (error instanceof DOMException) {
                const failure = new IOError(`File could not be read (${error.name})`);
                (failure as any).cause = error;
                throw failure;
            }
            throw error;
        }
    }
    private async importMap(token: CancellationToken): Promise<void> {
        const { strings } = this, file = await this.pickFile(), refuse = (why: string): Promise<void> => this.messageBoxApi.alert(why, strings.get('GUI:Ok'));
        if (!file) {
            return;
        }
        if (!Engine.supportedMapTypes.some((type) => file.name.toLowerCase().endsWith('.' + type))) {
            return refuse(strings.get('TS:ImportMapUnsupportedType', Engine.supportedMapTypes.map((type) => '*.' + type).join(', ')));
        }
        if (this.mapList.getByName(file.name)) {
            return refuse(strings.get('TS:ImportMapDuplicateError', file.name));
        }
        const virtualFile = await VirtualFile.fromRealFile(file);
        let mapFile: MapFile, manifest: MapManifest;
        try {
            mapFile = new MapFile(virtualFile);
            const problem = MapSupport.check(mapFile, strings);
            if (problem) {
                return await refuse(problem);
            }
            manifest = new MapManifest().fromMapFile(virtualFile, this.gameModes.getAll());
        }
        catch (error) {
            console.error(error);
            return refuse(strings.get('TXT_MAP_ERROR'));
        }
        if ((mapFile.unknownActionTypes.size || mapFile.unknownEventTypes.size) && !await this.messageBoxApi.confirm(strings.get('TS:MapUnsupportedTriggers'), strings.get('GUI:Continue'), strings.get('GUI:Cancel'))) {
            return;
        }
        if (!manifest.gameModes.length) {
            return refuse(strings.get('TS:MapUnsupportedGameMode'));
        }
        await this.mapDir!.writeFile(virtualFile);
        this.mapList.add(manifest);
        MapThumbs.forget(manifest.fileName);
        token.throwIfCancelled();
        this.readLists();
        // Whatever the list was narrowed to, the new map stands in it.
        const { mode } = this.filter;
        this.filter = { ...this.filter, search: '', size: undefined, mode: manifest.gameModes.some(({ id }) => id === mode) ? mode : undefined };
        this.maps.some(({ fileName }) => fileName === manifest.fileName) ? this.look(manifest.fileName) : this.show();
    }
    private handleImportError(error: any): void {
        const { strings } = this;
        let message = strings.get('TS:ImportMapError');
        if (error.name === 'QuotaExceededError' || error instanceof StorageQuotaError) {
            message += '\n\n' + strings.get('ts:storage_quota_exceeded');
        }
        else if (error instanceof NameNotAllowedError) {
            message += '\n\n' + strings.get('TS:FileNameError');
        }
        else if (!(error instanceof IOError || error instanceof FileNotFoundError)) {
            this.sentry?.captureException(Object.assign(new Error('Map import failed ' + (error.message ?? error.name)), { cause: error }));
        }
        this.errorHandler.handle(error, message, () => undefined);
    }
}
