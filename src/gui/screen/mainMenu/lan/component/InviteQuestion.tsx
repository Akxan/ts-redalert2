import React from 'react';
import { CopyRow } from '@/gui/screen/mainMenu/room/CopyRow';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { Button, Question } from '@/gui/shell/parts';
import type { CodeReading } from '../CodeReading';
import { CodeReader } from './CodeReader';
import { QrCode } from './QrCode';
export interface InviteQuestionProps {
    strings: Strings;
    /** The invitation as a text, empty as long as there is none. */
    code: string;
    isBusy: boolean;
    reading: CodeReading;
    onRenew(): void;
    onClose(): void;
}
/** Lets one more player into the room: he reads my code, then I read his. */
export const InviteQuestion: React.FC<InviteQuestionProps> = ({ strings, code, isBusy, reading, onRenew, onClose }) => {
    const { way, isCameraOn, text } = reading.state, isScan = way === 'scan';
    return (<Question kind="input" title={strings.get('TS:LanInvite')} width={54} className="lan-invite" onClose={onClose} buttons={[
            { label: strings.get('TS:Close'), onClick: onClose },
            isScan ? { label: strings.get(isCameraOn ? 'TS:LanCameraStop' : 'TS:LanCameraOn'), main: true, onClick: reading.turnCamera }
                : { label: strings.get('TS:LanImport'), main: true, disabled: !text.trim(), why: undefined, onClick: () => void reading.read(text) },
        ]}>
      <div className="lan-two">
        <section>
          <h3><b>1</b>{strings.get('TS:LanInviteCode')}</h3>
          <p>{strings.get('TS:LanInviteCodeDesc')}</p>
          <QrCode strings={strings} label={strings.get('TS:LanInviteCode')} text={code} empty={strings.get('TS:LanNoCode')}/>
          <CopyRow strings={strings} label={strings.get('TS:LanInviteCodeText')} value={code}/>
          <div className="lan-buttons"><Button icon="fresh" label={strings.get('TS:LanNewCode')} disabled={isBusy} onClick={onRenew}/></div>
        </section>
        <section>
          <h3><b>2</b>{strings.get('TS:LanReply')}</h3>
          <p>{strings.get(isScan ? 'TS:LanReplyDesc' : 'TS:LanTextHint')}</p>
          <CodeReader strings={strings} reading={reading} label={strings.get('TS:LanReplyCodeText')} placeholder={strings.get('TS:LanPasteReply')}>
            <Button icon={isScan ? 'edit' : 'eye'} label={strings.get(isScan ? 'TS:LanTextShow' : 'TS:LanUseScan')} onClick={reading.switchWay}/>
          </CodeReader>
        </section>
      </div>
    </Question>);
};
