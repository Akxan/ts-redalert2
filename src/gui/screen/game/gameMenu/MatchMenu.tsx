import React, { useState } from 'react';
import classNames from 'classnames';
import { PixelTitle } from '@/gui/shell/parts';
export interface MatchEntry {
    id: string;
    label: string;
    /** One sentence about it: below the first entry, for all others in the foot. */
    about: string;
    onChoose(): void;
}
interface MatchMenuProps {
    /** Whether the battle waits. */
    state: string;
    mapTitle: string;
    entries: readonly MatchEntry[];
}
/** The entries of the menu in a match, in the places and sizes of the main menu. The battle can be seen behind them. */
export const MatchMenu: React.FC<MatchMenuProps> = ({ state, mapTitle, entries }) => {
    const [chosen, setChosen] = useState(entries[0].id);
    return (<>
      <div className="shell-brand shell-rise">
        <PixelTitle text={state} size={1.9} tone="plain" level={1}/>
        <span>{mapTitle}</span>
      </div>
      <nav className="shell-menu shell-rise">
        {entries.map(({ id, label, about, onChoose }, i) => (<button key={id} type="button" className={classNames({ first: !i, chosen: id === chosen })} data-autofocus={!i || undefined} data-r-tooltip={i ? about : undefined} data-r-title={i ? label : undefined} onClick={onChoose} onFocus={() => setChosen(id)} onPointerEnter={(event) => event.pointerType === 'mouse' && event.currentTarget.focus({ preventScroll: true })}>
            <span>{i ? label : <PixelTitle text={label} size={4.7}/>}</span>
            {!i && <small>{about}</small>}
          </button>))}
      </nav>
    </>);
};
