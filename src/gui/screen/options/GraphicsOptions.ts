import { ModelQuality } from "@/engine/renderable/entity/unit/ModelQuality";
import { ShadowQuality } from "@/engine/renderable/entity/unit/ShadowQuality";
import { EffectsQuality, FrameLimit, PixelFilter, ViewMode, WeatherMode } from "@/performance/quality/VisualQuality";
import { BoxedVar } from "@/util/BoxedVar";
interface Resolution {
    width: number;
    height: number;
}
function readEnum<T extends number>(raw: string | undefined, values: Record<string, unknown>, fallback: T): T {
    const value = Number(raw);
    return raw !== undefined && raw !== "" && values[value] !== undefined ? value as T : fallback;
}
function readFlag(raw: string | undefined, fallback: boolean): boolean {
    return raw === "1" ? true : raw === "0" ? false : fallback;
}
/** Older versions gave every new player this small picture and saved it as if it had been chosen. */
const OLD_DEFAULT_SIZE = "1024x768";
export class GraphicsOptions {
    resolution: BoxedVar<Resolution | undefined>;
    models: BoxedVar<ModelQuality>;
    shadows: BoxedVar<ShadowQuality>;
    effects: BoxedVar<EffectsQuality>;
    weather: BoxedVar<WeatherMode>;
    pixelFilter: BoxedVar<PixelFilter>;
    gore: BoxedVar<boolean>;
    screenShake: BoxedVar<boolean>;
    hdIcons: BoxedVar<boolean>;
    /** Models that can be seen from all sides, or the pictures of the original. */
    view: BoxedVar<ViewMode>;
    frameLimit: BoxedVar<FrameLimit>;
    /** Many pictures per second count more than beautiful ones. */
    performanceFirst: BoxedVar<boolean>;
    constructor() {
        this.resolution = new BoxedVar<Resolution | undefined>(undefined);
        this.models = new BoxedVar(ModelQuality.High);
        this.shadows = new BoxedVar(ShadowQuality.High);
        this.effects = new BoxedVar<EffectsQuality>(EffectsQuality.Auto);
        this.weather = new BoxedVar<WeatherMode>(WeatherMode.Random);
        this.pixelFilter = new BoxedVar<PixelFilter>(PixelFilter.Off);
        this.gore = new BoxedVar(true);
        this.screenShake = new BoxedVar(true);
        this.hdIcons = new BoxedVar(true);
        this.view = new BoxedVar<ViewMode>(ViewMode.Solid);
        this.frameLimit = new BoxedVar<FrameLimit>(FrameLimit.Auto);
        this.performanceFirst = new BoxedVar(false);
    }
    // Fields are positional and only ever appended, so options saved by older versions keep loading.
    unserialize(data: string): this {
        const [t, i, r, effects, weather, pixelFilter, gore, screenShake, hdIcons, view, frameLimit, performanceFirst] = data.split(",");
        this.models.value = Number(t) as ModelQuality;
        this.shadows.value = Number(i) as ShadowQuality;
        if (r !== undefined) {
            const isOldDefault = r === OLD_DEFAULT_SIZE && hdIcons === undefined;
            const s = r.length && !isOldDefault ? r.split("x").map((e) => Number(e)) : undefined;
            this.resolution.value = s ? { width: s[0], height: s[1] } : undefined;
        }
        this.effects.value = readEnum(effects, EffectsQuality, this.effects.value);
        this.weather.value = readEnum(weather, WeatherMode, this.weather.value);
        this.pixelFilter.value = readEnum(pixelFilter, PixelFilter, this.pixelFilter.value);
        this.gore.value = readFlag(gore, this.gore.value);
        this.screenShake.value = readFlag(screenShake, this.screenShake.value);
        this.hdIcons.value = readFlag(hdIcons, this.hdIcons.value);
        this.view.value = readEnum(view, ViewMode, this.view.value);
        this.frameLimit.value = readEnum(frameLimit, FrameLimit, this.frameLimit.value);
        this.performanceFirst.value = readFlag(performanceFirst, this.performanceFirst.value);
        return this;
    }
    serialize(): string {
        return [
            this.models.value,
            this.shadows.value,
            this.resolution.value
                ? [this.resolution.value.width, this.resolution.value.height].join("x")
                : "",
            this.effects.value,
            this.weather.value,
            this.pixelFilter.value,
            Number(this.gore.value),
            Number(this.screenShake.value),
            Number(this.hdIcons.value),
            this.view.value,
            this.frameLimit.value,
            Number(this.performanceFirst.value),
        ].join(",");
    }
    applyLowPreset(): void {
        this.models.value = ModelQuality.Low;
        this.shadows.value = ShadowQuality.Low;
    }
    applyHighPreset(): void {
        this.models.value = ModelQuality.High;
        this.shadows.value = ShadowQuality.High;
    }
}
