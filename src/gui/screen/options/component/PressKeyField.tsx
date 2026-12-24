import React, { useRef, useState } from 'react';
import classNames from 'classnames';
import { FullScreen } from '@/gui/FullScreen';
import { KeyHint, playPartSound } from '@/gui/shell/parts';
import { getKeyCode } from '@/util/keyboard';
import type { Words } from '../OptionsNeeds';
import { getHumanReadableKey } from './getHumanReadableKey';
export interface PressedKey {
    keyCode?: number;
    shiftKey: boolean;
    ctrlKey: boolean;
    altKey: boolean;
    metaKey: boolean;
}
const MODIFIERS = ['Alt', 'Control', 'Shift', 'Meta'];
/** The menus and the game need them for themselves. */
const TAKEN = ['Enter', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '];
interface PressKeyFieldProps {
    strings: Words;
    /** What was pressed: `null` stands for no key at all. */
    pressed: PressedKey | null | undefined;
    onPress(key: PressedKey | null): void;
    /** The key cannot be used for a command. */
    onRefuse(): void;
}
/** Waits for a key after a click. What is held with it is shown at once. */
export const PressKeyField: React.FC<PressKeyFieldProps> = ({ strings, pressed, onPress, onRefuse }) => {
    const [held, setHeld] = useState<PressedKey>(), button = useRef<HTMLButtonElement>(null), isWaiting = held !== undefined;
    const read = ({ shiftKey, ctrlKey, altKey, metaKey }: React.KeyboardEvent): PressedKey => ({ shiftKey, ctrlKey, altKey, metaKey });
    const stop = (): void => setHeld(undefined);
    const handleDown = (event: React.KeyboardEvent): void => {
        // Without a click first the keys go on through the page.
        if (!isWaiting) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat || event.keyCode > 255) {
            return;
        }
        if (event.key === 'Escape') {
            playPartSound('close');
            stop();
        }
        else if (event.key === 'Backspace') {
            playPartSound('press');
            stop();
            onPress(null);
        }
        else if (MODIFIERS.includes(event.key)) {
            setHeld(read(event));
        }
        else if (TAKEN.includes(event.key) || FullScreen.isFullScreenHotKey(event.nativeEvent)) {
            playPartSound('denied');
            onRefuse();
        }
        else {
            playPartSound('press');
            stop();
            onPress({ ...read(event), keyCode: getKeyCode(event) });
        }
    };
    const hasModifier = held && (held.shiftKey || held.ctrlKey || held.altKey || held.metaKey);
    return (<button ref={button} type="button" className={classNames('options-press', { waiting: isWaiting })} aria-label={strings.get('GUI:PressShortcut')} data-part-sound="open" data-r-title={strings.get('GUI:PressShortcut')} data-r-tooltip={strings.get('STT:KeyboardEditEntry')} onClick={() => {
            // Not every browser gives the focus to a button that is clicked.
            button.current!.focus();
            setHeld({ shiftKey: false, ctrlKey: false, altKey: false, metaKey: false });
        }} onKeyDown={handleDown} onKeyUp={(event) => {
            if (isWaiting) {
                event.preventDefault();
                event.stopPropagation();
                MODIFIERS.includes(event.key) && setHeld(read(event));
            }
        }} onBlur={stop}>
      {isWaiting
            ? hasModifier ? <KeyHint keys={getHumanReadableKey(held, strings)} bright/> : strings.get('TS:KeysPressNow')
            : pressed ? <KeyHint keys={getHumanReadableKey(pressed, strings)} bright/> : strings.get(pressed === null ? 'TS:KeysNone' : 'TS:KeysPressHere')}
    </button>);
};
