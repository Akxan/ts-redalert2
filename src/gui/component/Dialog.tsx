import React from 'react';
import classNames from 'classnames';
export interface ButtonConfig {
    label: string;
    onClick?: () => void;
}
/** Decides the icon and the colour of the title bar. */
export type DialogKind = 'notice' | 'question' | 'input' | 'error';
export interface DialogProps {
    children?: React.ReactNode;
    className?: string;
    title?: string;
    kind?: DialogKind;
    hidden?: boolean;
    buttons: ButtonConfig[];
    viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    zIndex?: number;
}
/** A key that was pressed for something else must not answer a box that has only just appeared. */
const READING_TIME = 250;
/** Boxes on the screen, the one on top is the last. Only that one gets the keys. */
const openDialogs: Dialog[] = [];
const handleKey = (event: KeyboardEvent): void => openDialogs[openDialogs.length - 1].handleKey(event);
export class Dialog extends React.Component<DialogProps> {
    private readonly box = React.createRef<HTMLDivElement>();
    private openedAt = 0;
    private focusedBefore: Element | null = null;
    componentDidMount(): void {
        if (!this.props.hidden) {
            this.takeKeys();
        }
    }
    componentDidUpdate(previous: DialogProps): void {
        if (Boolean(previous.hidden) !== Boolean(this.props.hidden)) {
            if (this.props.hidden) {
                this.returnKeys();
            }
            else {
                this.takeKeys();
            }
        }
    }
    componentWillUnmount(): void {
        this.returnKeys();
    }
    private takeKeys(): void {
        this.openedAt = performance.now();
        this.focusedBefore = document.activeElement;
        if (openDialogs.push(this) === 1) {
            document.addEventListener('keydown', handleKey, true);
        }
        // Boxes with a text field put the focus there themselves.
        if (!this.box.current?.querySelector('input')) {
            this.getFooterButtons()[0]?.focus({ preventScroll: true });
        }
    }
    private returnKeys(): void {
        const index = openDialogs.indexOf(this);
        if (index < 0) {
            return;
        }
        openDialogs.splice(index, 1);
        if (!openDialogs.length) {
            document.removeEventListener('keydown', handleKey, true);
        }
        if (this.focusedBefore instanceof HTMLElement && this.focusedBefore.isConnected) {
            this.focusedBefore.focus({ preventScroll: true });
        }
    }
    /** Enter is the button that has the focus, at first the first one. Esc is the last one: "cancel", or the only one there is. */
    handleKey(event: KeyboardEvent): void {
        const box = this.box.current;
        const buttons = this.getFooterButtons();
        const isAnswer = event.key === 'Enter' || event.key === 'Escape';
        // While Chinese is typed both keys belong to the list of characters.
        if (!box || event.isComposing || event.keyCode === 229 || !(event.key === 'Tab' || isAnswer && buttons.length)) {
            return;
        }
        event.stopPropagation();
        const isInside = box.contains(document.activeElement);
        if (isAnswer && (event.repeat || performance.now() - this.openedAt < READING_TIME)) {
            event.preventDefault();
        }
        else if (event.key === 'Escape') {
            event.preventDefault();
            buttons[buttons.length - 1].click();
        }
        else if (event.key === 'Enter') {
            if (!isInside) {
                event.preventDefault();
                buttons[0].click();
            }
        }
        else {
            const stops = [...box.querySelectorAll<HTMLElement>('button:not([hidden]), input, textarea, select, a[href]')].filter((stop) => !stop.matches(':disabled'));
            const last = stops.length - 1;
            const index = stops.indexOf(document.activeElement as HTMLElement);
            if (last >= 0 && (index < 0 || index === (event.shiftKey ? 0 : last))) {
                event.preventDefault();
                stops[event.shiftKey ? last : 0].focus();
            }
        }
    }
    private getFooterButtons(): HTMLButtonElement[] {
        return [...this.box.current?.querySelectorAll<HTMLButtonElement>('.message-box-footer button') ?? []];
    }
    render(): React.ReactNode {
        const { hidden, className, title, kind = 'notice', children, buttons } = this.props;
        if (hidden) {
            return null;
        }
        return (<div className={`message-box-overlay message-box-overlay-${kind}`} style={this.getWrapperStyle()}>
          <div ref={this.box} className={classNames('message-box', `message-box-${kind}`, className)} role="dialog" aria-label={title}>
            {title && <div className="message-box-title">{title}</div>}
            <div className="message-box-content">{React.Children.toArray(children)}</div>
            {buttons.length > 0 && (<div className="message-box-footer">
                {buttons.map((button, index) => (<button key={index} className="dialog-button" onClick={button.onClick}>{button.label}</button>))}
              </div>)}
          </div>
        </div>);
    }
    private getWrapperStyle(): React.CSSProperties {
        const viewport = this.props.viewport;
        return {
            position: 'absolute',
            top: viewport.y,
            left: viewport.x,
            width: viewport.width,
            height: viewport.height,
            zIndex: this.props.zIndex
        };
    }
}
