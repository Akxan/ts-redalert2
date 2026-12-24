import React from 'react';
import classNames from 'classnames';
interface OptionProps {
    selected?: boolean;
    disabled?: boolean;
    value?: string | number;
    label: string;
    style?: React.CSSProperties;
    labelStyle?: React.CSSProperties;
    className?: string;
    tooltip?: string;
    /** Something to do instead of a value: the field keeps the one it has. */
    isAction?: boolean;
    onClick?: () => void;
}
export const Option: React.FC<OptionProps> = ({ selected, disabled, value, label, style, labelStyle, className, tooltip, isAction, onClick, }) => (<div className={classNames('option', { selected, disabled, action: isAction }, className)} style={style} onClick={disabled ? undefined : onClick} data-r-tooltip={tooltip}>
    <div style={labelStyle}>{label}</div>
  </div>);
