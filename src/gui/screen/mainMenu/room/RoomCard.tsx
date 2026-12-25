import React, { useState } from 'react';
import classNames from 'classnames';
import { Button, Icon, MapPhoto, Plate, Question, type Available, type StartFlag } from '@/gui/shell/parts';
import type { RoomNote } from '@/gui/screen/mainMenu/online/roomNotes';
import type { MapPhotograph } from './MapPhotos';
import type { Strings } from './Strings';
export interface RoomCardProps {
    strings: Strings;
    /** Number of the room: others read it or have it read to them. */
    code: string;
    isLocked?: boolean;
    map: { title: string; mode: string; isOfficial: boolean };
    photo?: MapPhotograph;
    starts: readonly StartFlag[];
    /** Takes a start place on the picture of the map. Without it one can only look. */
    onPick?(start: number): void;
    /** What everybody in the room has to know. */
    notes: readonly RoomNote[];
    invite: Available & { onClick(): void };
}
/** Which room it is, where it fights, and the way for others to come in. */
export const RoomCard: React.FC<RoomCardProps> = ({ strings, code, isLocked, map, photo, starts, onPick, notes, invite }) => {
    const [isOpen, setOpen] = useState(false), kind = strings.get(map.isOfficial ? 'TS:LanOfficialMap' : 'TS:LanCustomMap');
    return (<Plate className="shell-pad room-card">
      <div className="room-head">
        <button type="button" className="room-map" aria-label={map.title} aria-disabled={photo ? undefined : 'true'} data-part-sound="press" data-r-title={map.title} data-r-tooltip={`${kind} · ${strings.get('TS:RoomShowMap')}`} onClick={() => photo && setOpen(true)}>
          <MapPhoto small label={map.title} picture={photo?.picture}/>
        </button>
        <p className="room-where" data-r-title={map.title} data-r-tooltip={kind}><b>{map.title}</b> · {map.mode}</p>
        <p className="room-code" data-r-title={strings.get('TS:LanRoomId')} data-r-tooltip={isLocked ? strings.get('TS:OnlineLocked') : undefined}>
          <span>{code}</span>
          {isLocked && <Icon name="lock"/>}
        </p>
        <Button icon="team" label={strings.get('TS:LanInvite')} {...invite}/>
      </div>
      {notes.length > 0 && <ul className="room-notes">{notes.map(({ tone, text }) => <li key={text} className={classNames(tone)}>{text}</li>)}</ul>}
      {isOpen && photo && (<Question title={`${map.title} · ${map.mode}`} width={46} buttons={[{ label: strings.get('TS:Close'), onClick: () => setOpen(false) }]} onClose={() => setOpen(false)}>
          <MapPhoto className="room-battlefield" label={map.title} picture={photo.picture} starts={starts} onPick={onPick}/>
          {onPick && <p className="room-pick">{strings.get('TS:RoomPickPlace')}</p>}
        </Question>)}
    </Plate>);
};
