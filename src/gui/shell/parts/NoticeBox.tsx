import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Notice, type NoticeProps } from './Notice';
/** Messages that are said by a call and not by a page. */
export class NoticeBox {
    private root?: Root;
    /** All that shall be read now, instead of the last ones. */
    show(messages: NoticeProps['messages']): void {
        if (messages.length) {
            // They hang elsewhere, the element is only there because React wants one.
            this.root ??= createRoot(document.createElement('div'));
            this.root.render(<Notice messages={messages}/>);
        }
        else {
            this.root?.unmount();
            this.root = undefined;
        }
    }
}
