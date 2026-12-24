import React from "react";
interface SegmentBarProps {
    /** Part of the bar that is lit, 0 to 1. */
    value: number;
    segments: number;
    /** Width of one segment and the gap behind it, in CSS pixels. */
    pitch: number;
    color?: string;
    /** The next segment blinks as long as the work goes on. */
    working?: boolean;
}
/** Number of lit segments. Only a full value fills the bar, and the smallest one already shows. */
export function litSegments(value: number, segments: number): number {
    if (!(value > 0)) {
        return 0;
    }
    return value >= 1 ? segments : Math.min(segments - 1, Math.max(1, Math.floor(value * segments)));
}
/** Bar made of blocks. It grows by moving a sheet of colour, so no layout and no painting is needed. */
export const SegmentBar: React.FC<SegmentBarProps> = ({ value, segments, pitch, color, working }) => {
    const lit = litSegments(value, segments);
    const style = { width: segments * pitch - 2, "--pitch": `${pitch}px`, "--fill": color } as React.CSSProperties;
    return (<div className="segment-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, Math.max(0, value)) * 100)} style={style}>
      <i className="segment-bar-fill" style={{ transform: `translateX(${(lit - segments) * pitch}px)` }}/>
      {working && lit < segments && (<i className="segment-bar-next" style={{ transform: `translateX(${lit * pitch}px)` }}/>)}
      <i className="segment-bar-gaps"/>
    </div>);
};
