import React from 'react';
import { CancellationTokenSource, OperationCanceledError } from '@puzzl/core/lib/async/cancellation';
import type { Strings } from '@/data/Strings';
import { IOError } from '@/data/vfs/IOError';
import type { RealFileSystemDir } from '@/data/vfs/RealFileSystemDir';
import { StorageQuotaError } from '@/data/vfs/StorageQuotaError';
import { Engine } from '@/engine/Engine';
import { FileSystemUtil } from '@/engine/gameRes/FileSystemUtil';
import { ArchiveExtractionError } from '@/engine/gameRes/importError/ArchiveExtractionError';
import { InvalidArchiveError } from '@/engine/gameRes/importError/InvalidArchiveError';
import type { ResourceLoader } from '@/engine/ResourceLoader';
import type { ErrorHandler } from '@/ErrorHandler';
import type { MessageBoxApi } from '@/gui/component/MessageBoxApi';
import { Button, List, ListRow, Plate, Setting } from '@/gui/shell/parts';
import { mapViews, type Place } from '@/gui/shell/world';
import type { Screen } from '../../Controller';
import { MainMenuScreenType } from '../../ScreenType';
import type { MainMenuController } from '../MainMenuController';
import { BadModArchiveError } from './BadModArchiveError';
import { DuplicateModError } from './DuplicateModError';
import { Mod } from './Mod';
import { ModImporter } from './ModImporter';
import type { ModManager } from './ModManager';
import './mods.css';
import { ModStatus } from './ModStatus';
interface ModSources {
    errorHandler: Pick<ErrorHandler, 'handle'>;
    messageBoxApi: MessageBoxApi;
    /** Not there if the browser keeps no files for the game. */
    manager?: ModManager;
    /** The mod this game runs with. */
    activeId?: string;
    /** Page for those who make mods, if the owner of the server has one. */
    sdkUrl?: string;
    /** Fetches what the list of the server offers. */
    loader?: Pick<ResourceLoader, 'loadResources' | 'getResourceFileName'>;
    files?: { showOpenFilePicker(options: unknown): Promise<unknown> };
    importer?: Pick<ModImporter, 'import'>;
}
const PLACE: Place = { lon: 24.9, lat: 60.2 };
const MIB = 1024 * 1024;
/** A download of this size is asked about first, in MiB. */
const LARGE = 10;
const STATUS_NAMES: Record<ModStatus, string> = {
    [ModStatus.Installed]: 'GUI:ModStatusInstalled', [ModStatus.UpdateAvailable]: 'GUI:ModStatusUpdateAvail', [ModStatus.NotInstalled]: 'GUI:ModStatusNotInstalled',
};
/** Mods that are there and that the server offers: load, install, import from an archive, delete. */
export class ModSelScreen implements Screen {
    readonly title: string;
    private controller?: MainMenuController;
    /** `undefined` while they are looked for. */
    private mods?: Mod[];
    private chosen?: Mod;
    private isOpen = false;
    constructor(private readonly strings: Strings, private readonly sources: ModSources) {
        this.title = strings.get('GUI:Mods');
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    async onEnter(): Promise<void> {
        this.isOpen = true;
        this.mods = this.sources.manager ? undefined : [];
        this.show();
        await this.refresh(this.chosen?.id ?? this.sources.activeId);
    }
    onLeave(): void {
        this.isOpen = false;
    }
    onStack(): void {
        this.onLeave();
    }
    onUnstack(): void {
        void this.onEnter();
    }
    private get active(): Mod | undefined {
        const { activeId } = this.sources;
        return activeId ? this.mods?.find(({ id }) => id === activeId) : undefined;
    }
    /** Looks for all of them again. */
    private async refresh(chosenId?: string): Promise<void> {
        const { manager, errorHandler } = this.sources;
        if (!manager) {
            return;
        }
        try {
            const [local, remote] = await Promise.all([manager.listLocal(), manager.listRemote().catch((error) => {
                    console.info('[ModSelScreen] The server offers no mods', error);
                    return undefined;
                })]);
            this.mods = await manager.buildModList(local, remote);
        }
        catch (error) {
            this.mods = [];
            this.isOpen && errorHandler.handle(error, this.strings.get('GUI:ModListError'), () => undefined);
        }
        this.chosen = this.mods.find(({ id }) => id === chosenId) ?? this.mods[0];
        this.show();
    }
    private readonly show = (): void => {
        const { controller, strings, mods, chosen, sources: { manager, sdkUrl } } = this;
        if (!this.isOpen || !controller) {
            return;
        }
        const isActive = !!chosen && chosen === this.active, bring = { label: strings.get('GUI:ImportMod'), disabled: !manager, why: strings.get('TS:FileNoStorageDesc'), onClick: () => void this.importArchive() };
        const isEmpty = !!mods && !mods.length, primary = isEmpty ? bring : {
            label: strings.get(isActive ? 'GUI:UnloadMod' : !chosen || chosen.isInstalled() ? 'GUI:LoadMod' : 'GUI:ModActionInstall'),
            disabled: !chosen, why: strings.get('TS:ModsChooseFirst'), onClick: () => chosen && void this.act(chosen),
        };
        controller.setPage({
            title: this.title,
            work: (<Plate className="shell-fill mods-list">
              <List label={strings.get('GUI:SelectMod')} empty={strings.get(!manager ? 'TS:FileNoStorageDesc' : mods ? 'TS:ModsEmpty' : 'GUI:LoadingEx')} foot={mods?.length ? <span>{strings.get('TS:ModsCount', mods.length)}</span> : undefined}>
                {mods?.map((mod) => (<ListRow key={mod.id} title={mod.name} detail={this.describe(mod)} value={mod.meta.version} chosen={mod === chosen} onChoose={() => this.choose(mod)} onUse={() => void this.act(mod)}/>))}
              </List>
            </Plate>),
            side: (<>
              {chosen ? this.details(chosen) : <Plate className="shell-pad mods-words" title={this.title}><p>{strings.get('TS:ModsAbout')}</p></Plate>}
              <div className="mods-acts">
                {chosen?.isInstalled() && <Button icon="trash" danger label={strings.get('GUI:UninstallMod')} hint={strings.get('STT:UninstallMod')} disabled={isActive} why={strings.get('TS:ModsActiveStays')} onClick={() => void this.uninstall(chosen)}/>}
                {manager && mods && <Button icon="folder" label={strings.get('GUI:BrowseMod')} hint={strings.get('STT:BrowseMod')} onClick={this.browse}/>}
                {sdkUrl && <Button icon="link" label={strings.get('GUI:ModSDK')} hint={strings.get('STT:ModSDK')} onClick={() => void window.open(sdkUrl, '_blank', 'noopener')}/>}
              </div>
            </>),
            primary,
            // Until the list is there nothing else can be pressed: the focus waits for what is most likely wanted then.
            second: !mods || isEmpty ? undefined : { ...bring, icon: 'load', hint: strings.get('STT:ImportMod') },
            view: mapViews.battlefield(PLACE),
            mark: PLACE,
            tip: strings.get('TS:ModsTip'),
            keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: primary.label }, { key: 'Esc', label: strings.get('GUI:MainMenu') }],
            back: { label: strings.get('GUI:MainMenu'), onClick: () => void controller.leaveCurrentScreen() },
        });
    };
    private describe(mod: Mod): string {
        const { strings } = this;
        return [mod === this.active ? 'GUI:ModLoaded' : STATUS_NAMES[mod.status], ...(mod.supported ? [] : ['GUI:ModUnsupported'])].map((key) => strings.get(key)).join(' · ');
    }
    private details(mod: Mod): React.ReactNode {
        const { strings } = this, { description, authors, version, website } = mod.meta;
        const facts: [string, React.ReactNode][] = [
            ['GUI:ModStatus', this.describe(mod)], ['GUI:ModVersion', mod.latestVersion && mod.latestVersion !== version ? `${version ?? '-'} → ${mod.latestVersion}` : version], ['GUI:ModAuthor', authors?.join(', ')],
            ['GUI:ModWebsite', website && <a href={website} rel="nofollow noopener noreferrer" target="_blank">{new URL(website).host}</a>],
        ];
        return (<Plate className="shell-pad mods-words" title={mod.name}>
          {description && <p>{description}</p>}
          {facts.map(([key, value]) => value && <Setting key={key} label={strings.get(key)}><span>{value}</span></Setting>)}
        </Plate>);
    }
    private choose(mod: Mod): void {
        this.chosen = mod;
        this.show();
    }
    /** Loads what is there, goes back to the plain game, or fetches it first. */
    private async act(mod: Mod): Promise<void> {
        const { strings, sources: { messageBoxApi } } = this, size = (mod.meta.downloadSize || 0) / MIB, isUpdate = mod.status === ModStatus.UpdateAvailable;
        if (mod.status === ModStatus.Installed || mod === this.active) {
            return this.load(mod);
        }
        if (mod.meta.manualDownload) {
            const words = <ManualDownload strings={strings} url={mod.meta.download ?? ''} size={size} isUpdate={isUpdate} onOpen={() => messageBoxApi.destroy()}/>;
            if (!isUpdate) {
                messageBoxApi.show(words, strings.get('GUI:Close'));
            }
            else if (!(await messageBoxApi.confirm(words, strings.get('GUI:Close'), strings.get('GUI:ModActionLoadAnyway'), { isConfirmSafe: true }))) {
                this.load(mod);
            }
            return;
        }
        if (isUpdate) {
            if (!(await messageBoxApi.confirm(`${strings.get('GUI:ModUpdateAvail')}\n\n${strings.get('GUI:UpdateModPrompt', mod.latestVersion, size)}`, strings.get('GUI:ModActionUpdate'), strings.get('GUI:ModActionLoadAnyway')))) {
                return this.load(mod);
            }
        }
        else if (size > LARGE && !(await messageBoxApi.confirm(strings.get('GUI:InstallModDownloadPrompt', size), strings.get('GUI:Continue'), strings.get('GUI:Cancel')))) {
            return;
        }
        const file = await this.download(mod);
        if (file && await this.install(file, isUpdate) && isUpdate) {
            this.load(mod);
        }
    }
    /** The page begins anew with the mod in its address. */
    private load(mod: Mod): void {
        this.sources.manager!.loadMod(mod === this.active ? undefined : mod.id);
    }
    private async download(mod: Mod): Promise<File | undefined> {
        const { strings, sources: { messageBoxApi, loader, errorHandler } } = this, source = new CancellationTokenSource();
        messageBoxApi.show(strings.get('TS:Downloading'), strings.get('GUI:Cancel'), () => source.cancel(), { kind: 'wait' });
        try {
            if (!mod.meta.download || !loader) {
                throw new Error(`Nobody says where the mod "${mod.id}" is`);
            }
            const resource = { id: 'archive', src: mod.meta.download, type: 'binary', sizeHint: mod.meta.downloadSize } as never;
            const result = await loader.loadResources([resource], source.token, (percent) => messageBoxApi.updateText(strings.get('TS:DownloadingPg', percent)));
            messageBoxApi.destroy();
            return new File([result.pop('archive')], loader.getResourceFileName(resource));
        }
        catch (error) {
            messageBoxApi.destroy();
            if (!(error instanceof OperationCanceledError)) {
                errorHandler.handle(error, strings.get('GUI:DownloadFailed'), () => undefined);
            }
            return undefined;
        }
    }
    private async importArchive(): Promise<void> {
        let file: File;
        try {
            const handle = await FileSystemUtil.showArchivePicker(this.sources.files, this.strings.get('TS:FileTypeArchive'));
            if (!handle) {
                return;
            }
            file = await handle.getFile();
        }
        catch (error) {
            if ((error as Error).name !== 'AbortError') {
                this.explain(error instanceof DOMException ? new IOError(`The file could not be read (${error.name})`, error) : error);
            }
            return;
        }
        await this.install(file, false);
    }
    /** @returns Whether it is there now */
    private async install(file: File, overwrite: boolean): Promise<boolean> {
        const { strings, sources: { messageBoxApi, manager } } = this, importer = this.sources.importer ?? new ModImporter(strings, messageBoxApi, navigator.storage);
        messageBoxApi.show(strings.get('ts:import_preparing_for_import'));
        try {
            const meta = await importer.import(file, manager!.getModDir() as unknown as RealFileSystemDir, overwrite, (message) => messageBoxApi.updateText(message));
            messageBoxApi.destroy();
            if (meta) {
                await this.refresh(meta.id);
                this.controller?.say(strings.get('TS:ModsInstalled', meta.name));
            }
            return !!meta;
        }
        catch (error) {
            messageBoxApi.destroy();
            this.explain(error);
            return false;
        }
    }
    private explain(error: unknown): void {
        const { strings } = this, isMemory = (what: unknown) => /out of memory|allocation/i.test((what as Error | undefined)?.message ?? '');
        const reason = error instanceof BadModArchiveError ? 'GUI:ImportModBadArchive'
            : error instanceof DuplicateModError ? 'GUI:ImportDuplicateModError'
                : error instanceof InvalidArchiveError ? 'ts:import_invalid_archive'
                    : isMemory(error) || isMemory((error as { cause?: unknown }).cause) ? 'ts:import_out_of_memory'
                        : error instanceof ArchiveExtractionError ? 'ts:import_archive_extract_failed'
                            : error instanceof StorageQuotaError || (error as Error).name === 'QuotaExceededError' ? 'ts:storage_quota_exceeded' : undefined;
        this.sources.errorHandler.handle(error, [strings.get('GUI:ImportModError'), ...(reason ? [strings.get(reason)] : [])].join('\n\n'), () => undefined);
    }
    private async uninstall(mod: Mod): Promise<void> {
        const { strings, sources: { messageBoxApi, manager, errorHandler } } = this;
        if (!(await messageBoxApi.confirm(strings.get('GUI:ConfirmUninstallMod', mod.name), strings.get('GUI:UninstallMod'), strings.get('GUI:Cancel'), { isDanger: true }))) {
            return;
        }
        messageBoxApi.show(strings.get('GUI:WorkingPleaseWait'));
        try {
            await manager!.deleteModFiles(mod.id);
            messageBoxApi.destroy();
        }
        catch (error) {
            messageBoxApi.destroy();
            errorHandler.handle(error, strings.get(error instanceof StorageQuotaError ? 'ts:storage_quota_exceeded' : 'GUI:UninstallModError'), () => undefined);
            return;
        }
        await this.refresh();
    }
    private readonly browse = (): void => {
        const { chosen } = this, { modDir } = Engine.rfsSettings;
        void this.controller?.pushScreen(MainMenuScreenType.OptionsStorage, { startIn: chosen?.isInstalled() ? `${modDir}/${chosen.id}` : modDir });
    };
}
interface ManualDownloadProps {
    strings: Strings;
    url: string;
    /** MiB */
    size: number;
    isUpdate: boolean;
    onOpen(): void;
}
/** Some servers do not let the game fetch the archive itself. */
const ManualDownload: React.FC<ManualDownloadProps> = ({ strings, url, size, isUpdate, onOpen }) => (<>
    {isUpdate && <p>{strings.get('GUI:ModUpdateAvail')}</p>}
    <p>{strings.get('GUI:ManualDownloadModPrompt')}</p>
    <p><a href={/^https?:\/\//.test(url) ? url : undefined} rel="nofollow noopener noreferrer" target="_blank" onClick={onOpen}>{url}</a></p>
    {size > 0 && <p>{strings.get('ts:gameres_download_size', size)}</p>}
  </>);
