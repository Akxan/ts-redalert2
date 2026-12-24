import { describe, expect, test } from "bun:test";
import { placeLayer } from "../../gui/component/selectPlacement";
import { getSliderFill } from "../../gui/component/sliderFill";
import { parseSplashStatus } from "../../gui/component/splashProgress";

describe("option layer of a select", () => {
    const bounds = { top: 0, bottom: 600 };

    test("opens downwards while there is room", () => {
        expect(placeLayer({ top: 100, bottom: 126 }, bounds, 120)).toEqual({ up: false, maxHeight: 120 });
    });

    test("opens upwards at the bottom of the form", () => {
        expect(placeLayer({ top: 540, bottom: 566 }, bounds, 120)).toEqual({ up: true, maxHeight: 120 });
    });

    test("never grows past the visible part", () => {
        expect(placeLayer({ top: 200, bottom: 226 }, { top: 0, bottom: 400 }, 900)).toEqual({ up: true, maxHeight: 200 });
        expect(placeLayer({ top: 120, bottom: 146 }, { top: 0, bottom: 380 }, 900)).toEqual({ up: false, maxHeight: 234 });
        expect(placeLayer({ top: 20, bottom: 46 }, bounds, 900)).toEqual({ up: false, maxHeight: 264 });
    });

    test("keeps a usable height in a very low window", () => {
        expect(placeLayer({ top: 20, bottom: 46 }, { top: 0, bottom: 80 }, 300).maxHeight).toBe(80);
    });
});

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
