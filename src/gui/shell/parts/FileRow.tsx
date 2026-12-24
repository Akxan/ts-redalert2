import React from 'react';
import classNames from 'classnames';
import { availability, type Available } from './available';
import { Icon } from './Icon';
import type { IconName } from './icons';
import { useRow } from './List';
export interface FileRowProps extends Available {
    kind: 'folder' | 'file';
    icon?: IconName;
    name: string;
    /** Behind the name: how many things are in a folder. */
    detail?: string;
    size?: string;
    date?: string;
    chosen?: boolean;
    onChoose(): void;
    /** Double click or Enter: open it. */
    onUse?(): void;
    className?: string;
}
/** A file or folder in a `List`. */
export const FileRow: React.FC<FileRowProps> = ({ kind, icon = kind, name, detail, size, date, className, ...rest }) => (<button {...useRow(rest)} className={classNames('th-row', 'th-file', className)} {...availability(rest, name)}>
    <Icon name={icon}/>
    <b>{name}{detail && <small>{detail}</small>}</b>
    <span>{size}</span>
    <span>{date}</span>
  </button>);
