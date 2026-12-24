import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { getPixelFontHeight, hasPixelGlyphs, measurePixelText, toRuns, type PixelFontName } from "@/engine/gfx/pixel/PixelFont";
import { PixelIcons, WeatherIcons } from "@/engine/gfx/pixel/PixelIcons";
import { countFilledSegments, countSegments, drawBrackets, drawPixelPanel, drawPixelText, drawSegmentBar, fillDithered, fillNotched, isDithered, wrapText } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps, rampAt, rampHex } from "@/engine/gfx/pixel/PixelRamps";
import { toReadableColor } from "@/engine/gfx/pixel/readableColor";
import { RectRecorder } from "./RectRecorder";
const fonts: PixelFontName[] = ["small", "regular", "counter"];
const measure = (text: string): number => text.length * 10;
describe("bitmap font", () => {
    test("rows become horizontal runs", () => {
        expect(toRuns(["##.#", "....", ".##."])).toEqual([
            { x: 0, y: 0, length: 2 },
            { x: 3, y: 0, length: 1 },
            { x: 1, y: 2, length: 2 },
        ]);
    });
    test("every font has all digits and tells what it cannot show", () => {
        for (const font of fonts) {
            expect(hasPixelGlyphs(font, "0123456789")).toBe(true);
            expect(hasPixelGlyphs(font, "电力")).toBe(false);
        }
        expect(hasPixelGlyphs("regular", "$1500 01:23 +200 -75")).toBe(true);
    });
    test("text stays inside its measured box", () => {
        for (const font of fonts) {
            const ctx = new RectRecorder();
            const width = drawPixelText(ctx, "1080", 20, 30, { font, scale: 2, color: "#fff" });
            expect(width).toBe(measurePixelText(font, "1080") * 2);
            expect(ctx.left).toBeGreaterThanOrEqual(20);
            expect(ctx.right).toBeLessThanOrEqual(20 + width);
            expect(ctx.top).toBeGreaterThanOrEqual(30);
            expect(ctx.bottom).toBeLessThanOrEqual(30 + getPixelFontHeight(font) * 2);
        }
    });
    test("right and centred text ends where it should", () => {
        const right = new RectRecorder();
        drawPixelText(right, "77", 100, 0, { scale: 2, color: "#fff", align: "right" });
        expect(right.right).toBeLessThanOrEqual(100);
        const centre = new RectRecorder();
        drawPixelText(centre, "88", 100, 0, { scale: 2, color: "#fff", align: "center" });
        expect(centre.left + centre.right).toBe(200);
    });
});
describe("pixel shapes", () => {
    test("icons are proper rectangles", () => {
        for (const icon of [...Object.values(PixelIcons), ...Object.values(WeatherIcons).flat()]) {
            const widths = new Set(icon.map((row: string) => row.length));
            expect(widths.size).toBe(1);
        }
    });
    test("a notched rectangle has no corners and paints nothing twice", () => {
        const ctx = new RectRecorder();
        fillNotched(ctx, 0, 0, 10, 8, 2, "#fff");
        expect(ctx.pixels.size).toBe(10 * 8 - 4 * 4);
        expect(ctx.overlaps).toBe(0);
        expect(ctx.at(0, 0)).toBeUndefined();
    });
    test("the parts of a panel never overlap, so a translucent fill stays even", () => {
        const ctx = new RectRecorder();
        drawPixelPanel(ctx, 3, 5, 40, 24, { fill: "fill", outline: "outline", light: "light", dark: "dark" });
        expect(ctx.overlaps).toBe(0);
        expect([ctx.left, ctx.top, ctx.right, ctx.bottom]).toEqual([3, 5, 43, 29]);
        expect(ctx.at(20, 15)).toBe("fill");
    });
    test("brackets mark the four corners only", () => {
        const ctx = new RectRecorder();
        drawBrackets(ctx, 0, 0, 40, 30, 6, 2, "#fff");
        expect(ctx.overlaps).toBe(0);
        expect(ctx.pixels.size).toBe(4 * (6 * 2 + 4 * 2));
        expect(ctx.at(20, 0)).toBeUndefined();
        expect(ctx.at(39, 29)).toBe("#fff");
    });
    test("a segment bar is only full at the end and never empty after the start", () => {
        expect(countSegments(41, 4, 1)).toBe(8);
        expect(countFilledSegments(0, 8)).toBe(0);
        expect(countFilledSegments(0.001, 8)).toBe(1);
        expect(countFilledSegments(0.999, 8)).toBe(7);
        expect(countFilledSegments(1, 8)).toBe(8);
        const ctx = new RectRecorder();
        drawSegmentBar(ctx, { x: 0, y: 0, width: 41, height: 2, segment: 4, gap: 1, progress: 0.5, on: "on", head: "head", off: "off" });
        expect([ctx.count("on"), ctx.count("head"), ctx.count("off")]).toEqual([3 * 8, 8, 4 * 8]);
        expect(ctx.right).toBeLessThanOrEqual(41);
    });
    test("dithering covers exactly its share", () => {
        for (let level = 0; level <= 16; level++) {
            let lit = 0;
            for (let i = 0; i < 16; i++) {
                lit += Number(isDithered(i & 3, i >> 2, level));
            }
            expect(lit).toBe(level);
        }
        const ctx = new RectRecorder();
        fillDithered(ctx, 0, 0, 7, 5, "#fff", 16);
        expect([ctx.right, ctx.bottom, ctx.pixels.size]).toEqual([7, 5, 35]);
    });
});
describe("text layout", () => {
    test("Latin breaks between words, Chinese between characters", () => {
        expect(wrapText(measure, "one two three", 80)).toEqual(["one two", "three"]);
        expect(wrapText(measure, "核弹发射井已就绪", 40)).toEqual(["核弹发射", "井已就绪"]);
    });
    test("line breaks of the string are kept and a long word is cut", () => {
        expect(wrapText(measure, "a\nb", 100)).toEqual(["a", "b"]);
        expect(wrapText(measure, "abcdefghij", 40)).toEqual(["abcd", "efgh", "ij"]);
    });
    test("a line never gets wider than allowed", () => {
        const text = "Kirov reporting 基洛夫飞艇正在接近 the base, 准备好防空火力 now";
        for (const line of wrapText(measure, text, 90)) {
            expect(measure(line)).toBeLessThanOrEqual(90);
        }
    });
});
describe("colours", () => {
    test("ramps run from dark to light", () => {
        for (const ramp of Object.values(PixelRamps)) {
            const light = ramp.map((color) => {
                const { r, g, b } = new THREE.Color(color);
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            });
            expect(light).toEqual([...light].sort((a, b) => a - b));
        }
        expect(rampAt(PixelRamps.green, 0)).toBe(PixelRamps.green[0]);
        expect(rampAt(PixelRamps.green, 5)).toBe(PixelRamps.green[5]);
        expect(rampHex("#0b0e12")).toBe(0x0b0e12);
    });
    test("dark player colours become readable on the dark panels, light ones stay as they are", () => {
        const luminance = (style: string): number => {
            const { r, g, b } = new THREE.Color(style);
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const panel = luminance("#0b0e12");
        for (const style of ["#000000", "#00007f", "#7f0000", "#3f0f5f", "#1040c0"]) {
            expect((luminance(toReadableColor(style)) + 0.05) / (panel + 0.05)).toBeGreaterThanOrEqual(4.5);
        }
        expect(toReadableColor("#ffd966")).toBe("#ffd966");
    });
});
