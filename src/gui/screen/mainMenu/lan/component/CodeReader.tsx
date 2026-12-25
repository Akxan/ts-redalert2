import React, { useRef } from 'react';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { Button, Field } from '@/gui/shell/parts';
import type { CodeReading } from '../CodeReading';
import { CameraView } from './CameraView';
export interface CodeReaderProps {
    strings: Strings;
    reading: CodeReading;
    /** What the text is, and what one has to do with it. */
    label: string;
    placeholder: string;
    /** In front of the small buttons. */
    children?: React.ReactNode;
}
/** Takes the code of the other side: camera and picture, or a field for the text. */
export const CodeReader: React.FC<CodeReaderProps> = ({ strings, reading, label, placeholder, children }) => {
    const { way, isCameraOn, text, isBusy, error } = reading.state, file = useRef<HTMLInputElement>(null);
    return (<div className="lan-reader">
      {way === 'scan'
            ? <CameraView strings={strings} isOn={isCameraOn} onCode={reading.read} onFail={reading.fail}/>
            : <Field label={label} placeholder={placeholder} lines={5} value={text} onChange={reading.write}/>}
      {error && <p className="lan-fault" role="alert">{error}</p>}
      <div className="lan-buttons">
        {children}
        {way === 'scan' ? (<>
            <Button icon="file" label={strings.get('TS:LanImportPicture')} disabled={isBusy} onClick={() => file.current?.click()}/>
            <input ref={file} type="file" accept="image/*" hidden onChange={({ currentTarget }) => {
                const picture = currentTarget.files?.[0];
                // The same picture can be chosen again.
                currentTarget.value = '';
                if (picture) {
                    void reading.readFile(picture);
                }
            }}/>
          </>) : (<>
            <Button icon="copy" label={strings.get('TS:LanPaste')} disabled={isBusy} onClick={() => void reading.paste()}/>
            <Button label={strings.get('TS:LanClear')} disabled={!text} onClick={() => reading.write('')}/>
          </>)}
      </div>
    </div>);
};
