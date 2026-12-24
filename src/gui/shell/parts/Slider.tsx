import React, { useRef } from 'react';
import classNames from 'classnames';
import { availability, type Available } from './available';
import { measureWords } from './Button';
import { playPartSound } from './sounds';
export interface SliderProps extends Available {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    /** Lines of the ruler. Otherwise one per step, but no more than ten. */
    ticks?: number;
    /** How the value is written. */
    write?(value: number): string;
    onChange(value: number): void;
    /** The words stand elsewhere; ruler and value in one line, as in the rows of the options. */
    inline?: boolean;
    className?: string;
}
/** The nearest value that the slider can have. */
export function toStep(value: number, min: number, max: number, step: number): number {
    const steps = Math.round((value - min) / step);
    return Math.min(max, Math.max(min, Number((min + steps * step).toFixed(6))));
}
/** Value after a key, undefined if the key does not move it. Page keys go five steps. */
export function valueAfter(key: string, value: number, min: number, max: number, step: number): number | undefined {
    const steps = ({ ArrowLeft: -1, ArrowRight: 1, PageDown: -5, PageUp: 5 } as Partial<Record<string, number>>)[key];
    if (steps !== undefined) {
        return toStep(value + steps * step, min, max, step);
    }
    return key === 'Home' ? min : key === 'End' ? max : undefined;
}
/** Lines of the ruler: one per step, or fewer of them at the same distance when there are many. */
export function countTicks(min: number, max: number, step: number): number {
    const steps = Math.max(1, Math.round((max - min) / step));
    if (steps <= 10) {
        return steps;
    }
    for (let ticks = 10; ticks > 4; ticks--) {
        if (steps % ticks === 0) {
            return ticks;
        }
    }
    return 10;
}
/** The longest value it can show, looked for among a hundred of them at most. */
export function longestValue(min: number, max: number, step: number, write: (value: number) => string): string {
    const steps = Math.max(1, Math.round((max - min) / step)), leap = Math.ceil(steps / 100);
    let longest = '';
    for (let i = 0; i <= steps; i += leap) {
        const text = write(toStep(min + i * step, min, max, step));
        longest = measureWords(text) > measureWords(longest) ? text : longest;
    }
    return longest;
}
/** A small ruler: lit up to the value. */
export const Slider: React.FC<SliderProps> = ({ label, value, min, max, step = 1, ticks, write = String, onChange, inline, className, ...state }) => {
    // Faster than the page is drawn anew: several steps of a drag may come before the new value does.
    const latest = useRef(value);
    latest.current = value;
    const share = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
    const put = (next: number): void => {
        if (next !== latest.current) {
            latest.current = next;
            playPartSound('tick');
            onChange(next);
        }
    };
    const drag = (event: React.PointerEvent<HTMLDivElement>): void => {
        const { left, width } = event.currentTarget.getBoundingClientRect();
        put(toStep(min + ((event.clientX - left) / width) * (max - min), min, max, step));
    };
    return (<div className={classNames('th-slider', { inline, off: state.disabled }, className)} style={{ '--at': share, '--ticks': ticks ?? countTicks(min, max, step) } as React.CSSProperties}>
      {!inline && <span>{label}</span>}
      <output data-longest={inline ? longestValue(min, max, step, write) : undefined}>{write(value)}</output>
      <div className="th-ruler" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={write(value)} data-part-sound={state.disabled ? 'press' : 'own'} {...availability(state, label)} onPointerDown={(event) => {
            if (event.button === 0 && !state.disabled) {
                event.currentTarget.setPointerCapture(event.pointerId);
                drag(event);
            }
        }} onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && drag(event)} onKeyDown={(event) => {
            const next = event.altKey || event.ctrlKey || event.metaKey ? undefined : valueAfter(event.key, latest.current, min, max, step);
            if (next !== undefined) {
                event.preventDefault();
                event.stopPropagation();
                if (state.disabled) {
                    playPartSound('denied');
                }
                else {
                    put(next);
                }
            }
        }}><s/><b/></div>
    </div>);
};
