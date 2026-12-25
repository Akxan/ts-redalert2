import React from 'react';
import { CopyRow } from '@/gui/screen/mainMenu/room/CopyRow';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { Question } from '@/gui/shell/parts';
import { showRoomCode } from '@/network/lan/roomCode';
export interface InviteQuestionProps {
    strings: Strings;
    code: string;
    /** Where the others open the game. */
    page: string;
    /** Others can come in by the code. */
    isOpen: boolean;
    onClose(): void;
}
/** What one tells the others so that they come into the room. */
export const InviteQuestion: React.FC<InviteQuestionProps> = ({ strings, code, page, isOpen, onClose }) => (<Question kind="input" title={strings.get('TS:LanInvite')} width={34}
  className="lan-invite" onClose={onClose} buttons={[{ label: strings.get('GUI:Ok'), main: true, onClick: onClose }]}>
    <CopyRow strings={strings} caption label={strings.get('TS:LanInvitePage')} value={page}/>
    <CopyRow strings={strings} caption large label={strings.get('TS:LanInviteCode')} value={showRoomCode(code)}/>
    <p className={isOpen ? undefined : 'lan-fault'} role="status">{strings.get(isOpen ? 'TS:LanInviteOpen' : 'TS:LanInviteShut')}</p>
  </Question>);
