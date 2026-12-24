import React from 'react';
import classNames from 'classnames';
export interface ColourChipProps {
    /** Colour of a player. Without one it is still to be drawn by lot. */
    colour?: string;
    dim?: boolean;
    className?: string;
}
export const ColourChip: React.FC<ColourChipProps> = ({ colour, dim, className }) => (<i className={classNames('th-chip', { dim, random: !colour }, className)} style={colour ? { background: colour } : undefined} aria-hidden="true">{colour ? null : '?'}</i>);
