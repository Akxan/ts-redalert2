import React from 'react';
import classNames from 'classnames';
export interface KeyHintProps {
    /** As it stands on the key: `Enter`, `↑ ↓`. */
    keys: string;
    /** What it does. */
    label?: string;
    /** Light like a real key, for lists of commands; otherwise quiet, for the foot of the page. */
    bright?: boolean;
    className?: string;
}
export const KeyHint: React.FC<KeyHintProps> = ({ keys, label, bright, className }) => (<span className={classNames('th-key', { bright }, className)}><kbd>{keys}</kbd>{label && <span>{label}</span>}</span>);
