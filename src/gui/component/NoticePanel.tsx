import React from 'react';
interface NoticePanelProps {
    title: string;
    text: string;
}
export const NoticePanel: React.FC<NoticePanelProps> = ({ title, text }) => (<div className="fc-plate notice-panel">
      <div className="fc-titlebar">{title}</div>
      <p>{text}</p>
    </div>);
