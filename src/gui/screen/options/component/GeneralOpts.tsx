import React, { useEffect, useState } from "react";
import { Slider } from "@/gui/component/Slider";
import { SCROLL_BASE_FACTOR, GeneralOptions } from "@/gui/screen/options/GeneralOptions";
import { Select } from "@/gui/component/Select";
import { Option } from "@/gui/component/Option";
import { FlyerHelperMode } from "@/engine/renderable/entity/unit/FlyerHelperMode";
import { ModelQuality } from "@/engine/renderable/entity/unit/ModelQuality";
import { ShadowQuality } from "@/engine/renderable/entity/unit/ShadowQuality";
import { getVisualQuality } from "@/performance/quality/QualityManager";
import { EffectsQuality, PixelFilter, ViewMode, WeatherMode } from "@/performance/quality/VisualQuality";
import { TIER_LABELS } from "@/gui/recovery/QualityNotice";
import { Hint } from "@/gui/component/Hint";
import type { Locale } from "@/language/languages";
import { OptionsPreview } from "@/gui/screen/options/component/OptionsPreview";
import { LanguageSelect } from "@/gui/screen/options/component/LanguageSelect";
import { ResolutionSelect } from "@/gui/screen/options/component/Resolution";
interface Strings {
    locale: string;
    get(key: string, ...values: unknown[]): string;
}
interface FullScreen {
    isAvailable?(): boolean;
    isFullScreen?(): boolean;
    toggle?(): void;
    onChange?: {
        subscribe: (listener: (value: boolean) => void) => void;
        unsubscribe: (listener: (value: boolean) => void) => void;
    };
}
interface LocalPrefs {
    getItem?(key: string): string | undefined;
    setItem?(key: string, value: string): void;
}
interface GeneralOptsProps {
    strings: Strings;
    options: GeneralOptions;
    fullScreen: FullScreen;
    inGame: boolean;
    localPrefs?: LocalPrefs;
    /** Remembers the language and starts the page anew. */
    onLanguage: (locale: Locale) => void;
}
const speedLabels = new Map([
    [1, "TXT_SLOWEST"],
    [2, "TXT_SLOWER"],
    [3, "TXT_SLOW"],
    [4, "TXT_MEDIUM"],
    [5, "TXT_FAST"],
    [6, "TXT_FASTER"],
    [7, "TXT_FASTEST"],
]);
const isCoarsePointer = () => !!window.matchMedia?.("(pointer: coarse)")?.matches;
const getJoystickPreference = (localPrefs?: LocalPrefs) => {
    const storedValue = localPrefs?.getItem?.("ra2web.mobileJoystickLite.enabled");
    if (storedValue === "0") {
        return false;
    }
    if (storedValue === "1") {
        return true;
    }
    return isCoarsePointer();
};
const performanceOptionItems = [
    { key: "raycastHelperReuse", label: "TS:PerfRaycastHelper" },
    { key: "entityIntersectTraversal", label: "TS:PerfUnitPicking" },
    { key: "mapTileHitTest", label: "TS:PerfTilePicking" },
    { key: "worldViewportCache", label: "TS:PerfViewportCache" },
    { key: "worldSoundLoopCache", label: "TS:PerfSoundCache" },
    { key: "telemetry", label: "TS:PerfTelemetry", tooltip: "STT:PerfTelemetry" },
] as const;
export const GeneralOpts: React.FC<GeneralOptsProps> = ({ strings, options, fullScreen, inGame, localPrefs, onLanguage, }) => {
    const [mobileLayout, setMobileLayout] = useState(() => isCoarsePointer());
    const [mobileJoystickEnabled, setMobileJoystickEnabled] = useState(() => getJoystickPreference(localPrefs));
    useEffect(() => {
        const handleEnvironmentChange = () => {
            setMobileLayout(isCoarsePointer());
        };
        window.addEventListener("resize", handleEnvironmentChange);
        window.visualViewport?.addEventListener("resize", handleEnvironmentChange);
        return () => {
            window.removeEventListener("resize", handleEnvironmentChange);
            window.visualViewport?.removeEventListener("resize", handleEnvironmentChange);
        };
    }, []);
    return (<div className="opts general-opts"><div className="opts-columns">
    <fieldset className="opts-gameplay">
      <legend>{strings.get("TS:GameplayOpts")}</legend>
      <LanguageSelect strings={strings} disabled={inGame} onSelect={onLanguage}/>
      <div className="slider-item">
        <span className="label">{strings.get("GUI:ScrollRate")}</span>
        <Slider min={1} max={7} value={String(Math.floor(options.scrollRate.value / SCROLL_BASE_FACTOR))} getLabel={(value) => strings.get(speedLabels.get(Number(value))!)} onChange={(e) => (options.scrollRate.value =
            Number(e.target.value) * SCROLL_BASE_FACTOR)}/>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:MouseAccel")}>
        <label>
          <span className="label">{strings.get("TS:MouseAccel")}<Hint text={strings.get("TS:MouseAccelHint")}/></span>
          <Select initialValue={String(Number(options.mouseAcceleration.value))} onSelect={(value) => (options.mouseAcceleration.value = Boolean(Number(value)))}>
            <Option value="1" label={strings.get("TXT_ON")}/>
            <Option value="0" label={strings.get("TXT_OFF")}/>
          </Select>
        </label>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:AttackMoveButton")}>
        <label>
          <span className="label">{strings.get("TS:AttackMoveButton")}</span>
          <Select initialValue={String(Number(options.rightClickMove.value))} onSelect={(value) => (options.rightClickMove.value = Boolean(Number(value)))}>
            <Option value="0" label={strings.get("TS:AttackMoveButtonLeft")}/>
            <Option value="1" label={strings.get("TS:AttackMoveButtonRight")}/>
          </Select>
        </label>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:RightClickScroll")}>
        <label>
          <span className="label">{strings.get("TS:RightClickScroll")}</span>
          <Select initialValue={String(Number(options.rightClickScroll.value))} onSelect={(value) => (options.rightClickScroll.value = Boolean(Number(value)))}>
            <Option value="1" label={strings.get("TXT_ON")}/>
            <Option value="0" label={strings.get("TXT_OFF")}/>
          </Select>
        </label>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:FlyerLabel")}>
        <span className="label">{strings.get("TS:FlyerLabel")}</span>
        <Select initialValue={String(options.flyerHelper.value)} onSelect={(value) => (options.flyerHelper.value = Number(value) as FlyerHelperMode)}>
          <Option value={String(FlyerHelperMode.Always)} label={strings.get("TS:FlyerAlways")}/>
          <Option value={String(FlyerHelperMode.Selected)} label={strings.get("TS:FlyerSelected")}/>
          <Option value={String(FlyerHelperMode.Never)} label={strings.get("TS:FlyerNever")}/>
        </Select>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:IGGameOptCBoxHidden")}>
        <label>
          <span className="label">{strings.get("GUI:ShowHidden")}</span>
          <input type="checkbox" defaultChecked={options.hiddenObjects.value} onChange={(e) => (options.hiddenObjects.value = e.target.checked)}/>
        </label>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:IGGameOptCBoxTargetLines")}>
        <label>
          <span className="label">{strings.get("GUI:TargetLines")}</span>
          <input type="checkbox" defaultChecked={options.targetLines.value} onChange={(e) => (options.targetLines.value = e.target.checked)}/>
        </label>
      </div>
      {mobileLayout && (<div className="item">
          <label>
            <span className="label">{strings.get("TS:VirtualJoystick")}</span>
            <input type="checkbox" checked={mobileJoystickEnabled} onChange={(event) => {
                const enabled = event.target.checked;
                const globalWindow = window as any;
                setMobileJoystickEnabled(enabled);
                localPrefs?.setItem?.("ra2web.mobileJoystickLite.enabled", enabled ? "1" : "0");
                document.documentElement.dataset.ra2JoystickLite = enabled ? "1" : "0";
                globalWindow.__ra2webVirtualJoystickLite?.setEnabled?.(enabled, false);
            }}/>
          </label>
        </div>)}
    </fieldset>
    <fieldset className="opts-graphics">
      <legend>{strings.get("TS:GfxOpts")}</legend>
      <div className="item resolution-item">
        <span className="label">{strings.get("TS:Resolution")}<Hint text={strings.get("TS:ResolutionHint")}/></span>
        <ResolutionSelect resolution={options.graphics.resolution} fullScreen={fullScreen as any} strings={strings}/>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:GfxView")}>
        <span className="label">{strings.get("TS:GfxView")}</span>
        <Select initialValue={String(options.graphics.view.value)} onSelect={(value) => (options.graphics.view.value = Number(value) as ViewMode)}>
          <Option value={String(ViewMode.Solid)} label={strings.get("TS:GfxViewSolid")}/>
          <Option value={String(ViewMode.Classic)} label={strings.get("TS:GfxViewClassic")}/>
        </Select>
      </div>
      <div className="item" data-r-tooltip={strings.get(inGame ? "STT:GfxModelsInGame" : "STT:GfxModels")}>
        <span className="label">{strings.get("TS:GfxModels")}</span>
        <Select disabled={inGame} initialValue={String(options.graphics.models.value)} onSelect={(value) => (options.graphics.models.value = Number(value) as ModelQuality)}>
          <Option value={String(ModelQuality.High)} label={strings.get("TS:GfxQualityHigh")}/>
          <Option value={String(ModelQuality.Low)} label={strings.get("TS:GfxQualityLow")}/>
        </Select>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:GfxShadows")}>
        <span className="label">{strings.get("TS:GfxShadows")}</span>
        <Select initialValue={String(options.graphics.shadows.value)} onSelect={(value) => (options.graphics.shadows.value = Number(value) as ShadowQuality)}>
          <Option value={String(ShadowQuality.High)} label={strings.get("TS:GfxQualityHigh")}/>
          <Option value={String(ShadowQuality.Medium)} label={strings.get("TS:GfxQualityMed")}/>
          <Option value={String(ShadowQuality.Low)} label={strings.get("TS:GfxQualityLow")}/>
          <Option value={String(ShadowQuality.Off)} label={strings.get("TS:GfxQualityOff")}/>
        </Select>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:GfxEffects")}>
        <span className="label">{strings.get("TS:GfxEffects")}</span>
        <Select initialValue={String(options.graphics.effects.value)} onSelect={(value) => (options.graphics.effects.value = Number(value) as EffectsQuality)}>
          <Option value={String(EffectsQuality.Auto)} label={options.graphics.effects.value === EffectsQuality.Auto ? strings.get("TS:GfxEffectsAutoNow", strings.get(TIER_LABELS[getVisualQuality().profile.value.tier])) : strings.get("TS:GfxEffectsAuto")}/>
          <Option value={String(EffectsQuality.Ultra)} label={strings.get("TS:GfxEffectsUltra")}/>
          <Option value={String(EffectsQuality.High)} label={strings.get("TS:GfxQualityHigh")}/>
          <Option value={String(EffectsQuality.Medium)} label={strings.get("TS:GfxQualityMed")}/>
          <Option value={String(EffectsQuality.Low)} label={strings.get("TS:GfxQualityLow")}/>
          <Option value={String(EffectsQuality.Minimal)} label={strings.get("TS:GfxEffectsMinimal")}/>
        </Select>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:GfxWeather")}>
        <span className="label">{strings.get("TS:GfxWeather")}</span>
        <Select initialValue={String(options.graphics.weather.value)} onSelect={(value) => (options.graphics.weather.value = Number(value) as WeatherMode)}>
          <Option value={String(WeatherMode.Random)} label={strings.get("TS:WeatherRandom")}/>
          <Option value={String(WeatherMode.Rain)} label={strings.get("TS:WeatherRain")}/>
          <Option value={String(WeatherMode.Storm)} label={strings.get("TS:WeatherStorm")}/>
          <Option value={String(WeatherMode.Fog)} label={strings.get("TS:WeatherFog")}/>
          <Option value={String(WeatherMode.Snow)} label={strings.get("TS:WeatherSnow")}/>
          <Option value={String(WeatherMode.Sand)} label={strings.get("TS:WeatherSand")}/>
          <Option value={String(WeatherMode.Gale)} label={strings.get("TS:WeatherGale")}/>
          <Option value={String(WeatherMode.Hail)} label={strings.get("TS:WeatherHail")}/>
          <Option value={String(WeatherMode.Blizzard)} label={strings.get("TS:WeatherBlizzard")}/>
          <Option value={String(WeatherMode.FreezingRain)} label={strings.get("TS:WeatherFreezingRain")}/>
          <Option value={String(WeatherMode.Heat)} label={strings.get("TS:WeatherHeat")}/>
          <Option value={String(WeatherMode.SunShower)} label={strings.get("TS:WeatherSunShower")}/>
          <Option value={String(WeatherMode.Tornado)} label={strings.get("TS:WeatherTornado")}/>
          <Option value={String(WeatherMode.Aurora)} label={strings.get("TS:WeatherAurora")}/>
          <Option value={String(WeatherMode.Off)} label={strings.get("TS:GfxQualityOff")}/>
        </Select>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:GfxPixelFilter")}>
        <span className="label">{strings.get("TS:GfxPixelFilter")}</span>
        <Select initialValue={String(options.graphics.pixelFilter.value)} onSelect={(value) => (options.graphics.pixelFilter.value = Number(value) as PixelFilter)}>
          <Option value={String(PixelFilter.Off)} label={strings.get("TS:GfxQualityOff")}/>
          <Option value={String(PixelFilter.Palette)} label={strings.get("TS:PixelFilterPalette")}/>
          <Option value={String(PixelFilter.Pixel2)} label={strings.get("TS:PixelFilter2x")}/>
          <Option value={String(PixelFilter.Pixel3)} label={strings.get("TS:PixelFilter3x")}/>
        </Select>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:GfxGore")}>
        <label>
          <span className="label">{strings.get("TS:GfxGore")}</span>
          <input type="checkbox" defaultChecked={options.graphics.gore.value} onChange={(e) => (options.graphics.gore.value = e.target.checked)}/>
        </label>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:GfxScreenShake")}>
        <label>
          <span className="label">{strings.get("TS:GfxScreenShake")}</span>
          <input type="checkbox" defaultChecked={options.graphics.screenShake.value} onChange={(e) => (options.graphics.screenShake.value = e.target.checked)}/>
        </label>
      </div>
      <div className="item" data-r-tooltip={strings.get("STT:GfxHdIcons")}>
        <label>
          <span className="label">{strings.get("TS:GfxHdIcons")}</span>
          <input type="checkbox" defaultChecked={options.graphics.hdIcons.value} onChange={(e) => (options.graphics.hdIcons.value = e.target.checked)}/>
        </label>
      </div>
      <OptionsPreview graphics={options.graphics} label={strings.get("TS:GfxPreview")}/>
    </fieldset>
    <fieldset className="opts-performance">
      <legend>{strings.get("TS:PerfOpts")}</legend>
      {performanceOptionItems.map((item) => (<div className="item" key={item.key} data-r-tooltip={strings.get("tooltip" in item ? item.tooltip : "STT:PerfSwitch")}>
          <label>
            <span className="label">{strings.get(item.label)}</span>
            <input type="checkbox" defaultChecked={options.performance[item.key].value} onChange={(event) => (options.performance[item.key].value = event.target.checked)}/>
          </label>
        </div>))}
    </fieldset>
  </div></div>);
};
