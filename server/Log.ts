type Level = 'info' | 'warn' | 'error';
type Fields = Record<string, string | number | boolean | undefined>;

/**
 * One line per event for the journal of the system. Only numbers and identifiers of rooms: names, addresses
 * and chat of the players never get here.
 */
export class Log {
    constructor(private readonly write: (line: string) => void = (line) => console.log(line)) { }

    info(event: string, fields?: Fields): void {
        this.line('info', event, fields);
    }

    warn(event: string, fields?: Fields): void {
        this.line('warn', event, fields);
    }

    /** Unexpected errors come with their stack: they are defects of the server, not of a player. */
    error(event: string, error: unknown): void {
        this.line('error', event, { error: error instanceof Error ? error.stack ?? error.message : String(error) });
    }

    private line(level: Level, event: string, fields: Fields = {}): void {
        const details = Object.entries(fields)
            .filter(([, value]) => value !== undefined)
            .map(([name, value]) => ` ${name}=${typeof value === 'string' && /[\s"]/.test(value) ? JSON.stringify(value) : value}`)
            .join('');
        this.write(`${new Date().toISOString()} ${level} ${event}${details}`);
    }
}
