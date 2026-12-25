import React, { useEffect, useRef, useState } from 'react';
import { Button, Field, type FieldProps } from '@/gui/shell/parts';
import { copyText } from '@/platform/copyText';
import type { Strings } from './Strings';
export interface CopyRowProps extends Pick<FieldProps, 'label' | 'caption' | 'large'> {
    strings: Strings;
    value: string;
}
/** So long the button says that it has worked. */
const DONE_MS = 2500;
/** Something for others, with a button that puts it on the clipboard. If the browser refuses that, all of it is marked for Ctrl + C. */
export const CopyRow: React.FC<CopyRowProps> = ({ strings, value, ...field }) => {
    const input = useRef<HTMLInputElement>(null), [result, setResult] = useState<'done' | 'failed'>();
    useEffect(() => {
        if (result === 'done') {
            const timer = setTimeout(() => setResult(undefined), DONE_MS);
            return () => clearTimeout(timer);
        }
    }, [result]);
    // Of another text nothing has been copied yet.
    useEffect(() => setResult(undefined), [value]);
    const copy = async (): Promise<void> => {
        try {
            await copyText(value);
            setResult('done');
        }
        catch {
            input.current?.focus();
            input.current?.select();
            setResult('failed');
        }
    };
    const isDone = result === 'done';
    return (<div className="room-copy">
      <Field {...field} readOnly selectAll value={value} inputRef={input as React.Ref<HTMLInputElement | HTMLTextAreaElement>} error={result === 'failed' ? strings.get('TS:LanCopyFailed') : undefined}/>
      <Button icon={isDone ? 'check' : 'copy'} label={strings.get(isDone ? 'TS:LanCopied' : 'TS:OnlineCopy')} disabled={!value} onClick={() => void copy()}/>
    </div>);
};
