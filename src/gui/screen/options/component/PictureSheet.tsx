import React, { useState } from 'react';
import { ModelQuality } from '@/engine/renderable/entity/unit/ModelQuality';
import { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import { Plate, ScrollArea } from '@/gui/shell/parts';
import { TIER_LABELS } from '@/gui/recovery/QualityNotice';
import { WEATHER_CHOICES } from '@/gui/weatherChoices';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, FrameLimit, PixelFilter, ViewMode, WeatherMode } from '@/performance/quality/VisualQuality';
import type { OptionsNeeds } from '../OptionsNeeds';
import { ChoiceRow, SwitchRow } from './OptionRows';
import { PreviewPhoto } from './PreviewPhoto';
import { ResolutionRow } from './ResolutionRow';
import { useValue } from './useValue';
const VIEWS = [[ViewMode.Solid, 'TS:GfxViewSolid'], [ViewMode.Classic, 'TS:GfxViewClassic']] as const;
const MODELS = [[ModelQuality.High, 'TS:GfxQualityHigh'], [ModelQuality.Low, 'TS:GfxQualityLow']] as const;
const SHADOWS = [[ShadowQuality.High, 'TS:GfxQualityHigh'], [ShadowQuality.Medium, 'TS:GfxQualityMed'], [ShadowQuality.Low, 'TS:GfxQualityLow'], [ShadowQuality.Off, 'TS:GfxQualityOff']] as const;
const EFFECTS = [
    [EffectsQuality.Auto, 'TS:GfxEffectsAuto'], [EffectsQuality.Ultra, 'TS:GfxEffectsUltra'], [EffectsQuality.High, 'TS:GfxQualityHigh'],
    [EffectsQuality.Medium, 'TS:GfxQualityMed'], [EffectsQuality.Low, 'TS:GfxQualityLow'], [EffectsQuality.Minimal, 'TS:GfxEffectsMinimal'],
] as const;
const FILTERS = [[PixelFilter.Off, 'TS:GfxQualityOff'], [PixelFilter.Palette, 'TS:PixelFilterPalette'], [PixelFilter.Pixel2, 'TS:PixelFilter2x'], [PixelFilter.Pixel3, 'TS:PixelFilter3x']] as const;
const LIMITS = [[FrameLimit.Auto, 'TS:FrameLimitAuto'], [FrameLimit.Fps30, 'TS:FrameLimit30'], [FrameLimit.Fps60, 'TS:FrameLimit60'], [FrameLimit.Fps120, 'TS:FrameLimit120'], [FrameLimit.None, 'TS:FrameLimitNone']] as const;
/** How the battle looks, with a picture that shows it at once. */
export const PictureSheet: React.FC<OptionsNeeds & { isWeatherGiven?: boolean }> = ({ strings, options: { graphics }, fullScreen, isInMatch, isWeatherGiven }) => {
    const get = (key: string): string => strings.get(key), [told, setTold] = useState({ title: get('TS:GfxEffects'), text: get('STT:GfxEffects') });
    const name = <T,>(choices: readonly (readonly [T, string])[]): [T, string][] => choices.map(([value, key]) => [value, get(key)]);
    // Whoever leaves it to the computer sees what that has chosen, without the words for whom it is.
    const isAuto = useValue(graphics.effects) === EffectsQuality.Auto, effects = name<EffectsQuality>(EFFECTS).map(([value, text]): [EffectsQuality, string] => [value, value === EffectsQuality.Auto && isAuto ? strings.get('TS:GfxEffectsAutoNow', get(TIER_LABELS[getVisualQuality().profile.value.tier]).replace(/\s*[（(].*$/, '')) : text]);
    // The weather everybody has can only be hidden here.
    const [shown] = useState(() => (graphics.weather.value === WeatherMode.Off ? WeatherMode.Random : graphics.weather.value)), weathers = name<WeatherMode>(isWeatherGiven ? [[shown, 'TS:WeatherAsGiven'], [WeatherMode.Off, 'TS:WeatherHidden']] : WEATHER_CHOICES);
    /** What the line under the pointer is about stands below the picture. */
    const tell = ({ target }: React.SyntheticEvent): void => {
        const { rTitle: title, rTooltip: text } = (target as Element).closest<HTMLElement>('.th-setting')?.dataset ?? {};
        if (title && text) {
            setTold({ title, text });
        }
    };
    return (<Plate className="options-sheet">
      <div onPointerOver={tell} onFocus={tell}>
        <h2 className="th-heading">{get('TS:GfxOpts')}</h2>
        <ScrollArea className="options-rows">
          <ResolutionRow resolution={graphics.resolution} fullScreen={fullScreen} strings={strings}/>
          <SwitchRow box={graphics.performanceFirst} label={get('TS:PerformanceFirst')} hint={get('STT:PerformanceFirst')}/>
          <ChoiceRow box={graphics.frameLimit} label={get('TS:FrameLimit')} hint={get('STT:FrameLimit')} choices={name<FrameLimit>(LIMITS)}/>
          <ChoiceRow box={graphics.view} label={get('TS:GfxView')} hint={get('STT:GfxView')} choices={name<ViewMode>(VIEWS)}/>
          <ChoiceRow box={graphics.models} label={get('TS:GfxModels')} hint={get('STT:GfxModels')} choices={name<ModelQuality>(MODELS)} why={isInMatch ? get('TS:OptionsNotInMatch') : undefined}/>
          <ChoiceRow box={graphics.shadows} label={get('TS:GfxShadows')} hint={get('STT:GfxShadows')} choices={name<ShadowQuality>(SHADOWS)}/>
          <ChoiceRow box={graphics.effects} label={get('TS:GfxEffects')} hint={get('STT:GfxEffects')} choices={effects}/>
          <ChoiceRow box={graphics.weather} label={get('TS:GfxWeather')} hint={get(isWeatherGiven ? 'STT:WeatherGiven' : 'STT:GfxWeather')} choices={weathers}/>
          <ChoiceRow box={graphics.pixelFilter} label={get('TS:GfxPixelFilter')} hint={get('STT:GfxPixelFilter')} choices={name<PixelFilter>(FILTERS)}/>
          <SwitchRow box={graphics.gore} label={get('TS:GfxGore')} hint={get('STT:GfxGore')}/>
          <SwitchRow box={graphics.screenShake} label={get('TS:GfxScreenShake')} hint={get('STT:GfxScreenShake')}/>
          <SwitchRow box={graphics.hdIcons} label={get('TS:GfxHdIcons')} hint={get('STT:GfxHdIcons')}/>
        </ScrollArea>
      </div>
      <div>
        <h2 className="th-heading">{get('TS:GfxPreview')}</h2>
        <PreviewPhoto graphics={graphics} label={get('TS:GfxPreview')}/>
        <p className="options-told"><b>{told.title}</b>{told.text}</p>
      </div>
    </Plate>);
};
