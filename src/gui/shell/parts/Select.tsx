import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { isForInputMethod } from '@/gui/component/inputMethod';
import { availability, type Available } from './available';
import { Icon } from './Icon';
import { placeList } from './placeList';
import { listPlace, placeIn } from './rootElement';
import { showRow } from './showRow';
import { playPartSound } from './sounds';
import { rowAfter, TypedWord } from './stepKeys';
export interface SelectOption<T> {
    value: T;
    text: string;
    /** What the closed button shows instead of the text. */
    short?: string;
    /** Side information at the right of the row. */
    more?: string;
    /** Picture in front of the words: flag, colour. */
    mark?: React.ReactNode;
    /** Somebody else has it. It is dim but can be chosen, the two swap then. */
    taken?: boolean;
    disabled?: boolean;
    hint?: string;
    /** Why it cannot be chosen. */
    why?: string;
}
export interface SelectProps<T> extends Available {
    /** What is chosen here, for those who cannot see the page and for its foot. */
    label: string;
    value: T;
    options: readonly SelectOption<T>[];
    onChange(value: T): void;
    /** The row that is looked at in the open list, nothing when it closes. */
    onLook?(value: T | undefined): void;
    /** The closed button shows only the picture. */
    markOnly?: boolean;
    className?: string;
}
/** A button that shows the choice. The list opens beside it. */
export function Select<T>({ label, value, options, onChange, onLook, markOnly, className, ...state }: SelectProps<T>): React.ReactElement {
    const [open, setOpen] = useState(false), button = useRef<HTMLButtonElement>(null), id = useId();
    const chosen = options.find((option) => option.value === value);
    const unfold = (): void => {
        if (state.disabled) {
            return playPartSound('denied');
        }
        playPartSound('unfold');
        setOpen(true);
    };
    const fold = (): void => {
        playPartSound('fold');
        setOpen(false);
        button.current?.focus({ preventScroll: true });
    };
    return (<>
      <button ref={button} type="button" className={classNames('th-select', { open }, className)} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={chosen ? `${label}: ${chosen.text}` : label} data-part-sound="own" {...availability(state, label)} onClick={() => (open ? fold() : unfold())} onKeyDown={(event) => {
            if (event.altKey && event.key === 'ArrowDown') {
                event.preventDefault();
                event.stopPropagation();
                unfold();
            }
        }}>
        {chosen?.mark}
        {!(markOnly && chosen?.mark) && <span>{chosen?.short ?? chosen?.text}</span>}
        <Icon name="down"/>
      </button>
      {open && createPortal(<Options id={id} label={label} button={button} value={value} options={options} onLook={onLook} onFold={fold} onChoose={(option) => {
            fold();
            onChange(option.value);
        }}/>, listPlace(button.current))}
    </>);
}
interface OptionsProps<T> extends Pick<SelectProps<T>, 'label' | 'value' | 'options' | 'onLook'> {
    id: string;
    button: React.RefObject<HTMLButtonElement | null>;
    onChoose(option: SelectOption<T>): void;
    onFold(): void;
}
/** The open list. It has the keyboard as long as it is there. */
function Options<T>({ id, label, button, value, options, onLook, onChoose, onFold }: OptionsProps<T>): React.ReactElement {
    const list = useRef<HTMLDivElement>(null), typed = useRef(new TypedWord()), handlers = useRef({ onLook, onFold }), looked = useRef<T>(undefined);
    handlers.current = { onLook, onFold };
    const look = (option: SelectOption<T>): void => {
        if (option.value !== looked.current) {
            looked.current = option.value;
            onLook?.(option.value);
        }
    };
    const rows = (): HTMLElement[] => [...(list.current?.querySelectorAll<HTMLElement>('[role=option]') ?? [])];
    useLayoutEffect(() => {
        const box = list.current!, page = box.parentElement!;
        const place = (): void => {
            const field = placeIn(page, button.current!);
            box.style.minWidth = `${field.width}px`;
            box.style.maxHeight = '';
            const { left, top, maxHeight } = placeList(field, { width: box.offsetWidth, height: box.offsetHeight }, { width: page.offsetWidth, height: page.offsetHeight });
            Object.assign(box.style, { left: `${left}px`, top: `${top}px`, maxHeight: `${maxHeight}px` });
        };
        place();
        const row = box.querySelector<HTMLElement>('[aria-selected=true]') ?? rows()[0];
        row?.focus({ preventScroll: true });
        row && showRow(box, row, true);
        window.addEventListener('resize', place);
        return () => window.removeEventListener('resize', place);
    }, []);
    useEffect(() => {
        const isInside = (event: Event): boolean => event.target instanceof Node && (!!list.current?.contains(event.target) || !!button.current?.contains(event.target));
        const handleDown = (event: Event): void => {
            if (!isInside(event)) {
                handlers.current.onFold();
            }
        };
        // The button moves away below the list.
        const handleScroll = (event: Event): void => {
            if (event.target instanceof Node && event.target.contains(button.current)) {
                handlers.current.onFold();
            }
        };
        document.addEventListener('pointerdown', handleDown);
        document.addEventListener('scroll', handleScroll, true);
        return () => {
            document.removeEventListener('pointerdown', handleDown);
            document.removeEventListener('scroll', handleScroll, true);
            handlers.current.onLook?.(undefined);
        };
    }, []);
    const handleKey = (event: React.KeyboardEvent): void => {
        if (isForInputMethod(event.nativeEvent)) {
            return;
        }
        // Nobody behind the list gets any of its keys.
        event.stopPropagation();
        if (event.key === 'Escape' || event.key === 'Tab') {
            if (event.key === 'Escape') {
                event.preventDefault();
            }
            return onFold();
        }
        const all = rows(), at = Math.max(0, all.indexOf(document.activeElement as HTMLElement));
        const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
        const next = rowAfter(event.key, at, all.length) ?? (isShortcut ? undefined : typed.current.find(event.key, options.map(({ text }) => text), at));
        if (next !== undefined) {
            event.preventDefault();
            next !== at && playPartSound('hover');
            all[next].focus({ preventScroll: true });
            showRow(list.current!, all[next]);
        }
        else if (event.key.startsWith('Arrow')) {
            event.preventDefault();
        }
    };
    return (<div ref={list} id={id} className="th-options" role="listbox" aria-label={label} onKeyDown={handleKey} onKeyUp={(event) => event.stopPropagation()}>
      {options.map((option, i) => (<button key={i} type="button" role="option" tabIndex={-1} aria-selected={option.value === value} className={classNames('th-option', { taken: option.taken })} data-part-sound={option.disabled ? 'press' : 'own'} {...availability(option, option.text)} onPointerMove={() => look(option)} onFocus={() => look(option)} onClick={() => !option.disabled && onChoose(option)}>
          {option.mark}
          <span>{option.text}</span>
          {option.more && <small>{option.more}</small>}
        </button>))}
    </div>);
}
