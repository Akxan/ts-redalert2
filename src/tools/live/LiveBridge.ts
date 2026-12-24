import type { EventKind, LiveEvent, LiveStatus } from './liveEvents';
const API = '/api/live-interaction';
/** Milliseconds between two looks at the service. */
const POLL = 3000;
/** The local live service is not running, or something else answers in its place. */
export class NoServiceError extends Error {
}
interface Hearer {
    onStatus(status: LiveStatus): void;
    onEvent(event: LiveEvent): void;
    /** The service has been there and is gone. */
    onLoss(): void;
}
/** The way to the local program that listens to a broadcast (`bun run live:runtime`). Without it the page simulates the viewers itself. */
export class LiveBridge {
    private source?: EventSource;
    private timer?: number;
    private count = 0;
    constructor(private readonly hearer: Hearer) { }
    /** Whether the service has answered. */
    get isOpen(): boolean {
        return !!this.source;
    }
    /** Asks whether the service is there, and listens to it from then on. */
    async open(): Promise<boolean> {
        try {
            this.accept(await this.ask('status', undefined, 'GET'));
            return true;
        }
        catch (error) {
            if (!(error instanceof NoServiceError)) {
                console.warn('The live service answers with an error', error);
            }
            return false;
        }
    }
    /** @throws NoServiceError, or what the service has to complain about */
    async connect(wish: object): Promise<void> {
        this.accept(await this.ask('connect', wish));
    }
    async disconnect(): Promise<void> {
        this.accept(await this.ask('disconnect', {}));
    }
    /** Does as if a viewer had done something. */
    async simulate(kind: EventKind, details: object): Promise<void> {
        if (this.isOpen) {
            this.accept(await this.ask('mock', { kind, ...details }));
            return;
        }
        this.hearer.onEvent({ id: `page-${++this.count}`, kind, cmd: `MOCK_${kind.toUpperCase()}`, timestamp: Date.now(), ...details });
    }
    dispose(): void {
        window.clearInterval(this.timer);
        this.source?.close();
        this.source = undefined;
    }
    private accept(status: LiveStatus): void {
        if (!this.source) {
            this.listen();
        }
        this.hearer.onStatus(status);
    }
    private listen(): void {
        const source = this.source = new EventSource(`${API}/events`);
        source.addEventListener('status', ({ data }: MessageEvent) => this.hearer.onStatus(JSON.parse(data)));
        source.addEventListener('interaction', ({ data }: MessageEvent) => this.hearer.onEvent(JSON.parse(data)));
        source.onerror = () => this.lose();
        this.timer = window.setInterval(() => {
            this.ask('status', undefined, 'GET').then((status) => {
                if (this.source === source) {
                    this.hearer.onStatus(status);
                }
            }).catch(() => this.lose());
        }, POLL);
    }
    private lose(): void {
        if (this.source) {
            this.dispose();
            this.hearer.onLoss();
        }
    }
    private async ask(what: string, wish?: object, method = 'POST'): Promise<LiveStatus> {
        const response = await fetch(`${API}/${what}`, { method, ...wish ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(wish) } : {} }).catch(() => {
            throw new NoServiceError('no answer');
        });
        // Servers of web pages answer with a page of theirs to what they do not know.
        const answer = await response.json().catch(() => {
            throw new NoServiceError(`HTTP ${response.status}`);
        });
        if (!response.ok) {
            throw new Error(answer?.error || answer?.message || response.statusText);
        }
        return answer;
    }
}
