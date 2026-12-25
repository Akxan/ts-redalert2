import React from 'react';
import { Lamp, Select, Setting, type SelectOption } from '@/gui/shell/parts';
import type { BoxedVar } from '@/util/BoxedVar';
import { useValue } from './useValue';
interface RowProps<T> {
    box: BoxedVar<T>;
    label: string;
    hint?: string;
}
interface ChoiceRowProps<T> extends RowProps<T> {
    /** Values with their words. */
    choices: readonly (readonly [value: T, text: string])[];
    /** Why it cannot be changed now. */
    why?: string;
}
/** A line of the options with a list to choose from. */
export function ChoiceRow<T>({ box, label, hint, choices, why }: ChoiceRowProps<T>): React.ReactElement {
    const value = useValue(box), options: SelectOption<T>[] = choices.map(([value, text]) => ({ value, text }));
    return <Setting label={label} hint={hint}><Select label={label} value={value} options={options} disabled={!!why} why={why} onChange={(next) => (box.value = next)}/></Setting>;
}
/** A line of the options that is on or off. */
export const SwitchRow: React.FC<RowProps<boolean>> = ({ box, label, hint }) => (<Setting label={label} hint={hint}><Lamp label={label} hideLabel on={useValue(box)} onChange={(on) => (box.value = on)}/></Setting>);
