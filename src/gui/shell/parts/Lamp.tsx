import React from 'react';
import classNames from 'classnames';
import { availability, type Available } from './available';
import { Icon } from './Icon';
export interface LampProps extends Available {
    label: string;
    on: boolean;
    onChange(on: boolean): void;
    /** The words stand elsewhere, as in the rows of the options. */
    hideLabel?: boolean;
    className?: string;
}
/** A switch: a square lamp. The words belong to it, all of it can be pressed. */
export const Lamp: React.FC<LampProps> = ({ label, on, onChange, hideLabel, className, ...state }) => (<button type="button" role="checkbox" className={classNames('th-lamp', { bare: hideLabel }, className)} aria-checked={on} aria-label={label} onClick={() => !state.disabled && onChange(!on)} data-part-sound="switch" {...availability(state, label)}>
    <i><Icon name="check"/></i>
    {!hideLabel && <span>{label}</span>}
  </button>);
