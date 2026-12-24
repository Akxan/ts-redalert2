import React from 'react';
import { createPortal } from 'react-dom';
import { overElement } from './rootElement';
export interface NoticeMessage {
    id: number | string;
    text: string;
}
export interface NoticeProps {
    /** The newest one last. */
    messages: readonly (string | NoticeMessage)[];
    zIndex?: number;
}
/** Milliseconds a message stays: 2.2 s, longer for those that take longer to read. */
export function noticeTime(text: string): number {
    const signs = [...text].reduce((sum, letter) => sum + (letter > '\u2e7f' ? 2 : 1), 0);
    return Math.min(9000, 2200 + Math.max(0, signs - 30) * 55);
}
/** Short messages above the foot of the page. They go by themselves and take nothing away from the pointer. */
export const Notice: React.FC<NoticeProps> = ({ messages, zIndex = 110 }) => createPortal(<div className="th-notices" role="status" style={{ zIndex }}>
    {messages.map((message, i) => (typeof message === 'string' ? <p key={i}>{message}</p> : <p key={message.id}>{message.text}</p>))}
  </div>, overElement());
