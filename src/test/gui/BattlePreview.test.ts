import { describe, expect, test } from "bun:test";
import { ShadowQuality } from "../../engine/renderable/entity/unit/ShadowQuality";
import { BattlePreview, type PreviewSettings } from "../../gui/screen/options/component/preview/BattlePreview";
import { ramps } from "../../gui/screen/options/component/preview/PixelPicture";
import { EffectsQuality, getQualityProfile, PixelFilter, WeatherMode, type QualityTier } from "../../performance/quality/VisualQuality";

const tiers: QualityTier[] = [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.High, EffectsQuality.Ultra];
const weathers = Object.values(WeatherMode).filter((value) => typeof value === "number") as WeatherMode[];
const base: PreviewSettings = {
    profile: getQualityProfile(EffectsQuality.High),
    detailedModels: true,
    shadows: ShadowQuality.High,
    weather: WeatherMode.Off,
    pixelFilter: PixelFilter.Palette,
    gore: true,
};
const render = (changes: Partial<PreviewSettings> = {}, width = 128, height = 92) => new BattlePreview({ ...base, ...changes }, width, height).render();
const differs = (changes: Partial<PreviewSettings>, reference: Partial<PreviewSettings> = {}) => {
    const expected = render(reference).pixels;
    return render(changes).pixels.some((color, index) => color !== expected[index]);
};

describe("options preview", () => {
    test("the same settings give the same picture", () => {
        expect(differs({ weather: WeatherMode.Random }, { weather: WeatherMode.Random })).toBe(false);
    });

    test("every option is visible", () => {
        expect(differs({ detailedModels: false })).toBe(true);
        expect(differs({ gore: false })).toBe(true);
        for (const shadows of [ShadowQuality.Off, ShadowQuality.Low, ShadowQuality.Medium]) {
            expect(differs({ shadows })).toBe(true);
        }
        for (const pixelFilter of [PixelFilter.Off, PixelFilter.Pixel2, PixelFilter.Pixel3]) {
            expect(differs({ pixelFilter })).toBe(true);
        }
        for (const weather of weathers.filter((value) => value !== WeatherMode.Off)) {
            expect(differs({ weather })).toBe(true);
        }
        for (const tier of tiers.filter((value) => value !== EffectsQuality.High)) {
            expect(differs({ profile: getQualityProfile(tier) })).toBe(true);
        }
    });

    test("low levels ignore what they cannot show", () => {
        const profile = getQualityProfile(EffectsQuality.Minimal);
        expect(differs({ profile, shadows: ShadowQuality.High }, { profile, shadows: ShadowQuality.Off })).toBe(false);
        expect(differs({ profile, pixelFilter: PixelFilter.Pixel3 }, { profile, pixelFilter: PixelFilter.Off })).toBe(false);
    });

    test("only uses the colours of the ramps, at any size", () => {
        const allowed = new Set<number>(Object.values(ramps).flat());
        for (const [width, height] of [[1, 1], [40, 30], [128, 92], [240, 170]]) {
            for (const tier of tiers) {
                for (const weather of weathers) {
                    const picture = render({ profile: getQualityProfile(tier), weather }, width, height);
                    expect([picture.width, picture.height]).toEqual([width * 2, height * 2]);
                    expect(picture.pixels.every((color) => allowed.has(color))).toBe(true);
                }
            }
        }
    });

    test("the pixel filter draws square blocks", () => {
        const picture = render({ pixelFilter: PixelFilter.Pixel3 });
        for (let y = 0; y < picture.height; y++) {
            for (let x = 0; x < picture.width; x++) {
                expect(picture.get(x, y)).toBe(picture.get(x - x % 6, y - y % 6));
            }
        }
    });
});
