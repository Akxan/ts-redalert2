import React from 'react';
import { CopyRow } from '@/gui/screen/mainMenu/room/CopyRow';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { Plate } from '@/gui/shell/parts';
import type { CodeReading } from '../CodeReading';
import { CodeReader } from './CodeReader';
import { QrCode } from './QrCode';
export interface LanJoinProps {
    strings: Strings;
    reading: CodeReading;
    /** What the host has to read, empty until his invitation has been read here. */
    reply: string;
}
/** Two steps, one plate each. The one that is at hand is the large one. */
export const LanJoin: React.FC<LanJoinProps> = ({ strings, reading, reply }) => {
    const isScan = reading.state.way === 'scan';
    return (<>
      <Plate className={reply ? 'shell-pad lan-part done' : 'shell-pad lan-part shell-fill'}>
        <h3><b>1</b>{strings.get(isScan ? 'TS:LanScan' : 'TS:LanInviteCodeText')}</h3>
        {!reply && <>
          <p>{strings.get(isScan ? 'TS:LanScanDesc' : 'TS:LanFallbackDesc')}</p>
          <CodeReader strings={strings} reading={reading} label={strings.get('TS:LanInviteCodeText')} placeholder={strings.get('TS:LanPasteInvite')}/>
        </>}
      </Plate>
      <Plate className={reply ? 'shell-pad lan-part shell-fill' : 'shell-pad lan-part'}>
        <h3><b>2</b>{strings.get('TS:LanReplyCode')}</h3>
        <p>{strings.get(reply ? 'TS:LanReplyCodeDesc' : 'TS:LanReplyLater')}</p>
        {reply && <>
          <QrCode strings={strings} label={strings.get('TS:LanReplyCode')} text={reply} empty={strings.get('TS:LanNoCode')}/>
          <CopyRow strings={strings} label={strings.get('TS:LanReplyCodeText')} value={reply}/>
        </>}
      </Plate>
    </>);
};
/** What happens now, beside it. */
export const JoinSteps: React.FC<{ strings: Strings; isScan: boolean; hasReply: boolean }> = ({ strings, isScan, hasReply }) => (<Plate className="shell-pad" title={strings.get('TS:LanJoinNow')}>
    <ol className="room-steps">
      {[isScan ? 'TS:LanJoinStepScan' : 'TS:LanJoinStepPaste', isScan ? 'TS:LanJoinStepReply' : 'TS:LanJoinStepSend', 'TS:LanJoinStepDone'].map((key, i) => <li key={key} className={i === (hasReply ? 1 : 0) ? 'now' : 'done'}><span>{strings.get(key)}</span></li>)}
    </ol>
  </Plate>);
