import React from 'react';
import classNames from 'classnames';
import { Icon } from './Icon';
export interface TableProps {
    label: string;
    /** Heads of the columns. */
    head: readonly string[];
    /** Widths of the columns as in `grid-template-columns`. */
    columns: string;
    /** The same for windows that are hardly wider than high (1024 x 768). */
    narrow?: string;
    /** `Row` */
    children?: React.ReactNode;
    /** Hairlines between the rows instead of cells that can be pressed: result of a match. */
    lines?: boolean;
    /** Scrolls in very low windows. */
    folds?: boolean;
    className?: string;
}
/** Rows whose cells can be changed: players of a match. */
export const Table: React.FC<TableProps> = ({ label, head, columns, narrow, children, lines, folds, className }) => (<div className={classNames('th-table', { lines, fold: folds }, className)} role="table" aria-label={label} style={{ '--columns': columns, '--narrow': narrow, '--count': React.Children.count(children) } as React.CSSProperties}>
    <div className="th-names" role="row">{head.map((name, i) => <span key={i} role="columnheader">{name}</span>)}</div>
    {children}
  </div>);
export interface RowProps {
    /** The row of the player himself, in the colour of his side. */
    own?: boolean;
    /** Nobody is here: everything but the first cell is dim. */
    shut?: boolean;
    children?: React.ReactNode;
    className?: string;
}
export const Row: React.FC<RowProps> = ({ own, shut, children, className }) => (<div className={classNames('th-slot', { own, shut }, className)} role="row" aria-current={own || undefined}>{React.Children.map(children, (cell) => cell !== null && <div role="cell">{cell}</div>)}</div>);
export interface CellProps {
    children?: React.ReactNode;
    /** Says nothing yet. */
    idle?: boolean;
    /** Right side of the cell: delay. */
    aside?: React.ReactNode;
    strong?: boolean;
    hint?: string;
    className?: string;
}
/** Something that can only be read. */
export const Cell: React.FC<CellProps> = ({ children, idle, aside, strong, hint, className }) => (<div className={classNames('th-cell', { idle, strong }, className)} data-r-tooltip={hint}>
    {React.Children.map(children, (child) => (typeof child === 'string' || typeof child === 'number' ? <span>{child}</span> : child))}
    {aside !== undefined && <small>{aside}</small>}
  </div>);
export interface ReadyCellProps {
    text: string;
    ready?: boolean;
}
/** Last cell in a waiting room. */
export const ReadyCell: React.FC<ReadyCellProps> = ({ text, ready }) => (<Cell className={classNames('th-ready', { yes: ready })}>
    {ready && <Icon name="check"/>}
    {text}
  </Cell>);
