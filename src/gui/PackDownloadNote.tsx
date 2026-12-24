import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PrefetchProgress } from './screen/mainMenu/component/PrefetchProgress';
/** Line at the lower edge of the menus: how much of the background download has arrived. */
export class PackDownloadNote {
    private readonly element = document.createElement('div');
    private readonly root: Root;
    constructor(parent: HTMLElement, private readonly text: string) {
        this.element.className = 'pack-download-note';
        parent.appendChild(this.element);
        this.root = createRoot(this.element);
    }
    show(progress: number): void {
        this.root.render(<PrefetchProgress progress={progress * 100} statusText={this.text}/>);
        this.element.hidden = false;
    }
    hide(): void {
        this.element.hidden = true;
    }
    dispose(): void {
        this.root.unmount();
        this.element.remove();
    }
}
