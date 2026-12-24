import React, { useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import type { Strings } from '../../data/Strings';
import { Button, Field } from '../shell/parts';
export interface GameResFormProps {
    strings: Pick<Strings, 'get'>;
    defaultArchiveUrl?: string;
    onDownloadArchive(url: URL): void;
    onBrowseFolder(): void;
    onBrowseArchive(): void;
    onDrop(dataTransfer: DataTransfer): void;
}
const holdsFiles = ({ dataTransfer }: React.DragEvent): boolean => [...dataTransfer.items].every(({ kind }) => kind === 'file');
/** @returns The address, or the text that says what is wrong with it */
function readUrl(text: string): URL | string {
    try {
        const url = new URL(text.trim());
        return url.protocol === 'http:' && window.location.protocol === 'https:' ? 'ts:gameres_insecure_url' : /^https?:$/.test(url.protocol) ? url : 'ts:gameres_invalid_url';
    }
    catch {
        return 'ts:gameres_invalid_url';
    }
}
/** The ways to hand over the files of the original: drop them, look for them, or name an address. */
export const GameResForm: React.FC<GameResFormProps> = ({ strings, defaultArchiveUrl = '', onDownloadArchive, onBrowseFolder, onBrowseArchive, onDrop }) => {
    const [address, setAddress] = useState(defaultArchiveUrl), [error, setError] = useState<string>(), [isOver, setIsOver] = useState(false), inside = useRef(0);
    useEffect(() => {
        // A file dropped beside the field would otherwise take the place of the game.
        const refuse = (event: Event): void => event.preventDefault();
        window.addEventListener('drop', refuse);
        window.addEventListener('dragover', refuse);
        return () => {
            window.removeEventListener('drop', refuse);
            window.removeEventListener('dragover', refuse);
        };
    }, []);
    const download = (): void => {
        const url = readUrl(address);
        if (typeof url === 'string') {
            setError(strings.get(url));
        }
        else {
            onDownloadArchive(url);
        }
    };
    /** It is also entered and left when the pointer goes over what stands in it. */
    const count = (step: number): void => {
        inside.current = Math.max(0, inside.current + step);
        setIsOver(inside.current > 0);
    };
    return (<div className="th-files">
      <p>{strings.get('ts:gameres_import_desc')}</p>
      <div className={classNames('th-drop', { over: isOver })} onDragOver={(event) => event.preventDefault()} onDragEnter={(event) => holdsFiles(event) && count(1)} onDragLeave={(event) => holdsFiles(event) && count(-1)} onDrop={(event) => {
            event.preventDefault();
            count(-inside.current);
            holdsFiles(event) && onDrop(event.dataTransfer);
        }}>
        <figure><img src="res/img/drag-archive.png" alt=""/><figcaption>Red-Alert-2-Multiplayer.exe</figcaption></figure>
        <figure><img src="res/img/drag-folder.png" alt=""/><figcaption>Command and Conquer Red Alert II</figcaption></figure>
        <p>{strings.get('ts:gameres_drop_desc')}</p>
        <Button icon="folder" label={strings.get('ts:gameres_browse_archive')} onClick={onBrowseArchive}/>
        <Button icon="folder" label={strings.get('ts:gameres_browse_folder')} onClick={onBrowseFolder}/>
      </div>
      <div className="th-fetch">
        <Field label={strings.get('ts:gameres_download_url')} caption kind="url" placeholder="https://" value={address} error={error} onSubmit={download} onChange={(value) => {
            setAddress(value);
            setError(undefined);
        }}/>
        <Button label={strings.get('ts:gameres_download_button')} disabled={!address.trim()} onClick={download}/>
      </div>
      <p className="th-aside">{strings.get('ts:gameres_supported_archive_formats')}</p>
    </div>);
};
