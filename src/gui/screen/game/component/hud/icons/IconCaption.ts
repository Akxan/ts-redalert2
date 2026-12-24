import { getLocale } from "@/language/languages";
/** Lettering sizes in game pixels, from the usual one to the one for names that need two lines. */
const SIZES = [10.5, 9.5, 9];
const TWO_LINE_SIZE = 8.5;
/** Letters may be drawn this much narrower than they are. */
const MIN_SQUEEZE = 0.84;
export interface Caption {
    lines: string[];
    size: number;
}
/** Width of a text in the lettering of the icons at a size in game pixels. */
export type CaptionMeasure = (text: string, size: number) => number;
/** Fits the name of a unit into the band of its icon: in one line, else in two, and only then shortened. */
export function fitCaption(measure: CaptionMeasure, name: string, width: number): Caption {
    const text = name.replace(/\s+/g, " ").trim();
    const room = width / MIN_SQUEEZE;
    const size = SIZES.find((candidate) => measure(text, candidate) <= room);
    if (size !== undefined) {
        return { lines: [text], size };
    }
    const lines = splitInTwo((part) => measure(part, TWO_LINE_SIZE), text);
    return { lines: lines.map((line) => shorten((part) => measure(part, TWO_LINE_SIZE), line, room)), size: TWO_LINE_SIZE };
}
/** Breaks between two words where the longer line gets shortest. */
function splitInTwo(measure: (text: string) => number, text: string): string[] {
    const cuts = findWordStarts(text).map((at) => [text.slice(0, at).trimEnd(), text.slice(at)]);
    const longest = (lines: string[]): number => Math.max(...lines.map(measure));
    return cuts.length ? cuts.reduce((a, b) => (longest(b) < longest(a) ? b : a)) : [text];
}
/** Chinese has no spaces, but browsers know its words. */
function findWordStarts(text: string): number[] {
    if (!/\s/.test(text) && typeof Intl.Segmenter === "function") {
        const words = [...new Intl.Segmenter(getLocale(), { granularity: "word" }).segment(text)];
        return words.slice(1).map(({ index }) => index);
    }
    return [...text.matchAll(/\s\S/g)].map(({ index }) => index + 1);
}
function shorten(measure: (text: string) => number, text: string, room: number): string {
    if (measure(text) <= room) {
        return text;
    }
    let end = text.length - 1;
    while (end > 1 && measure(text.slice(0, end) + "…") > room) {
        end--;
    }
    return text.slice(0, end).trimEnd() + "…";
}
