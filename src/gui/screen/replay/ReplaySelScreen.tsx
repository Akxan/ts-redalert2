import type React from 'react';
import { StorageQuotaError } from '@/data/vfs/StorageQuotaError';
import type { VirtualFile } from '@/data/vfs/VirtualFile';
import type { ErrorHandler } from '@/ErrorHandler';
import type { Rules } from '@/game/rules/Rules';
import type { MessageBoxApi } from '@/gui/component/MessageBoxApi';
import { ReplayExistsError } from '@/gui/replay/ReplayExistsError';
import type { ReplayMeta } from '@/gui/replay/ReplayMeta';
import { ReplayStorageError } from '@/gui/replay/ReplayStorageError';
import type { ReplayManager } from '@/gui/ReplayManager';
import { MapThumbs } from '@/gui/screen/mainMenu/mapSel/MapThumbs';
import { downloadFile, pickFile } from '@/gui/screen/options/storage/exchangeFiles';
import { MainMenuRoute } from '@/gui/screen/mainMenu/MainMenuRoute';
import { MainMenuScreenType, ScreenType } from '@/gui/screen/ScreenType';
import type { MenuPage } from '@/gui/shell/MenuPage';
import { mapViews, placeOf, type ListedMap, type WorldMap } from '@/gui/shell/world';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayCard } from './component/ReplayCard';
import { ReplayList, type Words } from './component/ReplayList';
import { ReplayShelf } from './ReplayShelf';
import { readPlayers } from './readReplay';
interface PageController {
    readonly world: WorldMap;
    setPage(page: MenuPage): void;
    say(text: string): void;
    leaveCurrentScreen(): void | Promise<void>;
}
export interface ReplayListParams {
    /** The recording that is chosen first: the one that was just watched. */
    replayId?: string;
}
export interface ReplayNeeds {
    strings: Words;
    /** Only recordings of the same version and mod can be played. */
    engineVersion: string;
    engineModHash: string;
    rootController: { goToScreen(screenType: ScreenType, params?: unknown): void };
    errorHandler: Pick<ErrorHandler, 'handle'>;
    messageBoxApi: Pick<MessageBoxApi, 'show' | 'confirm' | 'prompt' | 'destroy'>;
    replayManager: ReplayManager;
    rules: Pick<Rules, 'getMultiplayerColors' | 'getMultiplayerCountries'>;
    mapFileLoader: { load(fileName: string, token?: unknown): Promise<VirtualFile> };
    mapList?: { getByName(fileName: string): ListedMap | undefined };
    gameModes?: { getAll(): readonly { id: number; label: string }[] };
}
/** So long the page before stays in view. Usually the list has come by then. */
const PATIENCE_MS = 400;
/** All recorded matches: look at one, play it, keep it, take it away, bring one along. */
export class ReplaySelScreen {
    title: string;
    private controller?: PageController;
    readonly replayManager: ReplayManager;
    private readonly shelf: ReplayShelf;
    private thumbs?: MapThumbs;
    private replays?: ReplayMeta[];
    private chosen?: string;
    /** The recording at the right: the chosen one as soon as it was read. */
    private shown?: ReplayMeta;
    /** Changes with every visit: what comes later is for nobody. */
    private visit = 0;
    constructor(private readonly needs: ReplayNeeds) {
        this.title = needs.strings.get('TS:HomeReplays');
        this.replayManager = needs.replayManager;
        this.shelf = new ReplayShelf(needs.replayManager, (fileName, token) => needs.mapFileLoader.load(fileName, token), () => this.show());
    }
    setController(controller: PageController): void {
        this.controller = controller;
    }
    async onEnter(params?: ReplayListParams): Promise<void> {
        const { needs } = this, visit = ++this.visit;
        this.chosen = params?.replayId ?? this.chosen;
        this.replays = this.shown = undefined;
        this.thumbs = new MapThumbs((fileName, token) => needs.mapFileLoader.load(fileName, token));
        const timer = setTimeout(() => this.show(), PATIENCE_MS);
        try {
            const replays = await this.replayManager.loadList(true);
            if (visit === this.visit) {
                this.take(replays, this.chosen);
            }
        }
        catch (error) {
            if (visit === this.visit) {
                needs.errorHandler.handle(error, needs.strings.get('GUI:ReplayListError'), () => void this.controller?.leaveCurrentScreen());
            }
        }
        finally {
            clearTimeout(timer);
        }
    }
    onLeave(): void {
        this.visit++;
        this.shelf.stop();
        this.thumbs?.stop();
        this.needs.messageBoxApi.destroy();
    }
    private get replay(): ReplayMeta | undefined {
        return this.replays?.find(({ id }) => id === this.chosen);
    }
    /** Another list is there. @param chosen The recording that is chosen in it, otherwise the first one */
    private take(replays: ReplayMeta[], chosen?: string): void {
        this.replays = [...replays];
        this.choose((replays.find(({ id }) => id === chosen) ?? replays[0])?.id);
    }
    private choose(id?: string): void {
        this.chosen = id;
        this.shelf.look(this.replays ?? [], this.replay);
        this.show();
    }
    private show(): void {
        const { needs, controller, replays, replay, shelf } = this, { strings } = needs;
        if (!controller || !this.thumbs) {
            return;
        }
        const shown = this.shown = replay && shelf.detailsOf(replay) === undefined ? replays!.find(({ id }) => id === this.shown?.id) : replay, map = shown && this.mapOf(shown), place = map && placeOf(map);
        if (!replay) {
            // The last battlefield has gone with its recording.
            controller.world.ring();
            controller.world.lead();
        }
        controller.setPage({
            title: this.title,
            work: <ReplayList strings={strings} replays={replays} chosen={this.chosen} detailsOf={(one) => shelf.detailsOf(one)} thumbs={this.thumbs} onChoose={({ id }) => this.choose(id)} onPlay={(one) => void this.play(one)}/>,
            side: shown && this.renderCard(shown, map!, controller.world),
            second: { icon: 'load', label: strings.get('GUI:ImportReplay'), hint: strings.get('STT:ImportReplay'), onClick: () => void this.import() },
            primary: { label: strings.get('GUI:Play'), disabled: !replay, why: strings.get(replays?.length === 0 ? 'TS:NoReplays' : 'TS:ReplayChoose'), onClick: () => replay && void this.play(replay) },
            ...(place ? { view: mapViews.battlefield(place), mark: place } : { view: mapViews.options(), mark: null }),
            tip: strings.get('TS:ReplayTip'),
            keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: strings.get('GUI:Play') }, { key: 'Esc', label: strings.get('TS:ShellBack') }],
            back: { label: strings.get('TS:ShellMainMenu'), onClick: () => void controller.leaveCurrentScreen() },
        });
    }
    /** Maps that are not here have a name all the same, and a place in the world. */
    private mapOf(replay: ReplayMeta): ListedMap {
        const opts = this.shelf.detailsOf(replay)?.opts;
        return (opts && this.needs.mapList?.getByName(opts.mapName)) ?? { fileName: opts?.mapName ?? '', uiName: `NOSTR:${opts?.mapTitle ?? replay.name}` };
    }
    private renderCard(replay: ReplayMeta, map: ListedMap, world: WorldMap): React.ReactNode {
        const { needs: { strings, rules, gameModes, engineVersion }, shelf } = this, details = shelf.detailsOf(replay), photo = shelf.photoOf(details), mode = gameModes?.getAll().find(({ id }) => id === details?.opts?.gameMode)?.label;
        const people = details ? readPlayers(details, rules, (key) => strings.get(key), photo?.starts) : { players: [], starts: [] };
        return (<ReplayCard strings={strings} replay={replay} details={details} map={map} photo={photo} {...people} mode={mode && strings.get(mode)} isForeign={!!details && details.engineVersion !== engineVersion} world={world}
            onKeep={() => void this.keep(replay)} onExport={() => void this.export(replay)} onDelete={() => void this.delete(replay)}/>);
    }
    private async play(replay: ReplayMeta): Promise<void> {
        const { needs, visit } = this, { strings, messageBoxApi } = needs, refuse = (why: string): void => messageBoxApi.show(why, strings.get('GUI:Ok'));
        try {
            const { engineVersion, modHash } = await new Replay().parseHeader(await this.replayManager.loadSerializedReplay(replay));
            if (visit !== this.visit) {
                return;
            }
            if (engineVersion !== needs.engineVersion) {
                return refuse(strings.get('GUI:ReplayVersionMismatch', engineVersion));
            }
            if (modHash !== needs.engineModHash) {
                return refuse(strings.get('GUI:ReplayModMismatch'));
            }
            const loaded = await this.replayManager.loadReplay(replay);
            if (visit === this.visit) {
                needs.rootController.goToScreen(ScreenType.Replay, { replay: loaded, returnTo: new MainMenuRoute(MainMenuScreenType.ReplaySelection, { replayId: replay.id }) });
            }
        }
        catch (error) {
            this.complain(error, 'GUI:ReplayError');
        }
    }
    private async keep(replay: ReplayMeta): Promise<void> {
        const { strings, messageBoxApi } = this.needs, name = await messageBoxApi.prompt(strings.get('GUI:ReplayNamePrompt'), strings.get('GUI:Ok'), strings.get('GUI:Cancel'), { value: replay.name, maxLength: 100 });
        // A kept recording would be in its own way.
        if (!name || (replay.keep && name === replay.name)) {
            return;
        }
        try {
            await this.replayManager.keepReplay(replay.id, name);
            await this.refresh(replay.id);
        }
        catch (error) {
            this.complain(error, error instanceof ReplayExistsError ? 'GUI:ReplayExistsError' : 'GUI:SaveReplayError');
        }
    }
    private async export(replay: ReplayMeta): Promise<void> {
        try {
            const content = await this.replayManager.loadSerializedReplay(replay);
            downloadFile(replay.name + Replay.extension, new Blob([content], { type: 'application/octet-stream' }));
        }
        catch (error) {
            this.complain(error, 'GUI:ReplayError');
        }
    }
    private async delete(replay: ReplayMeta): Promise<void> {
        const { strings, messageBoxApi } = this.needs;
        if (!await messageBoxApi.confirm(strings.get('GUI:ConfirmDeleteReplay', replay.name), strings.get('GUI:DeleteReplay'), strings.get('GUI:Cancel'), { isDanger: true })) {
            return;
        }
        const all = this.replays ?? [], at = all.findIndex(({ id }) => id === replay.id), next = all[at + 1] ?? all[at - 1];
        try {
            await this.replayManager.deleteReplay(replay);
            await this.refresh(next?.id);
        }
        catch (error) {
            this.complain(error, error instanceof StorageQuotaError ? 'TS:storage_quota_exceeded' : 'GUI:DeleteReplayError');
        }
    }
    private async import(): Promise<void> {
        const file = await pickFile(Replay.supportedExtensions.join(','));
        if (!file) {
            return;
        }
        try {
            const known = new Set(this.replays?.map(({ id }) => id));
            await this.replayManager.importReplay(file);
            const replays = await this.replayManager.loadList(), added = replays.find(({ id }) => !known.has(id));
            if (this.replays) {
                this.take(replays, added?.id);
                added && this.controller?.say(this.needs.strings.get('TS:ReplayImported', added.name));
            }
        }
        catch (error) {
            this.complain(error, error instanceof StorageQuotaError ? 'TS:storage_quota_exceeded' : error instanceof ReplayStorageError ? 'GUI:SaveReplayError' : 'GUI:ImportReplayError');
        }
    }
    private async refresh(chosen?: string): Promise<void> {
        const { visit } = this, replays = await this.replayManager.loadList();
        if (visit === this.visit) {
            this.take(replays, chosen);
        }
    }
    private complain(error: unknown, why: string): void {
        this.needs.errorHandler.handle(error, this.needs.strings.get(why), () => undefined);
    }
}
