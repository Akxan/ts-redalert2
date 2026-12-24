import React, { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { MenuPage } from './MenuPage';
import { Slot } from './Slot';
import { mapViews } from './world';
/** Button of the red column that the old frame had at its right. */
export interface OldButton {
    label: string;
    tooltip?: string;
    disabled?: boolean;
    /** The one at the foot of the column: the way back. */
    isBottom?: boolean;
    /** The one at the foot leads on instead. */
    isPrimary?: boolean;
    onClick?: () => void;
}
export interface OldNote {
    text: string;
    icon?: string;
    tooltip?: string;
}
export interface OldState {
    title: string;
    buttons: readonly OldButton[];
    /** The buttons are there, but the page is busy. */
    isCollapsed: boolean;
    note?: OldNote;
    hasContent: boolean;
    showsPreview: boolean;
}
/** The picture area of the old frame. Its pages are laid out for exactly this size. */
export const OLD_SIZE = { width: 632, height: 568 };
/** Letters of 13 pixels may grow to those of the frame, not beyond. */
const MAX_SCALE = 2.6;
/** A page made for the old frame, on a plate and enlarged as a whole until it fills the column. */
const OldContent: React.FC<{ element: HTMLElement }> = ({ element }) => {
    const box = useRef<HTMLDivElement>(null), plate = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const host = box.current!;
        const fit = (): void => {
            const scale = Math.max(0.1, Math.min(MAX_SCALE, host.clientWidth / OLD_SIZE.width, host.clientHeight / OLD_SIZE.height));
            plate.current!.style.width = `${OLD_SIZE.width * scale}px`;
            plate.current!.style.height = `${OLD_SIZE.height * scale}px`;
            page.current!.style.transform = `scale(${scale})`;
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(host);
        return () => observer.disconnect();
    }, []);
    return (<div ref={box} className="shell-old">
      <div ref={plate} className="shell-old-plate th-plate"><div ref={page} className="shell-old-page" style={OLD_SIZE}><Slot element={element}/></div></div>
    </div>);
};
export interface OldPageHost {
    readonly old: {
        get(): OldState;
        subscribe(listener: () => void): () => void;
    };
    readonly oldContent: HTMLElement;
    readonly oldPreview: HTMLElement;
}
/** All but the one at the foot. @param isMenu Pages that have nothing else show them like the entries of the main menu, on the bare map */
const OldButtons: React.FC<{ host: OldPageHost; isMenu?: boolean }> = ({ host, isMenu }) => {
    const { buttons, isCollapsed } = useSyncExternalStore(host.old.subscribe, host.old.get), others = buttons.filter((button) => !button.isBottom);
    return others.length ? (<div className={isMenu ? 'shell-menu' : 'shell-old-buttons'}>
      {others.map(({ label, tooltip, disabled, onClick }) => {
            const isOff = !!disabled || isCollapsed;
            return (<button key={label} type="button" className={isMenu ? undefined : 'th-button shell-old-button'} data-part-sound="press" aria-disabled={isOff || undefined} data-r-tooltip={tooltip} data-r-title={label} onClick={() => !isOff && onClick?.()}>
              <span>{label}</span>
            </button>);
        })}
    </div>) : null;
};
/** What stood in the red column: preview, a note about the match, buttons. */
const OldSide: React.FC<{ host: OldPageHost }> = ({ host }) => {
    const { note, showsPreview } = useSyncExternalStore(host.old.subscribe, host.old.get);
    return (<>
      {showsPreview && <Slot element={host.oldPreview} className="shell-old-preview"/>}
      {note?.text.trim() && <div className="shell-old-note th-plate" data-r-tooltip={note.tooltip}>
          {note.text.split(/\n+/).filter(Boolean).map((line, i) => (i ? <b key={i}>{line}</b> : <span key={i}>{line}</span>))}
        </div>}
      <OldButtons host={host}/>
    </>);
};
/** Dresses a page of the old frame as one of the new, so that it works until it is made anew. */
export function dressOldPage(host: OldPageHost): MenuPage {
    const { title, buttons, hasContent } = host.old.get();
    const bottom = buttons.find((button) => button.isBottom), leave = () => !bottom?.disabled && bottom?.onClick?.();
    return {
        title,
        work: hasContent ? <OldContent element={host.oldContent}/> : <OldButtons host={host} isMenu/>,
        side: hasContent && <OldSide host={host}/>,
        primary: bottom?.isPrimary ? { label: bottom.label, disabled: bottom.disabled, onClick: leave } : undefined,
        view: mapViews.options(),
        mark: null,
        keys: bottom && !bottom.isPrimary ? [{ key: 'Esc', label: bottom.label }] : undefined,
        back: bottom && { label: bottom.isPrimary ? undefined : bottom.label, onClick: leave },
    };
}
