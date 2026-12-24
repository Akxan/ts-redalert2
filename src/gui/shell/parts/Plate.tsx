import React from 'react';
import classNames from 'classnames';
export interface PlateProps {
    children?: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
    /** Small amber heading. */
    title?: string;
}
/** The one kind of surface things stand on: dark, with one line on its upper edge. Never a plate in a plate. */
export const Plate: React.FC<PlateProps> = ({ children, className, style, title }) => (<section className={classNames('th-plate', className)} style={style} aria-label={title}>
    {title && <h2 className="th-heading">{title}</h2>}
    {children}
  </section>);
