/** A line that is shorter than this ends by itself and not because the paper did. */
const FULL = 55;
/** Paragraphs instead of lines of a fixed length, which would break in the middle in a narrow window. Not a word is changed; headings, points of a list and lines about rights stand apart. */
export function flow(text: string): string {
    return text.replace(/\r/g, '').split('\n').reduce<string[]>((lines, line) => {
        const last = lines[lines.length - 1] ?? '', goesOn = last.length >= FULL && !!line.trim() && !/^( {8,}| \S|- |\s*Copyright)/.test(line);
        return goesOn ? [...lines.slice(0, -1), `${last} ${line.trim()}`] : [...lines, line];
    }, []).join('\n');
}
/** The two files that go with the program, word for word. They are fetched when somebody wants to read them. */
export const legalTexts = {
    licence: async (): Promise<string> => flow((await import('../../../../../LICENSE?raw')).default),
    notice: async (): Promise<string> => flow((await import('../../../../../NOTICE?raw')).default),
};
export type LegalText = keyof typeof legalTexts;
