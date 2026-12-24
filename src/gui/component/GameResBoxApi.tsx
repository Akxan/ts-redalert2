import { FileSystemUtil } from '../../engine/gameRes/FileSystemUtil';
import type { Strings } from '../../data/Strings';
import { QuestionBox } from '../shell/parts';
import { GameResForm } from './GameResForm';
interface FsAccessLibraryShim {
    polyfillDataTransferItem: () => Promise<void>;
    showDirectoryPicker: (options?: any) => Promise<FileSystemDirectoryHandle>;
}
export type GameResSourceSelection = FileSystemDirectoryHandle | FileSystemFileHandle | URL | undefined;
/** Asks where the files of the original are. */
export class GameResBoxApi {
    constructor(private readonly strings: Strings, private readonly fsAccessLib: FsAccessLibraryShim) { }
    async promptForGameRes(defaultArchiveUrl?: string, closable?: boolean): Promise<GameResSourceSelection> {
        await this.fsAccessLib.polyfillDataTransferItem();
        return new Promise((resolve) => {
            const box = new QuestionBox();
            const finish = (selection: GameResSourceSelection): void => {
                box.close();
                resolve(selection);
            };
            /** Whoever closes the window of his system without a choice is asked on. */
            const pick = async (open: () => Promise<GameResSourceSelection | null>): Promise<void> => {
                try {
                    const handle = await open();
                    if (handle) {
                        finish(handle);
                    }
                }
                catch (error) {
                    console.error('[GameResBoxApi] Nothing was chosen:', error);
                }
            };
            box.show({
                kind: 'input',
                title: this.strings.get('ts:gameres_locate_title'),
                width: 44,
                buttons: closable ? [{ label: this.strings.get('TS:Close'), onClick: () => finish(undefined) }] : [],
                children: (<GameResForm strings={this.strings} defaultArchiveUrl={defaultArchiveUrl} onDownloadArchive={finish} onBrowseFolder={() => pick(() => this.fsAccessLib.showDirectoryPicker({ _preferPolyfill: true }))} onBrowseArchive={() => pick(() => FileSystemUtil.showArchivePicker(this.fsAccessLib as any))} onDrop={({ items }) => pick(async () => (items[0] as any)?.getAsFileSystemHandle())}/>),
            });
        });
    }
}
