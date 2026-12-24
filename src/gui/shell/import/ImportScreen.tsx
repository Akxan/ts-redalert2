import type { Strings } from '@/data/Strings';
import { FileSystemUtil } from '@/engine/gameRes/FileSystemUtil';
import { parseSplashStatus } from '@/gui/component/splashProgress';
import { switchLanguage } from '@/language/languages';
import type { LocalPrefs } from '@/LocalPrefs';
import type { MenuPage } from '../MenuPage';
import { MenuShell } from '../MenuShell';
import { rootElement } from '../parts/rootElement';
import { mapViews } from '../world';
import './import.css';
import { ImportPage } from './ImportPage';
import { ImportProgress } from './ImportProgress';
interface FsAccessLibraryShim {
    polyfillDataTransferItem(): Promise<void>;
    showDirectoryPicker(options?: unknown): Promise<FileSystemDirectoryHandle>;
}
/** Nothing: the player does without the files of the original. */
export type GameResSourceSelection = FileSystemDirectoryHandle | FileSystemFileHandle | URL | undefined;
interface Splash {
    setLoadingText(text: string): void;
    setBackgroundImage(url: string): void;
}
/** So long after the end the page of the start has come in over it. */
const LEAVE_MS = 60;
/** Asks where the files of the original are and shows how they are fetched. It has the frame of the menus, although there is no game behind it yet. */
export class ImportScreen {
    private shell?: MenuShell;
    private text = '';
    private picture = '';
    private isAsking = false;
    /** Whether the page says how far it is. */
    private isReporting = false;
    constructor(private readonly strings: Strings, private readonly prefs: Pick<LocalPrefs, 'getItem' | 'setItem'>, private readonly fsAccessLib: FsAccessLibraryShim) {
        ((window as any).__ra2debug ??= {}).importScreen = this;
    }
    /** What goes on is said on this page as long as it is open, otherwise where it was said before. */
    over<T extends Splash>(splash: T): T {
        return Object.assign(Object.create(splash) as T, {
            setLoadingText: (text: string): void => this.shell ? this.report({ text }) : splash.setLoadingText(text),
            setBackgroundImage: (picture: string): void => this.shell ? this.report({ picture }) : splash.setBackgroundImage(picture),
        });
    }
    /** @param canSkip Whether there is something to play with without them */
    async ask(address?: string, canSkip?: boolean): Promise<GameResSourceSelection> {
        await this.fsAccessLib.polyfillDataTransferItem();
        const { strings, prefs, fsAccessLib } = this, shell = this.open();
        return new Promise((resolve) => {
            const finish = (selection: GameResSourceSelection): void => {
                if (this.isAsking) {
                    this.isAsking = false;
                    this.report({ text: strings.get('GUI:LoadingEx') });
                    resolve(selection);
                }
            };
            /** Whoever closes the window of his system without a choice is asked on. */
            const pick = async (look: () => Promise<GameResSourceSelection | null>): Promise<void> => {
                try {
                    const handle = await look();
                    handle && finish(handle);
                }
                catch (error) {
                    console.info('[ImportScreen] Nothing was chosen', error);
                }
            };
            const skip = canSkip ? () => finish(undefined) : undefined;
            this.isAsking = true;
            this.isReporting = false;
            this.show({
                whole: (<ImportPage strings={strings} address={address} onAddress={finish} onFolder={() => pick(() => fsAccessLib.showDirectoryPicker({ _preferPolyfill: true }))} onArchive={() => pick(() => FileSystemUtil.showArchivePicker(fsAccessLib as any, strings.get('TS:FileTypeArchive')))} onDrop={({ items }) => pick(async () => (items[0] as any)?.getAsFileSystemHandle())} onSkip={skip} onLanguage={(locale) => switchLanguage(prefs, locale)}/>),
                tip: strings.get('TS:ImportDrop'),
                keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: strings.get('TS:ShellConfirm') }, ...(skip ? [{ key: 'Esc', label: strings.get('TS:AboutUseSelfMade') }] : [])],
                back: skip && { onClick: skip },
            }, true);
            shell.world.pause(false);
        });
    }
    close(): void {
        const { shell } = this;
        this.shell = undefined;
        if (shell) {
            const element = shell.getHtmlContainer()!.getElement();
            setTimeout(() => {
                shell.destroy();
                element?.remove();
            }, LEAVE_MS);
        }
    }
    private open(): MenuShell {
        if (!this.shell) {
            const shell = this.shell = new MenuShell({ strings: this.strings });
            shell.create3DObject();
            const element = shell.getHtmlContainer()!.getElement()!;
            element.classList.add('import-root');
            rootElement().append(element);
            shell.open();
        }
        return this.shell;
    }
    private report(change: { text?: string; picture?: string }): void {
        Object.assign(this, change);
        const { text, picture } = this;
        if (this.isAsking || !(text || picture)) {
            return;
        }
        this.show({ whole: <ImportProgress name={this.strings.get('TS:ShellName')} {...parseSplashStatus(text)} picture={picture}/>, tip: this.strings.get('TS:ImportStays') }, !this.isReporting);
        this.isReporting = true;
        // The files are more important than a map that moves.
        this.shell!.world.pause(true);
    }
    private show(page: Partial<MenuPage>, isNew: boolean): void {
        const shell = this.shell!;
        if (isNew) {
            shell.beginVisit('in');
        }
        shell.showPage({ title: this.strings.get('ts:gameres_locate_title'), view: () => ({ ...mapViews.start(), shade: 1, words: 36 }), ...page });
    }
}
