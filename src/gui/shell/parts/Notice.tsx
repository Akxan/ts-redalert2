import React from 'react';
import { createPortal } from 'react-dom';
import { noticeElement } from './rootElement';
export interface NoticeMessage {
    id: number | string;
    text: string;
}
export interface NoticeProps {
    /** The newest one last. Words alone stay the same message as long as they stand in the same place. */
    messages: readonly (string | NoticeMessage)[];
}
/** Milliseconds a message stays: 2.2 s, longer for those that take longer to read. */
export function noticeTime(text: string): number {
    const signs = [...text].reduce((sum, letter) => sum + (letter > '\u2e7f' ? 2 : 1), 0);
    return Math.min(9000, 2200 + Math.max(0, signs - 30) * 55);
}
/** Short messages above the foot of the page, in a match below its upper edge. They take nothing away from the pointer. */
export const Notice: React.FC<NoticeProps> = ({ messages }) => createPortal(messages.map((message, i) => (typeof message === 'string' ? <p key={i}>{message}</p> : <p key={message.id}>{message.text}</p>)), noticeElement());
