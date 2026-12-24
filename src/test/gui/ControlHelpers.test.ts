import { describe, expect, test } from "bun:test";
import { getSliderFill } from "../../gui/component/sliderFill";
import { parseSplashStatus } from "../../gui/component/splashProgress";

describe("lit part of a slider", () => {
    test("follows the value between the two ends", () => {
        expect(getSliderFill(5, 0, 10)).toBe(0.5);
        expect(getSliderFill("0", "-180", "180")).toBe(0.5);
        expect(getSliderFill(25)).toBe(0.25);
    });

    test("stays inside the groove", () => {
        expect(getSliderFill(12, 0, 10)).toBe(1);
        expect(getSliderFill(-3, 0, 10)).toBe(0);
        expect(getSliderFill(3, 5, 5)).toBe(0);
    });
});

describe("splash screen status", () => {
    test("separates the percentage from the text", () => {
        expect(parseSplashStatus('Importing "ra2.mix"... (47%)')).toEqual({ text: 'Importing "ra2.mix"...', percent: 47 });
        expect(parseSplashStatus("正在导入“ra2.mix”……（47%）")).toEqual({ text: "正在导入“ra2.mix”……", percent: 47 });
        expect(parseSplashStatus("Downloading... 12.6%")).toEqual({ text: "Downloading... 12.6%", percent: 12 });
    });

    test("text without a percentage stays as it is", () => {
        expect(parseSplashStatus("Loading...\nPlease wait")).toEqual({ text: "Loading...\nPlease wait" });
    });

    test("never reports more than 100 percent", () => {
        expect(parseSplashStatus("(250%)").percent).toBe(100);
    });
});
