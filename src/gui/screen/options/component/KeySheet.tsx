import React, { useRef, useState } from 'react';
import type { KeyCommandType } from '@/gui/screen/game/worldInteraction/keyboard/KeyCommandType';
import { KeyboardHandler } from '@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler';
import { Button, KeyHint, List, ListRow, Plate } from '@/gui/shell/parts';
import type { OptionsNeeds, Words } from '../OptionsNeeds';
import { configurableCmds } from './configurableCmds';
import { getHumanReadableKey } from './getHumanReadableKey';
import { PressKeyField, type PressedKey } from './PressKeyField';
type Text = string | ((strings: Words) => string);
const COMMANDS = [...configurableCmds];
const anyModifier = KeyboardHandler.anyModifierCommands as KeyCommandType[];
/** Why a command cannot have a key, as key of the texts: one command hears its key together with any other one. */
export function refuseKey({ getCommandType }: { getCommandType(key: any): string | undefined }, command: KeyCommandType, key: PressedKey | null): string | undefined {
    if (!key || !(key.shiftKey || key.ctrlKey || key.altKey || key.metaKey)) {
        return undefined;
    }
    if (anyModifier.includes(command)) {
        return 'Error:CannotMap';
    }
    const owner = getCommandType({ keyCode: key.keyCode, altKey: false, ctrlKey: false, shiftKey: false, metaKey: false });
    return owner !== undefined && anyModifier.includes(owner as KeyCommandType) ? 'Error:CannotRemap' : undefined;
}
/** All commands of the keyboard, and the key of the chosen one. */
export const KeySheet: React.FC<OptionsNeeds & { onSay(text: string): void }> = ({ strings, keyBinds, messageBoxApi, onSay }) => {
    const [command, setCommand] = useState<KeyCommandType>(COMMANDS[0][0]), [pressed, setPressed] = useState<PressedKey | null>(), [, setTurn] = useState(0), right = useRef<HTMLDivElement>(null);
    const get = (key: string): string => strings.get(key), say = (text: Text): string => (typeof text === 'function' ? text(strings) : get(text));
    const { label, desc } = configurableCmds.get(command)!, now = keyBinds.getHotKey(command), owner = pressed ? keyBinds.getCommandType(pressed as KeyboardEvent) as KeyCommandType | undefined : undefined;
    const refusal = pressed ? refuseKey({ getCommandType: (key) => keyBinds.getCommandType(key) }, command, pressed) : undefined;
    const save = async (): Promise<void> => {
        try {
            await keyBinds.save();
        }
        catch (error) {
            console.error('The keys could not be kept', error);
        }
    };
    const assign = (): void => {
        keyBinds.changeHotKey(command, pressed as never);
        setPressed(undefined);
        void save();
    };
    const resetAll = async (): Promise<void> => {
        if (await messageBoxApi.confirm(get('TS:KeysResetQuestion'), get('GUI:ResetAll'), get('GUI:Cancel'), { isDanger: true })) {
            try {
                await keyBinds.resetAndReload();
                onSay(get('TS:KeysResetDone'));
            }
            catch (error) {
                console.error('The keys could not be set back', error);
            }
            setPressed(undefined);
            setTurn((turn) => turn + 1);
        }
    };
    return (<Plate className="options-sheet options-keys">
      <div>
        <h2 className="th-heading">{get('GUI:Commands')}</h2>
        <List label={get('GUI:Commands')}>
          {COMMANDS.map(([type, { label }]) => {
            const key = keyBinds.getHotKey(type);
            return (<ListRow key={type} small title={say(label)} chosen={type === command} value={key ? <KeyHint keys={getHumanReadableKey(key, strings)} bright/> : get('TS:KeysNone')} onChoose={() => {
                    setCommand(type);
                    setPressed(undefined);
                }} onUse={() => right.current?.querySelector<HTMLElement>('.options-press')?.click()}/>);
        })}
        </List>
      </div>
      <div ref={right}>
        <h2 className="th-heading">{say(label)}</h2>
        <p className="options-about">{desc && say(desc)}</p>
        <p className="options-ask">{get('GUI:CurrentShortcut')}</p>
        <p className="options-key" data-r-tooltip={get('STT:KeyboardLabelAssigned')} data-r-title={get('GUI:CurrentShortcut')}>{now ? <KeyHint keys={getHumanReadableKey(now, strings)} bright/> : get('TS:KeysNone')}</p>
        <p className="options-ask">{get('GUI:PressShortcut')}</p>
        <PressKeyField key={command} strings={strings} pressed={pressed} onRefuse={() => onSay(get('TS:KeysTaken'))} onPress={(key) => {
            setPressed(key);
            // The next thing one wants is to take it.
            requestAnimationFrame(() => right.current?.querySelector<HTMLElement>('.options-assign')?.focus());
        }}/>
        <p className={refusal ? 'options-owner refused' : 'options-owner'} role="status">
          {refusal ? get(refusal) : pressed ? (owner ? <>{get('GUI:CurAssignedTo')} <b>{configurableCmds.has(owner) ? say(configurableCmds.get(owner)!.label) : owner}</b></> : get('TS:KeysFree')) : get('TS:KeysNoneHint')}
        </p>
        <div className="options-pair">
          <Button className="options-assign" icon="check" label={get('GUI:Assign')} hint={get('STT:KeyboardButtonAssign')} disabled={pressed === undefined || !!refusal} why={get(refusal ?? 'TS:KeysPressFirst')} onClick={assign}/>
          <Button icon="fresh" label={get('GUI:ResetAll')} hint={get('STT:KeyboardButtonResetAll')} onClick={() => void resetAll()}/>
        </div>
        <p className="options-warning">{get('TS:HotKeyFSWarning')}</p>
      </div>
    </Plate>);
};
