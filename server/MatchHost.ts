import { performance } from 'node:perf_hooks';
import { turnTiming } from '@/network/online/gameOptions';
import { MatchAuthority } from '@/network/online/MatchAuthority';
import { isGone, MatchOverReason } from '@/network/online/matchMessages';
import type { MatchDescriptor } from '@/network/online/protocol';
import type { Log } from './Log';
import type { Session } from './Session';
import type { Settings } from './Settings';

export interface MatchHostEvents {
    playerGone(playerId: string): void;
    ended(): void;
}

/** Runs one match on the clock of the server and connects its seats with the players. */
export class MatchHost {
    private readonly authority: MatchAuthority;
    private readonly beganAt = performance.now();
    private timer?: NodeJS.Timeout;

    constructor(
        private readonly descriptor: Omit<MatchDescriptor, 'localSlot'>, private readonly playerIds: readonly string[],
        private readonly roomId: string, settings: Settings, private readonly log: Log, private readonly events: MatchHostEvents,
    ) {
        this.authority = new MatchAuthority({
            timing: turnTiming(descriptor.gameOpts.gameSpeed),
            playerCount: playerIds.length,
            reconnectMillis: settings.reconnectSeconds * 1000,
            patienceMillis: settings.loadSeconds * 1000,
            events: {
                started: () => log.info('match.run', { room: roomId, loadSeconds: this.seconds() }),
                playerGone: (slot, reason) => {
                    log.info('match.player-gone', { room: roomId, seat: slot, reason: reason === 'left' ? reason : MatchOverReason[reason] });
                    events.playerGone(playerIds[slot]);
                },
                split: (turn) => log.warn('match.split', { room: roomId, turn }),
                paceChanged: (percent) => log.info('match.pace', { room: roomId, percent }),
            },
        }, performance.now());
        log.info('match.begin', { room: roomId, players: playerIds.length, speed: descriptor.gameOpts.gameSpeed });
        this.run();
    }

    /** Everybody has loaded and the turns follow each other. */
    get isRunning(): boolean {
        return this.authority.isRunning;
    }

    /** Sends the match to a player and opens his seat; false when he no longer has one. */
    connect(session: Session): boolean {
        const slot = this.playerIds.indexOf(session.id);
        if (slot < 0 || isGone(this.authority.getState(slot))) {
            return false;
        }
        session.send({ type: 'match', match: { ...this.descriptor, localSlot: slot, taunts: true } });
        this.authority.connect(slot, {
            send: (bytes) => session.sendBytes(bytes),
            get writable() {
                return session.writable;
            },
        });
        return true;
    }

    disconnect(session: Session): void {
        this.withSlot(session, (slot) => this.authority.disconnect(slot, performance.now()));
    }

    receive(session: Session, bytes: Uint8Array): void {
        this.withSlot(session, (slot) => this.authority.receive(slot, bytes, performance.now()));
    }

    flush(session: Session): void {
        this.withSlot(session, (slot) => this.authority.flush(slot));
    }

    leave(session: Session): void {
        this.withSlot(session, (slot) => this.authority.leave(slot));
    }

    remove(session: Session, reason: MatchOverReason): void {
        this.withSlot(session, (slot) => this.authority.remove(slot, reason));
    }

    stop(): void {
        this.authority.stop(MatchOverReason.ServerStopped);
        this.end();
    }

    private readonly run = (): void => {
        const next = this.advance();
        if (this.authority.isOver) {
            this.end();
        }
        else {
            this.timer = setTimeout(this.run, Math.max(0, next - performance.now()));
        }
    };

    /** An error costs this match, but not the others on the server. */
    private advance(): number {
        try {
            return this.authority.update(performance.now());
        }
        catch (error) {
            this.log.error('match.failed', error);
            this.authority.stop(MatchOverReason.ServerStopped);
            return Infinity;
        }
    }

    private end(): void {
        clearTimeout(this.timer);
        this.log.info('match.end', { room: this.roomId, turns: this.authority.closedTurns, seconds: this.seconds() });
        this.events.ended();
    }

    private seconds(): number {
        return Math.round((performance.now() - this.beganAt) / 1000);
    }

    private withSlot(session: Session, action: (slot: number) => void): void {
        const slot = this.playerIds.indexOf(session.id);
        if (slot >= 0) {
            action(slot);
        }
    }
}
