import React from 'react';
import classNames from 'classnames';
import { WeatherMode } from '@/game/weather/WeatherMode';
import { Lamp, Plate, Select, Slider, type Available } from '@/gui/shell/parts';
import { WEATHER_CHOICES } from '@/gui/weatherChoices';
import './lobby.css';
import { HordeGauges } from './HordeGauges';
import { lobbyRules } from './lobbyRules';
import { isHost } from './seats';
import type { LobbyFormModel } from './viewmodel/lobbyForm';
export interface RulesPlateProps {
    form: LobbyFormModel;
}
/** So many lamps stand in three columns, more of them in four. */
const FEW = 9;
/** The rules of a match: speed, money and troops as rulers, the weather as a list, all others as lamps. Guests of a room only read them. */
export const RulesPlate: React.FC<RulesPlateProps> = ({ form }) => {
    const { strings, mpDialogSettings: limits, activeSlotIndex } = form, rules = lobbyRules.filter(({ isOffered }) => isOffered?.(form) ?? true);
    const access: Available = isHost(form) && activeSlotIndex >= 0 ? {} : { disabled: true, why: strings.get('TS:LobbyHostOnly') };
    return (<Plate className={classNames('lobby-rules', { many: rules.length > FEW })}>
      <div className="lobby-gauges">
        <Slider label={strings.get('GUI:GameSpeed')} hint={strings.get('STT:HostSliderSpeed')} value={form.gameSpeed} min={0} max={6} onChange={form.onChangeGameSpeed} {...access}/>
        <Slider label={strings.get('GUI:Credits')} hint={strings.get('STT:HostSliderCredits')} value={form.credits} min={limits.minMoney} max={limits.maxMoney} step={limits.moneyIncrement} onChange={form.onChangeCredits} {...access}/>
        <Slider label={strings.get('GUI:UnitCount')} hint={strings.get('STT:HostSliderUnit')} value={form.unitCount} min={limits.minUnitCount} max={limits.maxUnitCount} onChange={form.onChangeUnitCount} {...access}/>
        <div className="lobby-weather">
          <span>{strings.get('TS:GfxWeather')}</span>
          <Select label={strings.get('TS:GfxWeather')} hint={strings.get('STT:HostWeather')} value={form.weather ?? WeatherMode.Random} options={WEATHER_CHOICES.map(([value, label]) => ({ value, text: strings.get(label) }))} onChange={form.onSelectWeather} {...access}/>
        </div>
      </div>
      {form.zombies && <HordeGauges form={form} zombies={form.zombies} access={access}/>}
      <div className="lobby-lamps">
        {rules.map((rule) => <Lamp key={rule.label} label={strings.get(rule.label)} hint={strings.get(rule.hint, ...[rule.count?.(form)].filter((count) => count !== undefined))} on={rule.isOn(form)} onChange={(isOn) => rule.set(form, isOn)} {...access}/>)}
      </div>
    </Plate>);
};
