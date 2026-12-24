import React from "react";
import { Option } from "@/gui/component/Option";
import { Select } from "@/gui/component/Select";
import type { WeatherMode } from "@/game/weather/WeatherMode";
import { WEATHER_CHOICES } from "@/gui/weatherChoices";
interface WeatherSelectProps {
    strings: {
        get(key: string): string;
    };
    weather: WeatherMode;
    disabled?: boolean;
    onSelect(weather: WeatherMode): void;
}
/** Picks the weather of a match. */
export const WeatherSelect: React.FC<WeatherSelectProps> = ({ strings, weather, disabled, onSelect }) => (<Select initialValue={String(weather)} disabled={disabled} onSelect={(value) => onSelect(Number(value))}>
    {WEATHER_CHOICES.map(([mode, label]) => (<Option key={mode} value={String(mode)} label={strings.get(label)}/>))}
  </Select>);
