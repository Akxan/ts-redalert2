import { expect, test } from "bun:test";
import { Fader } from "@/engine/sound/Fader";
import { FakeContext } from "../vfx/fakeAudio";

function createFader() {
    const context = new FakeContext();
    const fader = new Fader(context as unknown as BaseAudioContext);
    const gain = fader.node.gain as unknown as ReturnType<FakeContext["createGain"]>["gain"];
    return { context, fader, gain };
}
test("is silent at first and rises in a straight line", () => {
    const { fader, gain } = createFader();
    expect(gain.at(0)).toBe(0);
    fader.fade(0.8, 2);
    expect(gain.at(0)).toBe(0);
    expect(gain.at(1)).toBeCloseTo(0.4, 1);
    expect(gain.at(5)).toBeCloseTo(0.8);
});
test("turns round in the middle of a fade without a jump, in browsers that do not tell the value on the way, too", () => {
    const { context, fader, gain } = createFader();
    fader.fade(1, 1);
    Object.defineProperty(gain, "value", { get: () => 0 });
    context.advance(0.6);
    fader.fade(0, 1);
    expect(gain.at(0.6)).toBeCloseTo(0.6, 1);
    expect(gain.at(1.1)).toBeCloseTo(0.3, 1);
    context.advance(0.5);
    fader.fade(1, 1);
    expect(gain.at(1.1)).toBeCloseTo(0.3, 1);
    expect(gain.at(3)).toBe(1);
});
test("never tears the line, not even between two of its orders to the browser", () => {
    const { context, fader, gain } = createFader();
    fader.fade(1, 1);
    context.advance(0.5);
    const { currentTime } = context;
    const line = [0, 0.01, 0.02].map((ahead) => gain.at(currentTime + ahead));
    const seen: number[][] = [];
    for (const name of ["linearRampToValueAtTime", "cancelScheduledValues", "setValueAtTime"] as const) {
        const original = gain[name].bind(gain) as (...values: number[]) => void;
        gain[name] = (...values: number[]) => {
            original(...values);
            seen.push([0, 0.01, 0.02].map((ahead) => gain.at(currentTime + ahead)));
        };
    }
    fader.fade(0, 1);
    expect(seen.length).toBeGreaterThan(1);
    seen.flat().forEach((value, i) => expect(value).toBeCloseTo(line[i % line.length], 6));
});
test("takes several orders at the same moment and keeps to the last one", () => {
    const { context, fader, gain } = createFader();
    fader.fade(1, 1);
    context.advance(0.5);
    const level = gain.at(0.5);
    fader.fade(0, 1);
    fader.fade(1, 2);
    fader.fade(0.2, 1);
    expect(gain.at(0.5)).toBeCloseTo(level, 6);
    expect(gain.at(0.54)).toBeCloseTo(level, 1);
    expect(gain.at(1.5)).toBeCloseTo(0.2, 6);
    expect(gain.at(9)).toBeCloseTo(0.2, 6);
});
test("fades from the full level after a long time", () => {
    const { context, fader, gain } = createFader();
    fader.fade(0.5, 1);
    context.advance(100);
    fader.fade(0, 2);
    expect(gain.at(100)).toBe(0.5);
    expect(gain.at(101)).toBeCloseTo(0.25, 1);
    expect(gain.at(102)).toBe(0);
});
