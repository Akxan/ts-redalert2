import { CsfFile } from './CsfFile';
import { sprintf } from 'sprintf-js';
type Table = {
    [key: string]: string;
};
/** `TS:GfxEffectsUltra` becomes `Gfx effects ultra`: still readable if no table has the text. */
export function readKey(key: string): string {
    const words = key.replace(/^.*:(?=.)/, '').replace(/_/g, ' ').replace(/([a-z\d])([A-Z])(?=[a-z])/g, (_match, end: string, start: string) => `${end} ${start.toLowerCase()}`).trim();
    return words ? words[0].toUpperCase() + words.slice(1) : key;
}
/** sprintf writes 1.5 in every language. Languages with a comma get the finished number instead of the value. */
function writeDecimals(template: string, args: any[], locale: string): [
    string,
    any[]
] {
    const values = [...args];
    let next = 0;
    const text = template.replace(/%%|%(?:(\d+)\$)?([-+0 ]*\d*)(?:\.(\d+))?([a-zA-Z])/g, (found, place: string | undefined, flags: string, digits: string | undefined, kind: string) => {
        if (found === '%%') {
            return found;
        }
        const index = place ? Number(place) - 1 : next++;
        // The overlay of a map has a number or a name, and sprintf refuses a name for %d.
        if (kind === 'd' && typeof args[index] === 'string' && isNaN(Number(args[index]))) {
            return `%${place ? `${place}$` : ''}s`;
        }
        if (kind !== 'f' || digits === undefined || flags || typeof args[index] !== 'number') {
            return found;
        }
        values[index] = args[index].toLocaleString(locale, { minimumFractionDigits: Number(digits), maximumFractionDigits: Number(digits), useGrouping: false });
        return `%${place ? `${place}$` : ''}s`;
    });
    return [text, values];
}
export class Strings {
    /** The language of the texts and its country, as in `zh-CN`. */
    public locale = 'en-US';
    private data: Table = {};
    /** Answers for texts this language lacks. */
    private fallback: Table = {};
    private readonly reported = new Set<string>();
    constructor(source?: CsfFile | Table) {
        if (source) {
            if (source instanceof CsfFile) {
                this.fromCsf(source);
            }
            else if (typeof source === 'object') {
                this.fromJson(source);
            }
        }
    }
    public fromCsf(csfFile: CsfFile): void {
        this.fromJson(csfFile.data);
    }
    public fromJson(jsonData: Table): void {
        for (const key of Object.keys(jsonData)) {
            this.setValue(key, this.sanitizeValue(jsonData[key]));
        }
    }
    /** Texts of another language, better than none. */
    public setFallback(jsonData: Table): void {
        this.fallback = {};
        for (const key of Object.keys(jsonData)) {
            this.fallback[key.toLowerCase()] = this.sanitizeValue(jsonData[key]);
        }
    }
    /** A damaged table must not stop the game: what is no text counts as missing. */
    private sanitizeValue(value: unknown): string {
        return typeof value === 'string' ? value.replace(/%hs/g, "%s") : "";
    }
    /** An empty text counts as missing and does not hide one that is there. */
    public setValue(key: string, value: string): void {
        const id = key.toLowerCase();
        this.data[id] = value || this.data[id] || value;
    }
    public has(key: string): boolean {
        const id = key.toLowerCase();
        return !!(this.data[id] || this.fallback[id]);
    }
    public get(key: string, ...args: any[]): string {
        const name = String(key), id = name.toLowerCase();
        const value = this.data[id] || this.fallback[id];
        if (value) {
            if (!this.data[id]) {
                this.report(id, `[Strings] "${name}" has no text in ${this.locale}, another language answers`);
            }
            return args.length ? this.fill(id, value, args) : value;
        }
        if ((/^NOSTR:/i).test(name)) {
            return name.replace(/^NOSTR:/i, "");
        }
        this.report(id, `[Strings] String with name "${name}" not found`);
        return readKey(name);
    }
    /** A slip in one table must not end a match. */
    private fill(id: string, template: string, args: any[]): string {
        try {
            const [text, values] = writeDecimals(template, args, this.locale);
            return sprintf(text, ...values);
        }
        catch (error) {
            this.report(id, `[Strings] "${id}" cannot be filled in: ${(error as Error).message}`);
            return template;
        }
    }
    /** Once for every text: some are asked for in every picture. */
    private report(id: string, message: string): void {
        if (!this.reported.has(id)) {
            this.reported.add(id);
            console.warn(message);
        }
    }
    public getKeys(): string[] {
        return Object.keys(this.data);
    }
}
