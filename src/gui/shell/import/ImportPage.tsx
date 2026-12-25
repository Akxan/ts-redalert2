import React, { useEffect, useState } from 'react';
import type { Strings } from '@/data/Strings';
import type { Locale } from '@/language/languages';
import { LanguageChoice } from '../LanguageChoice';
import { Button, Field, Icon, PixelTitle, type IconName } from '../parts';
export interface ImportPageProps {
    strings: Pick<Strings, 'get' | 'locale'>;
    /** The address of an archive that was tried last, or that the server offers. */
    address?: string;
    onAddress(url: URL): void;
    onFolder(): void;
    onArchive(): void;
    onDrop(dataTransfer: DataTransfer): void;
    /** Goes on without the files, if that is possible. */
    onSkip?(): void;
    onLanguage(locale: Locale): void;
}
/** Names of the two things people have, so that they know what is meant. */
const FOLDER = 'Command and Conquer Red Alert II', ARCHIVE = 'Red-Alert-2-Multiplayer.exe';
const holdsFiles = ({ dataTransfer }: DragEvent): boolean => !!dataTransfer?.items.length && [...dataTransfer.items].every(({ kind }) => kind === 'file');
/** @returns The address, or the text that says what is wrong with it */
export function readAddress(text: string, protocol = window.location.protocol): URL | string {
    try {
        const url = new URL(text.trim());
        return url.protocol === 'http:' && protocol === 'https:' ? 'ts:gameres_insecure_url' : /^https?:$/.test(url.protocol) ? url : 'ts:gameres_invalid_url';
    }
    catch {
        return 'ts:gameres_invalid_url';
    }
}
/** The first page when there is nothing to play with yet: the ways to hand over the files of the original. They can also be dropped anywhere. */
export const ImportPage: React.FC<ImportPageProps> = ({ strings, address = '', onAddress, onFolder, onArchive, onDrop, onSkip, onLanguage }) => {
    const [text, setText] = useState(address), [error, setError] = useState<string>(), isOver = useDrop(onDrop), get = (key: string, ...args: unknown[]) => strings.get(key, ...args);
    const download = (): void => {
        const url = readAddress(text);
        if (typeof url === 'string') {
            setError(get(url));
        }
        else {
            onAddress(url);
        }
    };
    return (<div className="th-files import shell-rise">
      <PixelTitle text={get('TS:ShellName')} size={4.7} level={1}/>
      <p>{get('ts:gameres_import_desc')}</p>
      <nav>
        <Way icon="folder" label={get('ts:gameres_browse_folder')} about={get('TS:ImportExample', FOLDER)} onClick={onFolder} isFirst/>
        <Way icon="load" label={get('ts:gameres_browse_archive')} about={get('ts:gameres_supported_archive_formats')} hint={get('TS:ImportExample', ARCHIVE)} onClick={onArchive}/>
      </nav>
      <div className="import-address">
        <Field label={get('ts:gameres_download_url')} caption kind="url" placeholder="https://" value={text} error={error} onSubmit={download} onChange={(value) => {
            setText(value);
            setError(undefined);
        }}/>
        <Button label={get('ts:gameres_download_button')} disabled={!text.trim()} why={get('ts:gameres_invalid_url')} onClick={download}/>
      </div>
      {onSkip && <nav><Way icon="play" label={get('TS:AboutUseSelfMade')} about={get('TS:ImportSkipDesc')} onClick={onSkip}/></nav>}
      <div className="home-wishes"><LanguageChoice value={strings.locale} hint={get('STT:Language')} onChange={onLanguage}/></div>
      {isOver && <div className="import-drop"><Icon name="load" size={3}/><strong>{get('ts:gameres_drop_desc')}</strong></div>}
    </div>);
};
const Way: React.FC<{ icon: IconName; label: string; about: string; hint?: string; isFirst?: boolean; onClick(): void }> = ({ icon, label, about, hint, isFirst, onClick }) => (<button type="button" className="import-way" data-autofocus={isFirst || undefined} data-r-title={label} data-r-tooltip={hint} onClick={onClick}>
    <i><Icon name={icon} size={2}/></i>
    <span><b>{label}</b><small>{about}</small></span>
  </button>);
/** @returns Whether files are held over the window. One that is dropped beside a field would otherwise take the place of the game. */
function useDrop(onDrop: (dataTransfer: DataTransfer) => void): boolean {
    const [isOver, setOver] = useState(false);
    useEffect(() => {
        const move = (event: DragEvent): void => {
            event.preventDefault();
            setOver(holdsFiles(event));
        };
        const leave = (event: DragEvent): void => {
            // Without something it goes to, the pointer has left the window.
            event.relatedTarget || setOver(false);
        };
        const drop = (event: DragEvent): void => {
            event.preventDefault();
            setOver(false);
            holdsFiles(event) && onDrop(event.dataTransfer!);
        };
        window.addEventListener('dragover', move);
        window.addEventListener('dragleave', leave);
        window.addEventListener('drop', drop);
        return () => {
            window.removeEventListener('dragover', move);
            window.removeEventListener('dragleave', leave);
            window.removeEventListener('drop', drop);
        };
    }, [onDrop]);
    return isOver;
}
