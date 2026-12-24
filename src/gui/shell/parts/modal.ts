import { isForInputMethod } from '@/gui/component/inputMethod';
import { rootElement } from './rootElement';
import { playPartSound } from './sounds';
const FOCUSABLE = 'button:not([tabindex="-1"]), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]';
/** Questions that are there, the topmost one last. */
const stack: HTMLElement[] = [];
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
/**
 * Keeps keyboard and pointer in a question: nothing behind it can be reached until it is gone, neither the page nor the battle.
 * @param from What had the focus before. It gets it back
 * @param close What Esc does
 * @returns Ends it
 */
export function holdFocus(shade: HTMLElement, from: Element | null, close: () => void): () => void {
    const shut: Element[] = [];
    for (let element: HTMLElement = shade, root = rootElement(); element !== root && element.parentElement; element = element.parentElement) {
        for (const other of element.parentElement.children) {
            // While the battle holds the mouse, its canvas has to go on hearing of it.
            if (other !== element && !other.hasAttribute('inert') && !(document.pointerLockElement && other.contains(document.pointerLockElement))) {
                other.setAttribute('inert', '');
                shut.push(other);
            }
        }
    }
    const handleKey = (event: KeyboardEvent): void => {
        if (stack[stack.length - 1] === shade && !shade.contains(event.target as Node) && !isInList(event.target)) {
            event.stopPropagation();
            if (event.type === 'keydown') {
                answerKey(event, shade, close);
            }
        }
    };
    stack.push(shade);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('keyup', handleKey, true);
    if (!shade.contains(document.activeElement)) {
        (shade.querySelector<HTMLElement>('.th-input:not([readonly])') ?? shade.querySelector<HTMLElement>('.th-answers button:not([aria-disabled])') ?? shade.querySelector<HTMLElement>('[role=dialog]'))?.focus({ preventScroll: true });
    }
    return () => {
        stack.splice(stack.indexOf(shade), 1);
        window.removeEventListener('keydown', handleKey, true);
        window.removeEventListener('keyup', handleKey, true);
        shut.forEach((element) => element.removeAttribute('inert'));
        if (from instanceof HTMLElement && from.isConnected && from !== document.body) {
            from.focus({ preventScroll: true });
        }
    };
}
