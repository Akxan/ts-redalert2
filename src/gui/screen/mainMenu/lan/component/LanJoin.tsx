import React from 'react';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { Field, Plate } from '@/gui/shell/parts';
import { cleanRoomCode, showRoomCode } from '@/network/lan/roomCode';
/** What a code looks like. */
const EXAMPLE = 'ABCD2345';
export interface LanJoinProps {
    strings: Strings;
    /** What has been typed so far, without blanks. */
    code: string;
    /** On the way into the room. */
    isBusy: boolean;
    error?: string;
    onChange(code: string): void;
    onSubmit(): void;
}
/** One field for the code of the room. */
export const LanJoin: React.FC<LanJoinProps> = ({ strings, code, isBusy, error, onChange, onSubmit }) => (<Plate className="shell-pad lan-part shell-fill">
    <h3>{strings.get('TS:LanCode')}</h3>
    <p>{strings.get('TS:LanCodeDesc')}</p>
    <Field large autoFocus className="lan-code" label={strings.get('TS:LanCode')} placeholder={showRoomCode(EXAMPLE)} value={showRoomCode(code)} readOnly={isBusy} error={error}
      onChange={(typed) => onChange(cleanRoomCode(typed))} onSubmit={onSubmit}/>
    {isBusy && <p role="status">{strings.get('TS:LanEntering')}</p>}
  </Plate>);
/** How it works, beside it. */
export const JoinSteps: React.FC<{ strings: Strings }> = ({ strings }) => (<Plate className="shell-pad" title={strings.get('TS:LanJoinNow')}>
    <ol className="room-steps">
      {['TS:LanJoinStepAsk', 'TS:LanJoinStepType', 'TS:LanJoinStepDone'].map((key) => <li key={key}><span>{strings.get(key)}</span></li>)}
    </ol>
  </Plate>);
