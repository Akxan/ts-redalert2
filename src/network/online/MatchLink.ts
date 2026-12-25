import type { IEvent } from '@/util/event';

/**
 * Carries the messages of one match between a player and the authority of the match. The session above it
 * is the same for the server and for the direct mode of a local network.
 */
export interface MatchLink {
    readonly isOpen: boolean;
    readonly onOpen: IEvent<unknown, void>;
    readonly onBroken: IEvent<unknown, void>;
    readonly onMessage: IEvent<unknown, Uint8Array>;
    /** What is sent while the line is broken is lost; the session repeats what matters once it is open again. */
    send(message: Uint8Array): void;
    /** Cuts a line that delivers nonsense; it opens again by itself. */
    reset(): void;
    /** The match is over for this player. */
    close(): void;
}
