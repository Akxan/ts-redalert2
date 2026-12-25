import React from 'react';
import { Field, QuestionBox, toParagraphs, type FieldProps, type QuestionButton, type QuestionKind, type QuestionProps } from '@/gui/shell/parts';
import type { Strings } from '../../data/Strings';
export type ButtonConfig = QuestionButton;
export interface BoxOptions {
    className?: string;
    /** Otherwise it follows from the buttons: none is waiting, one is a message, several are a question. */
    kind?: QuestionKind;
    /** What Esc does, if it is not the safe answer. */
    onClose?(): void;
}
export interface ConfirmOptions extends BoxOptions {
    /** Something is lost by it. */
    isDanger?: boolean;
    /** The confirming button is the harmless one of the two: it stands first and is what Esc does. */
    isConfirmSafe?: boolean;
}
const TITLES: Partial<Record<QuestionKind, string>> = { notice: 'TS:DialogNotice', question: 'TS:DialogQuestion', error: 'TS:DialogError' };
const format = (message: React.ReactNode): React.ReactNode => (typeof message === 'string' ? toParagraphs(message) : message);
/** Messages and questions of the whole game, in the menus and in a match. There is one at a time, a new one takes the place of the last. */
export class MessageBoxApi {
    private readonly box = new QuestionBox();
    constructor(private readonly strings: Pick<Strings, 'get'>) { }
    /** The number of the box that is there, to see later whether it still is. */
    get current(): number | undefined {
        return this.box.current;
    }
    /**
     * @param buttons A word for the only button, or several of them, the one that changes nothing at the end. Without any the player has to wait
     * @param callback What the only button does
     */
    show(message: React.ReactNode, buttons?: string | readonly ButtonConfig[], callback?: (() => void) | BoxOptions, options?: BoxOptions): void {
        const { kind: wanted, className, onClose } = options ?? (typeof callback === 'object' ? callback : {});
        const all = typeof buttons === 'string' ? [{ label: buttons, onClick: typeof callback === 'function' ? callback : undefined }] : buttons ?? [];
        const kind = wanted ?? (all.length > 1 ? 'question' : all.length ? 'notice' : 'wait'), title = TITLES[kind];
        this.ask({
            // The safe answer stands first here.
            buttons: all.length > 1 ? [all[all.length - 1], ...all.slice(0, -1)] : all,
            children: format(message), className, kind, onClose, title: title && this.strings.get(title),
        });
    }
    confirm(message: React.ReactNode, confirmLabel: string, cancelLabel: string, { isDanger, isConfirmSafe, ...options }: ConfirmOptions = {}): Promise<boolean> {
        return new Promise((resolve) => {
            const confirm = { label: confirmLabel, danger: isDanger, onClick: () => resolve(true) }, cancel = { label: cancelLabel, onClick: () => resolve(false) };
            this.show(message, isConfirmSafe ? [cancel, confirm] : [confirm, cancel], options);
        });
    }
    alert(message: React.ReactNode, buttonLabel: string): Promise<void> {
        return new Promise((resolve) => this.show(message, buttonLabel, resolve));
    }
    /** @returns What was written, undefined if the player did not want to. It is never empty */
    prompt(promptText: string, submitLabel: string, cancelLabel: string, input: Pick<FieldProps, 'placeholder' | 'maxLength' | 'kind'> & { value?: string } = {}): Promise<string | undefined> {
        return new Promise((resolve) => {
            let { value = '' } = input;
            const describe = (): QuestionProps => ({
                kind: 'input',
                title: this.strings.get('TS:DialogInput'),
                children: (<Field {...input} label={promptText} caption selectAll value={value} onChange={(next) => {
                        value = next;
                        this.box.change(this.closing(describe()));
                    }} onSubmit={submit}/>),
                buttons: [{ label: cancelLabel, onClick: () => resolve(undefined) }, { label: submitLabel, main: true, disabled: !value.trim(), onClick: () => resolve(value) }],
            });
            const submit = (): void => {
                if (value.trim()) {
                    this.destroy();
                    resolve(value);
                }
            };
            this.ask(describe());
        });
    }
    /** Other words in the box that is there. */
    updateText(text: React.ReactNode): void {
        this.box.change({ children: format(text) });
    }
    destroy(): void {
        this.box.close();
    }
    private ask(props: QuestionProps): void {
        this.box.show(this.closing(props));
    }
    /** Every answer takes the question away first. */
    private closing(props: QuestionProps): QuestionProps {
        const buttons = props.buttons.map((button) => ({
            ...button,
            onClick: () => {
                this.destroy();
                button.onClick?.();
            },
        }));
        return { ...props, buttons };
    }
}
