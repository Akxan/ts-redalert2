import React, { useEffect, useState } from 'react';
import { FlyerHelperMode } from '@/engine/renderable/entity/unit/FlyerHelperMode';
import { languages, switchLanguage, type Locale } from '@/language/languages';
import { LANGUAGE_LABEL } from '@/gui/shell/LanguageChoice';
import { Lamp, Plate, Select, Setting, Slider } from '@/gui/shell/parts';
import { StorageKey } from '@/LocalPrefs';
import { performanceOptionKeys, type PerformanceOptionKey } from '@/performance/PerformanceOptions';
import { SCROLL_BASE_FACTOR } from '../GeneralOptions';
import type { OptionsNeeds } from '../OptionsNeeds';
import { isFingerPointer, isJoystickOn, setJoystick } from './joystick';
import { ChoiceRow, SwitchRow } from './OptionRows';
import { useValue } from './useValue';
const SPEEDS = ['TXT_SLOWEST', 'TXT_SLOWER', 'TXT_SLOW', 'TXT_MEDIUM', 'TXT_FAST', 'TXT_FASTER', 'TXT_FASTEST'];
const SWITCHES: Record<PerformanceOptionKey, string> = {
    raycastHelperReuse: 'TS:PerfRaycastHelper', entityIntersectTraversal: 'TS:PerfUnitPicking', mapTileHitTest: 'TS:PerfTilePicking',
    worldViewportCache: 'TS:PerfViewportCache', worldSoundLoopCache: 'TS:PerfSoundCache', telemetry: 'TS:PerfTelemetry',
};
/** How the game is played, and what makes it run smoothly. */
export const GameSheet: React.FC<OptionsNeeds> = ({ strings, options, prefs, isInMatch }) => {
    const get = (key: string): string => strings.get(key), scrollRate = useValue(options.scrollRate), isFinger = useFingerPointer();
    const [startsFull, setStartsFull] = useState(() => prefs.getBool(StorageKey.StartFullScreen, true)), [hasJoystick, setHasJoystick] = useState(() => isJoystickOn(prefs));
    const onOff = [[true, get('TXT_ON')], [false, get('TXT_OFF')]] as const;
    return (<Plate className="options-sheet fit">
      <div>
        <h2 className="th-heading">{get('TS:GameplayOpts')}</h2>
        <Setting label={LANGUAGE_LABEL} hint={get(isInMatch ? 'STT:LanguageInMatch' : 'STT:Language')}>
          <Select label={LANGUAGE_LABEL} value={strings.locale} options={languages.map(({ locale, name }) => ({ value: locale as string, text: name }))} disabled={isInMatch} why={get('STT:LanguageInMatch')} onChange={(locale) => locale !== strings.locale && switchLanguage(prefs, locale as Locale)}/>
        </Setting>
        <Setting label={get('GUI:ScrollRate')}>
          <Slider inline label={get('GUI:ScrollRate')} min={1} max={SPEEDS.length} value={Math.floor(scrollRate / SCROLL_BASE_FACTOR)} write={(speed) => get(SPEEDS[Math.max(1, speed) - 1])} onChange={(speed) => (options.scrollRate.value = speed * SCROLL_BASE_FACTOR)}/>
        </Setting>
        <ChoiceRow box={options.mouseAcceleration} label={get('TS:MouseAccel')} hint={get('TS:MouseAccelHint')} choices={onOff}/>
        <ChoiceRow box={options.rightClickMove} label={get('TS:AttackMoveButton')} hint={get('STT:AttackMoveButton')} choices={[[false, get('TS:AttackMoveButtonLeft')], [true, get('TS:AttackMoveButtonRight')]]}/>
        <ChoiceRow box={options.rightClickScroll} label={get('TS:RightClickScroll')} hint={get('STT:RightClickScroll')} choices={onOff}/>
        <ChoiceRow box={options.flyerHelper} label={get('TS:FlyerLabel')} hint={get('STT:FlyerLabel')} choices={[[FlyerHelperMode.Always, get('TS:FlyerAlways')], [FlyerHelperMode.Selected, get('TS:FlyerSelected')], [FlyerHelperMode.Never, get('TS:FlyerNever')]]}/>
        <SwitchRow box={options.hiddenObjects} label={get('GUI:ShowHidden')} hint={get('STT:IGGameOptCBoxHidden')}/>
        <SwitchRow box={options.targetLines} label={get('GUI:TargetLines')} hint={get('STT:IGGameOptCBoxTargetLines')}/>
        <Setting label={get('TS:ShellStartFull')} hint={get('TS:ShellStartFullDesc')}>
          <Lamp hideLabel label={get('TS:ShellStartFull')} on={startsFull} onChange={(on) => {
                setStartsFull(on);
                prefs.setItem(StorageKey.StartFullScreen, String(on));
            }}/>
        </Setting>
        {isFinger && (<Setting label={get('TS:VirtualJoystick')}>
            <Lamp hideLabel label={get('TS:VirtualJoystick')} on={hasJoystick} onChange={(on) => {
                setHasJoystick(on);
                setJoystick(prefs, on);
            }}/>
          </Setting>)}
      </div>
      <div>
        <h2 className="th-heading">{get('TS:PerfOpts')}</h2>
        {performanceOptionKeys.map((key) => <SwitchRow key={key} box={options.performance[key]} label={get(SWITCHES[key])} hint={get(key === 'telemetry' ? 'STT:PerfTelemetry' : 'STT:PerfSwitch')}/>)}
      </div>
    </Plate>);
};
/** Some tablets get a mouse while the page is open. */
function useFingerPointer(): boolean {
    const [isFinger, setFinger] = useState(isFingerPointer);
    useEffect(() => {
        const look = (): void => setFinger(isFingerPointer());
        window.addEventListener('resize', look);
        return () => window.removeEventListener('resize', look);
    }, []);
    return isFinger;
}
