export const MUSIC_USES = ["menu", "loading", "battle", "victory", "defeat", "credits"] as const;
export type MusicUse = (typeof MUSIC_USES)[number];
/** One piece of our own music, as `index.json` describes it. */
export interface MusicPiece {
    readonly id: string;
    /** By language. */
    readonly title: Readonly<Record<string, string>>;
    readonly use: readonly MusicUse[];
    readonly seconds: number;
    /** The part that repeats, in seconds. Null for pieces that end. */
    readonly loop: readonly [start: number, end: number] | null;
    /** In dB, makes all pieces equally loud. */
    readonly gain: number;
}
/** Leaves out what cannot be played, so that one bad entry does not cost the others. */
export function readPieces(index: unknown): MusicPiece[] {
    if (!Array.isArray(index)) {
        throw new Error("The list of the music is broken");
    }
    return index.filter(isPiece).map(({ id, title, use, seconds, loop, gain }) => ({
        id, title: title ?? {}, use, seconds, loop: loop && loop[0] >= 0 && loop[1] > loop[0] ? loop : null, gain: Number(gain) || 0,
    }));
}
function isPiece(entry: any): entry is MusicPiece {
    return typeof entry?.id === "string" && Array.isArray(entry.use) && entry.use.some((use: MusicUse) => MUSIC_USES.includes(use));
}
/** In the language of the player, or in English. */
export function getTitle({ id, title }: MusicPiece, language: string): string {
    return title[language] ?? title.en ?? id;
}
