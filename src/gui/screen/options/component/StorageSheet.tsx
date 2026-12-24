import React, { useLayoutEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { Engine } from '@/engine/Engine';
import { Button, FileRow, Icon, IconButton, Lamp, List, Plate, Select } from '@/gui/shell/parts';
import { formatDate } from '@/language/formats';
import type { Folder, StoredThing } from '../storage/FileStore';
import { canHaveFolder, pathOf, writeSize } from '../storage/fileRules';
import { useFiles, type FilesNeeds, type Taken } from '../storage/useFiles';
/** How things that are dragged inside of the page are marked. */
const DRAGGED = 'application/x-ra2-files';
/** The files that the browser keeps for the game. */
export const StorageSheet: React.FC<FilesNeeds> = (needs) => {
    const { strings } = needs, root = Engine.rfs?.getRootDirectoryHandle();
    return root ? <Files root={root} {...needs}/> : (<Plate className="options-sheet fit one">
        <div>
          <h2 className="th-heading">{strings.get('TS:FileNoStorage')}</h2>
          <p className="options-about">{strings.get('TS:FileNoStorageDesc')}</p>
        </div>
      </Plate>);
};
const Files: React.FC<FilesNeeds & { root: FileSystemDirectoryHandle }> = ({ root, ...needs }) => {
    const { strings } = needs, files = useFiles(root, needs), { folder, things, counts, places, recent, used, chosen, setChosen, taken } = files;
    const t = (key: string, ...args: unknown[]): string => strings.get(`TS:${key}`, ...args);
    const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), held = useRef({ isRange: false, isMore: false }), first = useRef<string>(undefined), wantsFocus = useRef(false);
    const [isPicking, setPicking] = useState(false), [over, setOver] = useState<string>();
    const isLocked = things?.some(({ name, isSystem }) => isSystem && chosen.has(name)), path = pathOf(folder), nothing = { disabled: !chosen.size, why: t('FileChooseFirst') };
    useLayoutEffect(() => {
        // Whoever opens a folder goes on in it.
        if (things && wantsFocus.current) {
            wantsFocus.current = false;
            box.current!.querySelector<HTMLElement>('.th-list [role=option]')?.focus({ preventScroll: true });
        }
    }, [things]);
    const note = (event: React.MouseEvent | React.KeyboardEvent): void => void (held.current = { isRange: event.shiftKey, isMore: event.ctrlKey || event.metaKey });
    const choose = (name: string): void => {
        const { isRange, isMore } = held.current, names = things!.map((thing) => thing.name), from = names.indexOf(first.current ?? ''), to = names.indexOf(name);
        if (isRange && from >= 0) {
            return setChosen(new Set(names.slice(Math.min(from, to), Math.max(from, to) + 1)));
        }
        first.current = name;
        setChosen(isMore || isPicking ? new Set(chosen.has(name) ? [...chosen].filter((one) => one !== name) : [...chosen, name]) : new Set([name]));
    };
    const open = (thing: StoredThing): void => {
        wantsFocus.current = thing.kind === 'folder';
        void files.open(thing);
    };
    const handleKey = (event: React.KeyboardEvent): void => {
        const isCommand = event.ctrlKey || event.metaKey, action = isCommand
            ? ({ a: () => setChosen(new Set(things?.map(({ name }) => name))), c: () => files.take(false), x: () => files.take(true), v: () => void files.paste() } as Partial<Record<string, () => void>>)[event.key.toLowerCase()]
            : ({ Delete: () => void files.remove(), F2: () => void files.rename() } as Partial<Record<string, () => void>>)[event.key];
        if (action) {
            event.preventDefault();
            event.stopPropagation();
            action();
        }
    };
    /** Files from outside are put in, things of the page go there, or a copy of them with Ctrl. */
    const dropInto = (to: Folder, key: string) => ({
        onDragOver: (event: React.DragEvent): void => {
            event.preventDefault();
            event.stopPropagation();
            setOver(key);
        },
        onDrop: (event: React.DragEvent): void => {
            event.preventDefault();
            event.stopPropagation();
            setOver(undefined);
            const inside = event.dataTransfer.getData(DRAGGED), outside = [...event.dataTransfer.files];
            if (inside) {
                void files.transfer({ ...(JSON.parse(inside) as Taken), isMove: !event.ctrlKey && !event.altKey }, to);
            }
            else if (outside.length) {
                void files.upload(outside, to);
            }
        },
    });
    const jumps = [...new Set([path, ...recent.slice().reverse(), ...places])];
    return (<Plate className="options-sheet one options-storage">
      <div ref={box} className={classNames({ dropping: over === 'here' })} {...dropInto(folder, 'here')} onDragLeave={(event) => event.currentTarget.contains(event.relatedTarget as Node) || setOver(undefined)} onClickCapture={note} onKeyDownCapture={note} onKeyDown={handleKey}>
        <h2 className="th-heading">{t('FileHeading')}</h2>
        <div className="options-path">
          <IconButton icon="back" label={t('FileBack')} disabled={!files.canGoBack} hint={t('FileBackHint')} why={t('FileBackHint')} onClick={files.back}/>
          <IconButton icon="next" label={t('FileForward')} disabled={!files.canGoOn} hint={t('FileForwardHint')} why={t('FileForwardHint')} onClick={files.forward}/>
          <IconButton icon="up" label={t('FileUp')} disabled={!folder.length} hint={t('FileUpHint')} why={t('FileUpHint')} onClick={() => files.go(folder.slice(0, -1))}/>
          <nav className="options-crumbs" aria-label={path}>
            {['', ...folder].map((name, i) => {
            const to = folder.slice(0, i);
            return <button key={i} type="button" className={classNames({ over: over === `crumb${i}` })} data-part-sound="tab" aria-current={i === folder.length || undefined} onClick={() => i < folder.length && files.go(to)} {...dropInto(to, `crumb${i}`)}>{name || t('OptionsStorage')}</button>;
        })}
          </nav>
          <Select className="options-jump" label={t('FileJump')} hint={t('FileJump')} markOnly value={path} options={jumps.map((place) => ({ value: place, text: place, mark: <Icon name="folder"/>, more: place !== path && recent.includes(place) ? t('FileRecent') : undefined }))} onChange={(place) => place !== path && files.go(place.split('/').filter(Boolean))}/>
          <Button icon="plus" label={t('FileNewFolder')} disabled={!canHaveFolder(folder)} why={t('FileNoFolderHere')} onClick={() => void files.createFolder()}/>
          <Button icon="load" label={t('FileUpload')} onClick={() => input.current!.click()}/>
          <input ref={input} type="file" multiple hidden onChange={({ currentTarget }) => {
            void files.upload([...currentTarget.files!]);
            currentTarget.value = '';
        }}/>
        </div>
        <div className="options-files">
          <List label={t('FileHeading')} empty={things ? t('FileEmpty') : t('FileLoading')} foot={things && <>
              <span>{t('FileCount', things.length)}{chosen.size > 0 && `　${t('FileSelected', chosen.size)}`}</span>
              <span>{over === 'here' ? t('FileDrop') : taken && t(taken.isMove ? 'FileClipCut' : 'FileClipCopy', taken.names.length)}</span>
            </>}>
            {things?.map((thing) => {
            const { name, kind, size, date } = thing, isFolder = kind === 'folder', count = counts[pathOf(folder, name)];
            return (<div key={name} className={classNames('options-file', { over: over === `file ${name}` })} draggable onDragStart={(event) => {
                    const names = chosen.has(name) ? [...chosen] : [name];
                    event.dataTransfer.setData(DRAGGED, JSON.stringify({ from: folder, names }));
                    event.dataTransfer.effectAllowed = 'copyMove';
                }} {...(isFolder ? dropInto([...folder, name], `file ${name}`) : {})}>
                <FileRow kind={kind} name={name} detail={isFolder && count !== undefined ? t('FileCount', count) : undefined} size={size === undefined ? undefined : writeSize(size)} date={date && formatDate(date)} chosen={chosen.has(name)} onChoose={() => choose(name)} onUse={() => open(thing)}/>
              </div>);
        })}
          </List>
        </div>
        <div className="options-actions">
          <Button icon="save" label={t('FileDownload')} onClick={() => void files.download()} {...nothing}/>
          <Button icon="edit" label={t('FileRename')} disabled={chosen.size !== 1 || isLocked} why={t(isLocked ? 'FileSystemFixed' : 'FileChooseOne')} onClick={() => void files.rename()}/>
          <Button icon="copy" label={t('FileCopy')} onClick={() => files.take(false)} {...nothing}/>
          <Button label={t('FileCutAction')} disabled={!chosen.size || isLocked} why={t(isLocked ? 'FileSystemFixed' : 'FileChooseFirst')} onClick={() => files.take(true)}/>
          <Button label={t('FilePaste')} disabled={!taken} why={t('FileNothingTaken')} onClick={() => void files.paste()}/>
          <Button icon="trash" danger label={t('FileDelete')} onClick={() => void files.remove()} {...nothing}/>
          <Lamp label={t('FilePickMany')} hint={t('FilePickManyHint')} on={isPicking} onChange={setPicking}/>
        </div>
        <div className="options-used">
          {used.usage !== undefined && used.quota ? (<>
              <span>{t('FileUsed', writeSize(used.usage), writeSize(used.quota))}</span>
              <s><i style={{ width: `${Math.min(100, (used.usage / used.quota) * 100)}%` }}/></s>
            </>) : <s className="unknown"/>}
          <Button icon="fresh" label={t('FileRefresh')} onClick={() => void files.refresh()}/>
        </div>
      </div>
    </Plate>);
};
