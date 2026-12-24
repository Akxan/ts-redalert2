import { getSliderFill } from '@/gui/component/sliderFill';
import { TestToolSupport } from '@/tools/TestToolSupport';

export interface ToolOption<T> {
    value: T;
    label: string;
    testId: string;
    disabled?: boolean;
}

export interface ToolSelectOption {
    value: string;
    label?: string;
    disabled?: boolean;
}

interface CheckState {
    checked?: boolean;
    disabled?: boolean;
}

interface RangeState {
    min: number;
    max: number;
    value?: number;
    disabled?: boolean;
}

/** Moves the thumb of a slider and the lit part of its groove. */
export function setRangeValue(input: HTMLInputElement, value: number): void {
    input.value = String(value);
    input.style.setProperty('--fc-fill', String(getSliderFill(value, input.min, input.max)));
}

function createHeading(titleKey: string, count?: number): HTMLElement {
    const heading = document.createElement('div');
    heading.className = 'fc-heading';
    heading.textContent = TestToolSupport.text(titleKey);
    if (count !== undefined) {
        const badge = document.createElement('span');
        badge.className = 'tool-count';
        badge.textContent = String(count);
        heading.append(badge);
    }
    return heading;
}

/** Controls beside the stage of a tester page: rows of a label and its control. Labels and titles are text keys. */
export class ToolPanel {
    readonly element: HTMLDivElement = document.createElement('div');

    constructor(titleKey: string, testId: string) {
        this.element.className = 'fc-card tool-panel tool-panel-left';
        this.element.dataset.testid = testId;
        this.element.append(createHeading(titleKey));
    }

    /** The control stands at the right end of the line, or below the label when it needs the full width. */
    addRow(labelKey: string, control: HTMLElement, wide: boolean = false): void {
        const row = document.createElement(wide ? 'div' : 'label');
        row.className = wide ? 'tool-row tool-row-wide' : 'tool-row';
        const label = document.createElement('span');
        label.className = 'tool-label';
        label.textContent = TestToolSupport.text(labelKey);
        row.append(label, control);
        this.element.append(row);
    }

    addSelect(labelKey: string, testId: string, options: ToolSelectOption[], selected: string | undefined, onChange?: (value: string) => void): HTMLSelectElement {
        const select = document.createElement('select');
        select.dataset.testid = testId;
        select.disabled = options.length < 2;
        options.forEach(({ value, label, disabled }) => {
            const option = new Option(label ?? value, value, false, value === selected);
            option.disabled = !!disabled;
            select.add(option);
        });
        select.addEventListener('change', () => onChange?.(select.value));
        this.addRow(labelKey, select);
        return select;
    }

    addCheck(labelKey: string, testId: string, onChange: (checked: boolean) => void, state: CheckState = {}): HTMLInputElement {
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.testid = testId;
        input.checked = !!state.checked;
        input.disabled = !!state.disabled;
        input.addEventListener('change', () => onChange(input.checked));
        this.addRow(labelKey, input);
        return input;
    }

    addRange(labelKey: string, testId: string, state: RangeState, onInput: (value: number) => void): HTMLInputElement {
        const input = document.createElement('input');
        input.type = 'range';
        input.dataset.testid = testId;
        input.min = String(state.min);
        input.max = String(state.max);
        input.disabled = !!state.disabled;
        setRangeValue(input, state.value ?? 0);
        input.addEventListener('input', () => {
            setRangeValue(input, Number(input.value));
            onInput(Number(input.value));
        });
        this.addRow(labelKey, input);
        return input;
    }

    /** One of a few states: keys side by side, the one in force stays down. */
    addChoice<T>(labelKey: string, options: ToolOption<T>[], selected: T | undefined, onSelect: (value: T) => void, wide: boolean = true): void {
        const group = document.createElement('div');
        group.className = 'tool-choice';
        options.forEach((option) => {
            const button = createToolButton(option.label, option.testId, () => {
                group.querySelectorAll('button').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
                onSelect(option.value);
            });
            button.disabled = !!option.disabled;
            button.setAttribute('aria-pressed', String(option.value === selected));
            group.append(button);
        });
        this.addRow(labelKey, group, wide);
    }

    addButton(labelKey: string, testId: string, onClick: () => void, destructive: boolean = false): HTMLButtonElement {
        const button = createToolButton(labelKey, testId, onClick);
        if (destructive) {
            button.dataset.uiSide = 'soviet';
        }
        this.element.append(button);
        return button;
    }
}

/** All objects a tester page can show. The entry on stage is marked. */
export class ToolList {
    readonly element: HTMLDivElement = document.createElement('div');
    private readonly entries = new Map<string, HTMLAnchorElement>();

    constructor(titleKey: string, names: string[], dataName: string, onSelect: (name: string) => void) {
        this.element.className = 'fc-card tool-panel tool-panel-right';
        const list = document.createElement('div');
        list.className = 'list tool-list';
        names.forEach((name) => {
            const link = document.createElement('a');
            link.className = 'list-item';
            link.dataset[dataName] = name;
            link.textContent = name;
            link.setAttribute('href', 'javascript:;');
            link.addEventListener('click', () => onSelect(name));
            this.entries.set(name, link);
            list.append(link);
        });
        this.element.append(createHeading(titleKey, names.length), list);
    }

    mark(name: string | undefined): void {
        this.entries.forEach((link, entry) => link.classList.toggle('selected', entry === name));
    }
}

/** A titled block of names and values. Only values that changed are written, so it may be refreshed with every tick. */
export class ToolStats {
    readonly element: HTMLDivElement = document.createElement('div');
    private readonly values: HTMLElement[];

    constructor(titleKey: string, names: string[]) {
        this.element.className = 'fc-card tool-stats';
        this.element.append(createHeading(titleKey));
        this.values = names.map((name) => {
            const row = document.createElement('div');
            row.className = 'tool-row';
            const label = document.createElement('span');
            label.className = 'tool-label';
            label.textContent = TestToolSupport.text(name);
            const value = document.createElement('b');
            value.className = 'tool-value';
            row.append(label, value);
            this.element.append(row);
            return value;
        });
    }

    show(...values: Array<string | number>): void {
        values.forEach((value, index) => setText(this.values[index]!, String(value)));
    }
}

export function setText(element: HTMLElement, text: string): void {
    if (element.textContent !== text) {
        element.textContent = text;
    }
}

export function createToolButton(labelKey: string, testId: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fc-key';
    button.dataset.testid = testId;
    button.textContent = TestToolSupport.text(labelKey);
    button.addEventListener('click', onClick);
    return button;
}
