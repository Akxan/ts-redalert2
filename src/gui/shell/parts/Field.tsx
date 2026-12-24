import React from 'react';
import classNames from 'classnames';
import { isForInputMethod } from '@/gui/component/inputMethod';
import { availability, type Available } from './available';
import { Icon } from './Icon';
import type { IconName } from './icons';
export interface FieldProps extends Available {
    /** Name of the field; it stands above it only with `caption`. */
    label: string;
    caption?: boolean;
    value: string;
    onChange?(value: string): void;
    /** Enter was pressed. */
    onSubmit?(value: string): void;
    onBlur?(): void;
    placeholder?: string;
    icon?: IconName;
    maxLength?: number;
    kind?: 'text' | 'password' | 'number' | 'url';
    /** So many lines instead of one. */
    lines?: number;
    /** Can be marked and copied, but not written in. */
    readOnly?: boolean;
    /** What is wrong with it, in red below it. */
    error?: string;
    /** Letters as large as a title: a code that somebody reads to somebody else. */
    large?: boolean;
    autoFocus?: boolean;
    /** All of it is marked as soon as it has the focus. */
    selectAll?: boolean;
    className?: string;
    inputRef?: React.Ref<HTMLInputElement | HTMLTextAreaElement>;
}
/** Something to write in. */
export const Field: React.FC<FieldProps> = ({ label, caption, value, onChange, onSubmit, onBlur, placeholder, icon, maxLength, kind = 'text', lines, readOnly, error, large, autoFocus, selectAll, className, inputRef, ...state }) => {
    const common = {
        className: 'th-input', value, placeholder, maxLength, autoFocus, onBlur, readOnly: readOnly || state.disabled || !onChange, 'aria-label': label, 'aria-invalid': error ? true : undefined,
        autoComplete: 'off', autoCapitalize: 'off', spellCheck: false, 'data-lpignore': 'true',
        onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange?.(event.target.value),
        onFocus: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => selectAll && event.target.select(),
    };
    return (<label className={classNames('th-field', { icon, error, large }, className)} {...availability(state, label)}>
      {caption && <span>{label}</span>}
      <span className="th-well">
        {icon && <Icon name={icon}/>}
        {lines
            ? <textarea {...common} rows={lines} ref={inputRef as React.Ref<HTMLTextAreaElement>}/>
            : (<input {...common} type={kind} ref={inputRef as React.Ref<HTMLInputElement>} onKeyDown={(event) => {
                if (event.key === 'Enter' && onSubmit && !isForInputMethod(event.nativeEvent)) {
                    event.preventDefault();
                    event.stopPropagation();
                    onSubmit(event.currentTarget.value);
                }
            }}/>)}
      </span>
      {error && <em role="alert">{error}</em>}
    </label>);
};
