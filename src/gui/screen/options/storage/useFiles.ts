import { useEffect, useRef, useState } from 'react';
import type { MessageBoxApi } from '@/gui/component/MessageBoxApi';
import { compareTexts } from '@/language/formats';
import { canHaveFolder, isFolderName, isSystemFile, isWelcome, pathOf, storedName } from './fileRules';
import { giveFile } from './exchangeFiles';
import { FileStore, type Folder, type StoredThing } from './FileStore';
import type { Words } from '../OptionsNeeds';
/** Things that wait to be put somewhere else. */
export interface Taken {
    from: Folder;
    names: readonly string[];
    isMove: boolean;
}
export interface FilesNeeds {
    strings: Words;
    messageBoxApi: Pick<MessageBoxApi, 'prompt' | 'confirm' | 'show'>;
    startIn?: string;
    onSay(text: string): void;
    /** Something was written or deleted. */
    onChange(): void;
}
/** Where one is in the storage, what is there, and everything that can be done with it. */
export function useFiles(root: FileSystemDirectoryHandle, { strings, messageBoxApi, startIn = '', onSay, onChange }: FilesNeeds) {
    const [store] = useState(() => new FileStore(root)), [way, setWay] = useState(() => ({ folders: [startIn.split('/').filter(Boolean)] as Folder[], at: 0 })), folder = way.folders[way.at];
    const [things, setThings] = useState<readonly StoredThing[]>(), [counts, setCounts] = useState<Readonly<Record<string, number>>>({}), [places, setPlaces] = useState<readonly string[]>([]), [used, setUsed] = useState<StorageEstimate>({});
    const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set()), [taken, setTaken] = useState<Taken>(), turn = useRef(0);
    const t = (key: string, ...args: unknown[]): string => strings.get(`TS:${key}`, ...args);
    const ask = (words: string, answer: string): Promise<boolean> => messageBoxApi.confirm(words, t(answer), strings.get('GUI:Cancel'), { isDanger: true });
    const mayReplace = (name: string): Promise<boolean> => ask(t('FileExists', name), 'FileReplace');
    const explain = (key: string): void => messageBoxApi.show(t(key), strings.get('GUI:Ok'));
    /** Folders one can jump to: those of the root, and those beside and inside the present one. */
    const findPlaces = async (): Promise<string[]> => {
        const found = new Set<string>(['/']);
        for (let depth = 0; depth <= folder.length; depth++) {
            const parent = folder.slice(0, depth);
            (await store.folders(parent)).forEach((name) => found.add(pathOf(parent, name)));
        }
        return [...found].sort(compareTexts);
    };
    /** Reads the folder again. @param choose What is marked then */
    const read = async (choose: readonly string[] = []): Promise<void> => {
        const now = ++turn.current, isOld = (): boolean => now !== turn.current;
        try {
            const list = await store.list(folder);
            if (isOld()) {
                return;
            }
            setThings(list);
            setChosen(new Set(choose.filter((name) => list.some((thing) => thing.name === name))));
            void navigator.storage?.estimate?.().then(setUsed, () => undefined);
            const found = await findPlaces();
            isOld() || setPlaces(found);
            // Large folders take a while, nobody has to wait for their numbers.
            for (const { name, kind } of list) {
                if (kind === 'folder' && !isOld()) {
                    const count = await store.count([...folder, name]);
                    isOld() || setCounts((all) => ({ ...all, [pathOf(folder, name)]: count }));
                }
            }
        }
        catch (error) {
            if (!isOld()) {
                console.error('[Storage] The folder cannot be read', error);
                setThings((list) => list ?? []);
                onSay(t('FileReadFailed'));
            }
        }
    };
    useEffect(() => {
        void read();
        return () => {
            turn.current++;
        };
    }, [pathOf(folder)]);
    /** Does something that can fail, and says so then. */
    const act = async (failure: string, action: () => Promise<void>): Promise<void> => {
        try {
            await action();
        }
        catch (error) {
            // The player has closed the window in which he chooses a place for the file.
            if ((error as Error | undefined)?.name !== 'AbortError') {
                console.error(`[Storage] ${failure}`, error);
                onSay(t(failure));
            }
        }
    };
    const finish = async (words: string, choose?: readonly string[]): Promise<void> => {
        onSay(words);
        onChange();
        await read(choose);
    };
    const names = [...chosen], go = (next: Folder): void => {
        setThings(undefined);
        setChosen(new Set());
        setWay(({ folders, at }) => ({ folders: [...folders.slice(0, at + 1), next], at: at + 1 }));
    };
    const step = (by: number): void => {
        setThings(undefined);
        setChosen(new Set());
        setWay((now) => ({ ...now, at: now.at + by }));
    };
    const transfer = ({ from, names, isMove }: Taken, to: Folder): Promise<void> => act('FilePasteFailed', async () => {
        if (isMove && names.some((name) => isSystemFile(pathOf(from, name)))) {
            return explain('FileSystemFixed');
        }
        if (isMove && pathOf(from) === pathOf(to)) {
            return onSay(t('FileSameFolder'));
        }
        const done = await store.transfer(from, names, to, isMove, mayReplace);
        if (done) {
            isMove && setTaken(undefined);
            await finish(t(isMove ? 'FileMoved' : 'FilePasted', done), names);
        }
    });
    return {
        folder, things, counts, places, used, chosen, setChosen, taken, go, transfer,
        recent: [...new Set(way.folders.map((one) => pathOf(one)))],
        canGoBack: way.at > 0, canGoOn: way.at < way.folders.length - 1,
        back: () => step(-1), forward: () => step(1),
        refresh: async () => {
            await read(names);
            onSay(t('FileRefreshed'));
        },
        open: ({ name, kind }: StoredThing): Promise<void> => (kind === 'folder' ? Promise.resolve(go([...folder, name])) : act('FileOpenFailed', async () => {
            const { content } = await store.pack(folder, [name]);
            await giveFile(name, content);
            onSay(t('FileDownloaded', name));
        })),
        take: (isMove: boolean): void => {
            if (names.length && !(isMove && names.some((name) => isSystemFile(pathOf(folder, name))))) {
                setTaken({ from: folder, names, isMove });
                onSay(t(isMove ? 'FileCut' : 'FileCopied', names.length));
            }
        },
        paste: async (): Promise<void> => {
            taken && await transfer(taken, folder);
        },
        download: (): Promise<void> => act('FileDownloadFailed', async () => {
            const { name, content } = await store.pack(folder, names);
            await giveFile(name, content);
            onSay(names.length > 1 || name !== names[0] ? t('FileZipped', names.length) : t('FileDownloaded', name));
        }),
        remove: (): Promise<void> => act('FileDeleteFailed', async () => {
            const system = names.filter((name) => isSystemFile(pathOf(folder, name)));
            if (!names.length || system.length && !await ask(t('FileDeleteSystem', system.join(', ')), 'FileDelete') || !await ask(t('FileDeleteConfirm', names.length), 'FileDelete')) {
                return;
            }
            await store.remove(folder, names);
            // What is gone cannot be put anywhere any more.
            taken && pathOf(taken.from) === pathOf(folder) && taken.names.some((name) => names.includes(name)) && setTaken(undefined);
            await finish(t('FileDeleted', names.length));
        }),
        rename: (): Promise<void> => act('FileRenameFailed', async () => {
            const thing = things?.find(({ name }) => name === names[0]);
            if (!thing || names.length !== 1) {
                return;
            }
            if (thing.isSystem) {
                return explain('FileSystemFixed');
            }
            const wanted = (await messageBoxApi.prompt(t('FileNewName', thing.name), t('FileRename'), strings.get('GUI:Cancel'), { value: thing.name }))?.trim();
            if (!wanted || wanted === thing.name) {
                return;
            }
            const next = storedName(folder, wanted);
            if (thing.kind === 'folder' && !isFolderName(next)) {
                return explain('FileFolderNameRule');
            }
            if (await store.has(folder, next)) {
                return messageBoxApi.show(t('FileTaken', next), strings.get('GUI:Ok'));
            }
            await store.rename(folder, thing.name, next);
            await finish(t('FileRenamed', thing.name, next), [next]);
        }),
        createFolder: (): Promise<void> => act('FileFolderFailed', async () => {
            if (!canHaveFolder(folder)) {
                return explain('FileNoFolderHere');
            }
            const name = (await messageBoxApi.prompt(t('FileFolderName'), t('FileCreate'), strings.get('GUI:Cancel')))?.trim();
            if (!name) {
                return;
            }
            if (!isFolderName(name)) {
                return explain('FileFolderNameRule');
            }
            await store.createFolder(folder, name);
            await finish(t('FileFolderCreated', name), [name]);
        }),
        upload: (files: readonly File[], to: Folder = folder): Promise<void> => act('FileUploadFailed', async () => {
            const refused = files.filter(({ name }) => !isWelcome(pathOf(to, name))), done: string[] = [];
            for (const file of files) {
                const name = storedName(to, file.name);
                if (!refused.includes(file) && (!await store.has(to, name) || await mayReplace(name))) {
                    await store.write(to, name, file);
                    done.push(name);
                }
            }
            if (refused.length) {
                messageBoxApi.show(t('FileUploadBlocked', refused.map(({ name }) => name).join('\n')), strings.get('GUI:Ok'));
            }
            if (done.length) {
                await finish(t('FileUploaded', done.length), done);
            }
        }),
    };
}
