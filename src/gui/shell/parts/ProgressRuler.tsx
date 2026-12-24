import React from 'react';
import classNames from 'classnames';
export interface ProgressRulerProps {
    label: string;
    /** 0 to 1. Without it nobody knows how long it takes. */
    share?: number;
    /** At the right end: percent, megabytes. */
    text?: string;
    /** Without numbers and lines, for rows. */
    small?: boolean;
    className?: string;
}
/** The ruler of the foot as a bar for progress. */
export const ProgressRuler: React.FC<ProgressRulerProps> = ({ label, share, text, small, className }) => (<div className={classNames('th-progress', { small, busy: share === undefined }, className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={share === undefined ? undefined : Math.round(share * 100)} style={{ '--at': Math.max(0, Math.min(1, share ?? 0)) } as React.CSSProperties}>
    <i/>
    {text !== undefined && <span>{text}</span>}
  </div>);
