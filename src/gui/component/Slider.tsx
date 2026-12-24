import React, { useState, useEffect } from 'react';
import { getSliderFill } from './sliderFill';
interface SliderProps extends React.InputHTMLAttributes<HTMLInputElement> {
    getLabel?: (value: string | number) => string | number;
}
export const Slider: React.FC<SliderProps> = ({ getLabel, ...props }) => {
    const [value, setValue] = useState(() => props.value);
    const normalizedValue = Array.isArray(value) ? value[0] ?? '' : value ?? '';
    useEffect(() => {
        if (value !== props.value) {
            setValue(props.value);
        }
    }, [props.value]);
    const fillStyle = { '--fc-fill': getSliderFill(normalizedValue, props.min, props.max) } as React.CSSProperties;
    return (<div className="slider" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <input type="range" {...props} style={{ ...props.style, ...fillStyle }} value={normalizedValue} onChange={(e) => {
            setValue(e.target.value);
            props.onChange?.(e);
        }}/>
      <input type="text" disabled={true} readOnly={true} value={getLabel?.(normalizedValue) ?? normalizedValue}/>
    </div>);
};
