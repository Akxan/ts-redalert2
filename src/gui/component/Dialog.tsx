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
export class Dialog extends React.Component<DialogProps> {
    render(): React.ReactNode {
        const { hidden, className, title, kind = 'notice', children, buttons } = this.props;
        if (hidden) {
            return null;
        }
        return (<div className={`message-box-overlay message-box-overlay-${kind}`} style={this.getWrapperStyle()}>
          <div className={classNames('message-box', `message-box-${kind}`, className)} role="dialog" aria-label={title}>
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
