import React, { useEffect, useState } from 'react';
import { CopyRow } from '@/gui/screen/mainMenu/room/CopyRow';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { Button, Field, Question, type FieldProps } from '@/gui/shell/parts';
import { MAX_NAME_LENGTH, MAX_TITLE_LENGTH } from '@/network/online/gameOptions';
import { MAX_PASSWORD_LENGTH, type OnlineErrorCode } from '@/network/online/protocol';
import { readRoomId } from '../roomLink';
/** What the player has filled in so far; it survives the way to the map selection and back. */
export interface RoomDraft {
    title: string;
    password: string;
}
export type OnlineQuestion =
    | { kind: 'name' }
    | { kind: 'create'; draft: RoomDraft; mapLabel: string }
    | { kind: 'code' }
    | { kind: 'password'; roomId: string; roomName: string; isWrong: boolean }
    | { kind: 'invite'; link: string; roomId: string; isLocked: boolean };
interface EntryQuestionProps {
    strings: Strings;
    title: string;
    /** Above the field. */
    text?: string;
    /** Below it. */
    hint?: string;
    field: Pick<FieldProps, 'label' | 'maxLength' | 'kind' | 'error' | 'large' | 'icon'>;
    start?: string;
    submit: string;
    cancel?: string;
    /** @returns Nothing if it cannot be used */
    read?(text: string): string | undefined;
    onSubmit(value: string): void;
    onClose(): void;
}
/** One field that is asked for. Enter sends it. */
const EntryQuestion: React.FC<EntryQuestionProps> = ({ strings, title, text, hint, field, start = '', submit, cancel = 'GUI:Cancel', read = (typed) => typed.trim() || undefined, onSubmit, onClose }) => {
    const [typed, setTyped] = useState(start), value = read(typed), send = (): void => {
        if (value !== undefined) {
            onSubmit(value);
        }
    };
    return (<Question kind="input" title={title} onClose={onClose} buttons={[{ label: strings.get(cancel), onClick: onClose }, { label: strings.get(submit), main: true, disabled: value === undefined, onClick: send }]}>
      {text && <p>{text}</p>}
      <Field autoFocus selectAll {...field} caption={!text} value={typed} onChange={setTyped} onSubmit={send}/>
      {hint && <p className="online-hint">{hint}</p>}
    </Question>);
};
export interface OnlineQuestionsProps {
    strings: Strings;
    question: OnlineQuestion;
    name: string;
    onRename(name: string): void;
    onJoin(roomId: string, password?: string): void;
    onDraft(draft: RoomDraft): void;
    onChangeMap(): void;
    onCreate(): void;
    onClose(): void;
}
/** Everything online play asks for, one after the other over its pages. */
export const OnlineQuestions: React.FC<OnlineQuestionsProps> = ({ strings, question, name, onRename, onJoin, onDraft, onChangeMap, onCreate, onClose }) => {
    switch (question.kind) {
        case 'name': {
            // Whoever closes it keeps the name he has, and is not asked again.
            const answer = (text: string): void => {
                onRename(text);
                onClose();
            };
            return <EntryQuestion strings={strings} title={strings.get('TS:OnlineYourName')} hint={strings.get('TS:LanPlayerNameHint')} field={{ label: strings.get('TS:LanPlayerName'), maxLength: MAX_NAME_LENGTH, icon: 'user' }} start={name} submit="GUI:Ok" onSubmit={answer} onClose={() => answer(name)}/>;
        }
        case 'create':
            return <CreateQuestion strings={strings} start={question.draft} mapLabel={question.mapLabel} onDraft={onDraft} onChangeMap={onChangeMap} onCreate={onCreate} onClose={onClose}/>;
        case 'code':
            return <EntryQuestion strings={strings} title={strings.get('TS:OnlineEnterCode')} hint={strings.get('TS:OnlineEnterCodeHint')} field={{ label: strings.get('TS:LanRoomId'), large: true }} submit="TS:OnlineEnter" read={(typed) => readRoomId(typed) || undefined} onSubmit={(roomId) => onJoin(roomId)} onClose={onClose}/>;
        case 'password':
            return <EntryQuestion key={String(question.isWrong)} strings={strings} title={strings.get('TS:LanJoin')} text={strings.get('TS:OnlineRoomAsksPassword', question.roomName)} field={{ label: strings.get('GUI:Password'), maxLength: MAX_PASSWORD_LENGTH, icon: 'lock', error: question.isWrong ? strings.get('TS:NetError:room-password') : undefined }} submit="TS:OnlineEnter" onSubmit={(password) => onJoin(question.roomId, password)} onClose={onClose}/>;
        case 'invite':
            return (<Question title={strings.get('TS:LanInvite')} buttons={[{ label: strings.get('TS:Close'), onClick: onClose }]} onClose={onClose}>
              <p>{strings.get('TS:OnlineInviteLink')}</p>
              <CopyRow strings={strings} label={strings.get('TS:OnlineInviteLink')} value={question.link}/>
              <p className="online-second">{strings.get('TS:OnlineInviteCode')}</p>
              <CopyRow large strings={strings} label={strings.get('TS:LanRoomId')} value={question.roomId}/>
              {question.isLocked && <p className="online-hint">{strings.get('TS:OnlineInviteLocked')}</p>}
            </Question>);
    }
};
interface CreateQuestionProps extends Pick<OnlineQuestionsProps, 'strings' | 'onDraft' | 'onChangeMap' | 'onCreate' | 'onClose'> {
    start: RoomDraft;
    mapLabel: string;
}
const CreateQuestion: React.FC<CreateQuestionProps> = ({ strings, start, mapLabel, onDraft, onChangeMap, onCreate, onClose }) => {
    // Kept here: a field that gets its text back only with the next picture garbles what an input method writes.
    const [draft, setDraft] = useState(start);
    const change = (part: Partial<RoomDraft>): void => {
        const changed = { ...draft, ...part };
        setDraft(changed);
        onDraft(changed);
    };
    return (<Question kind="input" title={strings.get('TS:LanCreate')} onClose={onClose} buttons={[{ label: strings.get('GUI:Cancel'), onClick: onClose }, { label: strings.get('TS:OnlineCreate'), main: true, onClick: onCreate }]}>
      <div className="online-draft">
        <Field caption autoFocus selectAll label={strings.get('TS:OnlineRoomName')} maxLength={MAX_TITLE_LENGTH} value={draft.title} onChange={(title) => change({ title })} onSubmit={onCreate}/>
        <Field caption icon="lock" label={strings.get('GUI:Password')} placeholder={strings.get('TS:OnlinePasswordOptional')} maxLength={MAX_PASSWORD_LENGTH} value={draft.password} onChange={(password) => change({ password })} onSubmit={onCreate}/>
        <div className="online-map">
          <p><span>{strings.get('GUI:Map')}</span><b>{mapLabel}</b></p>
          <Button icon="search" label={strings.get('TS:LanChangeMap')} hint={strings.get('STT:LanChangeMap')} onClick={onChangeMap}/>
        </div>
      </div>
      <p className="online-hint">{strings.get('TS:OnlineCreateHint')}</p>
    </Question>);
};
/** A line that opens at once needs no words, and a server on the other side of the world has answered after the longer time. */
const QUICK_MS = 500, PATIENCE_MS = 6000;
export interface ConnectingQuestionProps {
    strings: Strings;
    /** The line was there before. */
    isBack: boolean;
    onLeave(): void;
}
/** As long as there is no line: that it is being opened, and after a while that something is wrong. */
export const ConnectingQuestion: React.FC<ConnectingQuestionProps> = ({ strings, isBack, onLeave }) => {
    const [waited, setWaited] = useState(0);
    useEffect(() => {
        const timers = [QUICK_MS, PATIENCE_MS].map((ms) => setTimeout(() => setWaited(ms), ms));
        return () => timers.forEach(clearTimeout);
    }, []);
    return waited ? (<Question kind="wait" title={strings.get('TS:HomeOnline')} buttons={[{ label: strings.get('GUI:MainMenu'), onClick: onLeave }]} onClose={onLeave}>
        <p>{strings.get(waited === PATIENCE_MS ? 'TS:OnlineUnreachable' : isBack ? 'TS:OnlineReconnecting' : 'TS:OnlineConnecting')}</p>
      </Question>) : null;
};
export interface RefusalQuestionProps {
    strings: Strings;
    reason: OnlineErrorCode;
    /** A password was given and is not the right one. */
    isPasswordWrong: boolean;
    onConnect(password?: string): void;
    onReload(): void;
    onLeave(): void;
}
/** The server did not let the player in: why, and what he can do. */
export const RefusalQuestion: React.FC<RefusalQuestionProps> = ({ strings, reason, isPasswordWrong, onConnect, onReload, onLeave }) => {
    if (reason === 'password') {
        return <EntryQuestion strings={strings} title={strings.get('TS:HomeOnline')} text={strings.get('TS:OnlineServerAsksPassword')} field={{ label: strings.get('GUI:Password'), kind: 'password', maxLength: MAX_PASSWORD_LENGTH, icon: 'lock', error: isPasswordWrong ? strings.get('TS:NetError:password') : undefined }} submit="TS:OnlineEnter" cancel="GUI:MainMenu" read={(typed) => typed || undefined} onSubmit={onConnect} onClose={onLeave}/>;
    }
    const isOutdated = reason === 'protocol';
    return (<Question kind="error" title={strings.get('TS:HomeOnline')} onClose={onLeave} buttons={[{ label: strings.get('GUI:MainMenu'), onClick: onLeave }, { label: strings.get(isOutdated ? 'TS:ReloadPage' : 'TS:OnlineTryAgain'), main: true, onClick: () => isOutdated ? onReload() : onConnect() }]}>
      {strings.get(`TS:NetError:${reason}`)}
    </Question>);
};
