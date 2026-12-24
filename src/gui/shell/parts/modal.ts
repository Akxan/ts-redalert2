import { isForInputMethod } from '@/gui/component/inputMethod';
import { rootElement } from './rootElement';
import { playPartSound } from './sounds';
const FOCUSABLE = 'button:not([tabindex="-1"]), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]';
interface Held {
    readonly shade: HTMLElement;
    /** What had the focus before the question came. It gets it back. */
    from: Element | null;
    /** What Esc does. */
    close(): void;
}
/** Questions that are there, the topmost one last. */
const stack: Held[] = [];
/** What cannot be reached because of them. */
const shut = new Set<Element>();
const top = (): Held | undefined => stack[stack.length - 1];
/** Lists of a select lie over the question they belong to and take the keys themselves. */
const isInList = (target: EventTarget | null): boolean => target instanceof Element && !!target.closest('.th-options, .select-layer');
const reachable = (box: HTMLElement): HTMLElement[] => [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.getClientRects().length > 0);
/**
 * Number of the thing that gets the focus next. Tab goes round, the arrows stop at the ends.
 * @param at -1 if the focus is nowhere in the question
 */
export function nextInside(key: string, isBackwards: boolean, at: number, count: number): number | undefined {
    if (!count) {
        return undefined;
    }
    if (key === 'Tab') {
        return at < 0 ? (isBackwards ? count - 1 : 0) : (at + (isBackwards ? -1 : 1) + count) % count;
    }
    const step = ({ ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 } as Partial<Record<string, number>>)[key];
    return step === undefined ? undefined : at < 0 ? 0 : Math.min(count - 1, Math.max(0, at + step));
}
/** The arrows move the cursor in a text; up and down lead out of a field with one line. */
function needsKey(element: Element | null, key: string): boolean {
    return element instanceof HTMLTextAreaElement && key !== 'Tab' || element instanceof HTMLInputElement && (key === 'ArrowLeft' || key === 'ArrowRight');
}
/** What a key does while a question is there. */
export function answerKey(event: KeyboardEvent, box: HTMLElement, close: () => void): void {
    if (event.defaultPrevented || isForInputMethod(event)) {
        return;
    }
    if (event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) {
            close();
        }
        return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || needsKey(document.activeElement, event.key)) {
        return;
    }
    const all = reachable(box), next = nextInside(event.key, event.shiftKey, all.indexOf(document.activeElement as HTMLElement), all.length);
    if (next !== undefined) {
        event.preventDefault();
        all[next] !== document.activeElement && playPartSound('hover');
        all[next].focus();
    }
}
/** Nothing behind the topmost question can be reached, neither the page nor the battle. */
function shutOut(): void {
    const wanted = new Set<Element>(), root = rootElement();
    for (let element = top()?.shade; element && element !== root && element.parentElement; element = element.parentElement) {
        for (const other of element.parentElement.children) {
            // While the battle holds the mouse, its canvas has to go on hearing of it.
            if (other !== element && !(document.pointerLockElement && other.contains(document.pointerLockElement))) {
                wanted.add(other);
            }
        }
    }
    for (const element of shut) {
        if (!wanted.has(element)) {
            element.removeAttribute('inert');
            shut.delete(element);
        }
    }
    for (const element of wanted) {
        if (!element.hasAttribute('inert')) {
            element.setAttribute('inert', '');
            shut.add(element);
        }
    }
}
/** What one most likely wants in a question: to write, otherwise the safe answer. */
export function focusFirst(shade: HTMLElement): void {
    const first = shade.querySelector<HTMLElement>('.th-input:not([readonly])') ?? shade.querySelector<HTMLElement>('.th-answers button:not([aria-disabled])') ?? shade.querySelector<HTMLElement>('[role=dialog]');
    first?.focus({ preventScroll: true });
}
/** Keys that arrive elsewhere, because nothing has the focus or somebody took it away. */
function handleKey(event: KeyboardEvent): void {
    const held = top();
    if (held && !held.shade.contains(event.target as Node) && !isInList(event.target)) {
        event.stopPropagation();
        if (event.type === 'keydown') {
            answerKey(event, held.shade, held.close);
        }
    }
}
/** Nobody else has asked for the focus in the meantime. */
const isFree = (shade: HTMLElement): boolean => !document.activeElement || document.activeElement === document.body || shade.contains(document.activeElement);
/** Keeps keyboard and pointer in a question until it is let go. */
export function holdFocus(shade: HTMLElement, from: Element | null, close: () => void): () => void {
    const held: Held = { shade, from, close };
    if (!stack.length) {
        window.addEventListener('keydown', handleKey, true);
        window.addEventListener('keyup', handleKey, true);
    }
    stack.push(held);
    shutOut();
    return () => {
        const at = stack.indexOf(held), above = stack[at + 1];
        stack.splice(at, 1);
        shutOut();
        if (!stack.length) {
            window.removeEventListener('keydown', handleKey, true);
            window.removeEventListener('keyup', handleKey, true);
        }
        if (above) {
            // Another question has come over this one: it gives the focus back in its place.
            above.from = shade.contains(above.from) ? held.from : above.from;
        }
        else if (held.from instanceof HTMLElement && held.from.isConnected && held.from !== document.body && isFree(shade)) {
            held.from.focus({ preventScroll: true });
        }
    };
}
