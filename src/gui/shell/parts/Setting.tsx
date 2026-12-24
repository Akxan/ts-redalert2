import React from 'react';
import classNames from 'classnames';
import type { Available } from './available';
import { Lamp } from './Lamp';
export interface SettingProps extends Pick<Available, 'hint'> {
    label: string;
    /** `Select`, `Slider` with `inline`, `Lamp` with `hideLabel` or a button. */
    children: React.ReactNode;
    className?: string;
}
/** A line of the options: words at the left, one of the parts at the right. All of the line switches a lamp. */
export const Setting: React.FC<SettingProps> = ({ label, hint, children, className }) => {
    const isSwitch = React.isValidElement(children) && children.type === Lamp;
    return (<div className={classNames('th-setting', { switch: isSwitch }, className)} data-r-tooltip={hint} data-r-title={label} onClick={(event) => {
            const lamp = isSwitch ? event.currentTarget.querySelector<HTMLElement>('.th-lamp') : null;
            if (lamp && event.currentTarget.contains(event.target as Node) && !lamp.contains(event.target as Node)) {
                lamp.click();
            }
        }}>
      <span>{label}</span>
      {children}
    </div>);
};
