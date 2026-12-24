import { getSliderFill } from '@/gui/component/sliderFill';
export type Text = (key: string) => string;
type Children = (Node | string)[];
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Children): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.className = className;
    node.append(...children);
    return node;
}
/** A key of the theme. */
export function key(label: string, onClick: () => void, className = ''): HTMLButtonElement {
    const node = element('button', `fc-key ${className}`.trim(), label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
}
export function press(node: HTMLElement, isPressed: boolean): void {
    node.setAttribute('aria-pressed', String(isPressed));
}
/** One of several: the one in force stays down. */
export function choice<T>(entries: readonly (readonly [label: string, value: T])[], current: T, onPick: (value: T) => void): HTMLButtonElement[] {
    const nodes = entries.map(([label, value]) => key(label, () => {
        nodes.forEach((node, i) => press(node, entries[i][1] === value));
        onPick(value);
    }));
    nodes.forEach((node, i) => press(node, entries[i][1] === current));
    return nodes;
}
/** From 0 to 1. */
export interface Slider {
    readonly element: HTMLInputElement;
    set(value: number): void;
}
export function slider(label: string, onChange: (value: number) => void): Slider {
    const input = element('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.setAttribute('aria-label', label);
    const show = () => input.style.setProperty('--fc-fill', String(getSliderFill(Number(input.value), input.min, input.max)));
    input.value = '0';
    show();
    input.addEventListener('input', () => {
        show();
        onChange(Number(input.value) / 100);
    });
    // After the mouse the arrow keys belong to the exhibits again.
    input.addEventListener('pointerup', () => input.blur());
    return {
        element: input,
        set: (value) => {
            input.value = String(Math.round(value * 100));
            show();
        },
    };
}
