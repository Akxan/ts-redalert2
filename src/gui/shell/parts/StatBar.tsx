import React from 'react';
import { playPartSound } from './sounds';
export interface StatBarProps {
    /** What is counted, for those who cannot see the table. */
    label: string;
    value: number;
    /** The largest value of all players. */
    most: number;
    /** Colour of the player. */
    colour: string;
    /** Place in the order in which the bars grow. */
    order?: number;
}
/** A number and below it a bar that compares it with the others: score of a match. Each bar ticks when it has grown. */
export const StatBar: React.FC<StatBarProps> = ({ label, value, most, colour, order = 0 }) => (<div className="th-stat" aria-label={`${label} ${value}`} style={{ '--c': colour, '--v': most > 0 ? Math.max(0, value) / most : 0, '--order': order } as React.CSSProperties}>
    <b>{Math.round(value).toLocaleString('en').replace(/,/g, '\u2009')}</b>
    <s><i onAnimationEnd={() => playPartSound('tick')}/></s>
  </div>);
