import React from 'react';
import classNames from 'classnames';
import { availability, type Available } from './available';
import { Icon } from './Icon';
import type { IconName } from './icons';
interface Pressable extends Available {
    onClick(): void;
    className?: string;
    /** Has the focus as soon as it is there. */
    autoFocus?: boolean;
    /** `submit` sends the form around it. */
    type?: 'button' | 'submit';
}
/** Nothing happens while it is not available; the click is only heard. */
const press = ({ disabled }: Available, onClick: () => void) => (event: React.MouseEvent): void => {
    if (disabled) {
        event.preventDefault();
    }
    else {
        onClick();
    }
};
/** Rough width of words in letters of their own height. The style sheet makes them smaller with it where they would not fit. */
export function measureWords(text: string): number {
    return [...text].reduce((sum, letter) => sum + (letter > '\u2e7f' ? 1.06 : 0.56), 0);
}
export interface PrimaryButtonProps extends Pressable {
    label: string;
}
/** The amber button at the foot of the right column. At most one on a page. */
export const PrimaryButton: React.FC<PrimaryButtonProps> = ({ label, onClick, className, autoFocus, type = 'button', ...state }) => (<button type={type} className={classNames('th-primary', className)} style={{ '--words': measureWords(label).toFixed(1) } as React.CSSProperties} autoFocus={autoFocus} onClick={press(state, onClick)} data-part-sound="press" {...availability(state, label)}>
    <span>{label}</span>
    <Icon name="next"/>
  </button>);
export interface ButtonProps extends Pressable {
    label: string;
    icon?: IconName;
    /** Stays pressed: something is switched on. */
    pressed?: boolean;
    /** Something is lost by it. */
    danger?: boolean;
    /** As high as the amber button it stands beside. */
    tall?: boolean;
}
export const Button: React.FC<ButtonProps> = ({ label, icon, pressed, danger, tall, onClick, className, autoFocus, type = 'button', ...state }) => (<button type={type} className={classNames('th-button', { danger, tall }, className)} autoFocus={autoFocus} aria-pressed={pressed} onClick={press(state, onClick)} data-part-sound="press" {...availability(state, label)}>
    {icon && <Icon name={icon}/>}
    <span>{label}</span>
  </button>);
export interface IconButtonProps extends Pressable {
    icon: IconName;
    /** For those who cannot see the picture, and for the foot of the page. */
    label: string;
    pressed?: boolean;
}
export const IconButton: React.FC<IconButtonProps> = ({ icon, label, pressed, onClick, className, autoFocus, type = 'button', ...state }) => (<button type={type} className={classNames('th-button', 'th-square', className)} autoFocus={autoFocus} aria-label={label} aria-pressed={pressed} onClick={press(state, onClick)} data-part-sound="press" {...availability({ ...state, hint: state.hint ?? label }, label)}>
    <Icon name={icon}/>
  </button>);
