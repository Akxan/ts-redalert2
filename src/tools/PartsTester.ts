import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Strings } from '@/data/Strings';
import { PartsPage } from './parts/PartsPage';
/** Page `#/tests/parts`: every part of the menus in every state. Needs no files of the game. */
export class PartsTester {
    private static root?: Root;
    private static element?: HTMLElement;
    static main(rootElement: HTMLElement, strings: Strings, sheet?: string): void {
        const element = document.createElement('div');
        element.style.cssText = 'position:absolute;inset:0';
        rootElement.append(element);
        this.element = element;
        this.root = createRoot(element);
        this.root.render(createElement(PartsPage, { locale: strings.locale, first: sheet }));
    }
    static destroy(): void {
        this.root?.unmount();
        this.element?.remove();
        this.root = this.element = undefined;
    }
}
