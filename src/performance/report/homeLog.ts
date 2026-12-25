/** Letters that the computer of the household writes down of a line. */
const LINE = 580;
const PATH = '/lan-log';
/** Whoever does not answer so many times in a row is not asked again. */
const MOST_REFUSALS = 2;
/**
 * True for this computer and for addresses that exist only inside of a home or an office. Names do not count: nobody can see where they lead.
 */
export function isHomeAddress(hostname: string): boolean {
    const name = hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (name === 'localhost' || name === '::1') {
        return true;
    }
    if (/^f[cd][0-9a-f]{2}:|^fe[89ab][0-9a-f]:/.test(name)) {
        return true;
    }
    const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(name)?.slice(1).map(Number);
    if (!parts || parts.some((part) => part > 255)) {
        return false;
    }
    const [a, b] = parts;
    return a === 127 || a === 10 || a === 192 && b === 168 || a === 172 && b >= 16 && b <= 31 || a === 169 && b === 254;
}
/** A page under development has nobody who listens. */
const isDeveloped = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV;
/**
 * Tells the computer of the household that serves the game how it runs on this device. Only that one: the lines go to where the page itself
 * comes from, and only if that is an address of the home network. A page from the internet never sends anything.
 */
export class HomeLog {
    private readonly lines: string[] = [];
    private refusals = 0;
    private readonly isOn: boolean;
    constructor(hostname = isDeveloped ? '' : globalThis.location?.hostname ?? '', private readonly send: typeof fetch | undefined = globalThis.fetch?.bind(globalThis)) {
        this.isOn = isHomeAddress(hostname);
    }
    /** @param seconds Since the match began */
    tell(seconds: number, what: string, facts: object): void {
        if (this.isOn && this.refusals < MOST_REFUSALS) {
            this.lines.push(`${seconds}s FRAMES ${what} ${JSON.stringify(facts)}`.slice(0, LINE));
        }
    }
    flush(): void {
        if (!this.lines.length || !this.send) {
            return;
        }
        this.send(PATH, { method: 'POST', body: this.lines.splice(0).join('\n'), keepalive: true, credentials: 'omit' })
            .then(({ ok }) => { this.refusals = ok ? 0 : this.refusals + 1; })
            .catch(() => { this.refusals++; });
    }
}
