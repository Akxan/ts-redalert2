import type { Rect } from './placeList';
/** The menus before a match, as long as they are open. */
let menu: HTMLElement | undefined;
let over: HTMLElement | undefined;
let notices: HTMLElement | undefined;
/** Everything the game shows hangs in it. */
export function rootElement(): HTMLElement {
    return document.getElementById('ra2web-root') ?? document.body;
}
/** Place of an element in the pixels of another one, which can be made smaller as a whole. */
export function placeIn(frame: HTMLElement, element: Element): Rect {
    const outer = frame.getBoundingClientRect(), scale = outer.width / frame.offsetWidth || 1, rect = element.getBoundingClientRect();
    return { left: (rect.left - outer.left) / scale, top: (rect.top - outer.top) / scale, width: rect.width / scale, height: rect.height / scale };
}
/** Where the list of a select hangs: in the question or the menu its button stands in, so that it goes with it. Nothing can cut it off there. */
export function listPlace(button: Element | null): HTMLElement {
    return button?.closest<HTMLElement>('.th-shade') ?? (menu && button && menu.contains(button) ? menu : rootElement());
}
/** Questions and notices lie in this element, over everything else. They outlive the page they come from. */
export function overElement(): HTMLElement {
    const root = rootElement();
    if (over?.parentElement !== root) {
        over = document.createElement('div');
        over.className = 'th-over';
        root.append(over);
        fitOver();
    }
    return over!;
}
/** Short messages from everywhere stand below each other in it, so that none covers another one. */
export function noticeElement(): HTMLElement {
    const over = overElement();
    if (notices?.parentElement !== over) {
        notices = document.createElement('div');
        notices.className = 'th-notices';
        notices.setAttribute('role', 'status');
        over.prepend(notices);
    }
    return notices!;
}
export function setMenu(element?: HTMLElement): void {
    menu = element;
}
/** The size letters are measured by: the menus fill the window, a match can have a smaller resolution. */
export function pageSize(): { width: number; height: number } {
    const root = document.getElementById('ra2web-root');
    return !menu && root?.offsetWidth ? { width: root.offsetWidth, height: root.offsetHeight } : { width: window.innerWidth, height: window.innerHeight };
}
/** Lays the questions over the whole page: the window while the menus are open, otherwise the picture of the match. */
export function fitOver(): void {
    if (over) {
        const root = rootElement(), frame = root.getBoundingClientRect(), scale = frame.width / root.offsetWidth || 1;
        // The display of a match has its buttons at the foot.
        over.classList.toggle('in-match', !menu);
        Object.assign(over.style, menu
            ? { left: `${-frame.left / scale}px`, top: `${-frame.top / scale}px`, width: `${window.innerWidth}px`, height: `${window.innerHeight}px`, transform: scale === 1 ? '' : `scale(${1 / scale})` }
            : { left: '', top: '', width: '', height: '', transform: '' });
    }
}
