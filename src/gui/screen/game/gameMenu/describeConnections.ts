import { PlayerState } from '@/network/online/matchMessages';
import type { MatchSession } from '@/network/online/MatchSession';

export interface ConnectionInfo {
    name: string;
    status: 'Connected' | 'Disconnected';
    /** There and back; missing as long as nobody has measured it. */
    ping?: number;
}

/** Lines of all players of a network match, for the page with the players. */
export function describeConnections({ descriptor, players }: Pick<MatchSession, 'descriptor' | 'players'>): ConnectionInfo[] {
    return players.map(({ state, delayMillis }, slot) => ({
        name: descriptor.gameOpts.humanPlayers[slot].name,
        status: state === PlayerState.Away || state === PlayerState.Left || state === PlayerState.Dropped ? 'Disconnected' : 'Connected',
        ping: delayMillis || undefined,
    }));
}
