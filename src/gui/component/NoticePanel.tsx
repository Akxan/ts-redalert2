import React from 'react';
import { Plate } from '../shell/parts';
interface NoticePanelProps {
    title: string;
    text: string;
}
/** Stands where a page has nothing to show. */
export const NoticePanel: React.FC<NoticePanelProps> = ({ title, text }) => (<Plate title={title} className="th-message">
      <p>{text}</p>
    </Plate>);
