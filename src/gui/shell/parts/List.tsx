import React, { createContext, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import classNames from 'classnames';
import { availability, type Available } from './available';
import { ScrollArea } from './ScrollArea';
import { showRow } from './showRow';
import { playPartSound } from './sounds';
import { rowAfter, TypedWord } from './stepKeys';
/** True while a key goes through the rows of a list: the row that gets the focus is chosen then. */
const MovingContext = createContext<{ isMoving: boolean }>({ isMoving: false });
export interface ListProps {
    label: string;
    /** `ListRow` or `FileRow`. */
    children?: React.ReactNode;
    /** The sentence in the middle when there is nothing. */
    empty?: string;
    /** How many there are: one or two short sentences below the list. */
    foot?: React.ReactNode;
    /** Moving through the rows with the keys chooses them at once. False where a choice does something. */
    follow?: boolean;
    className?: string;
}
/** A list that scrolls. Arrow keys, Home, End, page keys and first letters go through its rows, Tab and the arrows of the page reach only the chosen one. */
export const List: React.FC<ListProps> = ({ label, children, empty, foot, follow = true, className }) => {
    const area = useRef<HTMLDivElement>(null), typed = useRef(new TypedWord()), moving = useMemo(() => ({ isMoving: false }), []), shown = useRef<{ row?: HTMLElement; top?: number }>({});
    const rows = (): HTMLElement[] => [...area.current!.querySelectorAll<HTMLElement>('[role=option]')];
    /** Only one row can be reached from outside, otherwise Tab would have to go through all of them. */
    const mark = (row: HTMLElement | undefined): void => rows().forEach((each) => {
        const index = each === row ? 0 : -1;
        if (each.tabIndex !== index) {
            each.tabIndex = index;
        }
    });
    useLayoutEffect(() => {
        const all = rows(), chosen = all.find((row) => row.getAttribute('aria-selected') === 'true'), top = chosen?.offsetTop;
        mark(all.find((row) => row === document.activeElement) ?? chosen ?? all[0]);
        // The chosen row has moved or is another one: it comes into view, in the middle if it was somewhere else altogether.
        if (chosen && (chosen !== shown.current.row || top !== shown.current.top)) {
            showRow(area.current!, chosen, shown.current.row === undefined || chosen === shown.current.row);
            shown.current = { row: chosen, top };
        }
    });
    const goTo = (row: HTMLElement): void => {
        moving.isMoving = follow;
        row.focus({ preventScroll: true });
        moving.isMoving = false;
        showRow(area.current!, row);
    };
    const handleKey = (event: React.KeyboardEvent): void => {
        const all = rows(), at = all.indexOf(document.activeElement as HTMLElement);
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || at < 0) {
            return;
        }
        const page = Math.max(1, Math.floor(area.current!.clientHeight / Math.max(1, all[at].offsetHeight)) - 1);
        const next = rowAfter(event.key, at, all.length, page) ?? typed.current.find(event.key, all.map((row) => row.textContent ?? ''), at);
        // At its ends the arrows lead on to what lies above or below the list.
        if (next !== undefined && next !== at) {
            event.preventDefault();
            event.stopPropagation();
            playPartSound('tick');
            goTo(all[next]);
        }
    };
    const hasRows = React.Children.count(children) > 0;
    return (<MovingContext.Provider value={moving}>
      <ScrollArea areaRef={area} className={classNames('th-list', className)} role="listbox" aria-label={label} onKeyDown={handleKey} onFocus={(event) => mark(event.target)}>
        {hasRows ? children : <p className="th-nothing">{empty}</p>}
      </ScrollArea>
      {foot !== undefined && <div className="th-count">{foot}</div>}
    </MovingContext.Provider>);
};
export interface ListRowProps extends Available {
    title: React.ReactNode;
    /** Small picture at the left, 96 x 54. */
    picture?: React.ReactNode;
    /** Side information before the last column. */
    detail?: React.ReactNode;
    /** Last column: a number, a time. */
    value?: React.ReactNode;
    chosen?: boolean;
    /** Lower rows, without a picture: music, commands. */
    small?: boolean;
    onChoose(): void;
    /** Double click or Enter: choose it and go on. */
    onUse?(): void;
    className?: string;
}
type RowActions = Pick<ListRowProps, 'chosen' | 'onChoose' | 'onUse'> & Available;
/** What pointer and keys do with a row of any kind. */
export function useRow({ chosen, onChoose, onUse, ...state }: RowActions): React.ButtonHTMLAttributes<HTMLButtonElement> & { 'data-part-sound': string } {
    const moving = useContext(MovingContext);
    const use = (): void => {
        playPartSound('press');
        onUse?.();
    };
    return {
        type: 'button', role: 'option', 'aria-selected': !!chosen, 'data-part-sound': 'choose',
        onClick: () => !state.disabled && onChoose(),
        onDoubleClick: () => !state.disabled && onUse && use(),
        onFocus: () => moving.isMoving && !state.disabled && !chosen && onChoose(),
        onKeyDown: (event) => {
            if (event.key === 'Enter' && onUse && !event.repeat) {
                event.preventDefault();
                event.stopPropagation();
                if (state.disabled) {
                    return playPartSound('denied');
                }
                !chosen && onChoose();
                use();
            }
        },
    };
}
export const ListRow: React.FC<ListRowProps> = ({ title, picture, detail, value, small, className, ...rest }) => (<button {...useRow(rest)} className={classNames('th-row', { small, pictured: picture }, className)} {...availability(rest, typeof title === 'string' ? title : undefined)}>
    {picture}
    <b>{title}</b>
    {detail !== undefined && <span>{detail}</span>}
    {value !== undefined && <em>{value}</em>}
  </button>);
