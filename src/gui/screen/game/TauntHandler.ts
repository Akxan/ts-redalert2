import type { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { isTaunt, TAUNT_GAP_MILLIS } from '@/network/online/matchMessages';
import type { MatchSession, MatchTaunt } from '@/network/online/MatchSession';
import type { TauntPlayback } from './TauntPlayback';
/** More than the others demand, so that a line that hurries does not make them skip one. */
const SEND_GAP_MILLIS = TAUNT_GAP_MILLIS + 1000;
/** Taunts during a network match. Like the chat they go past the turns, and the own ones come back from the authority. */
export class TauntHandler {
    private readonly heardAt = new Map<number, number>();
    private sentAt = -Infinity;
    constructor(private readonly session: MatchSession, private readonly game: any, private readonly replayRecorder: ReplayRecorder | undefined, private readonly tauntsEnabled: {
        readonly value: boolean;
    }, private readonly tauntPlayback: Pick<TauntPlayback, 'playTaunt'>, private readonly mutedPlayers: ReadonlySet<string>, private readonly now: () => number = () => performance.now()) { }
    init(): void {
        this.session.onTaunt.subscribe(this.handleTaunt);
    }
    dispose(): void {
        this.session.onTaunt.unsubscribe(this.handleTaunt);
    }
    sendTaunt(tauntNo: number): void {
        const now = this.now();
        if (this.tauntsEnabled.value && this.session.isOnline && now - this.sentAt >= SEND_GAP_MILLIS) {
            this.sentAt = now;
            this.session.sendTaunt(tauntNo);
        }
    }
    private readonly handleTaunt = ({ from, tauntNo }: MatchTaunt): void => {
        const name = this.session.descriptor.gameOpts.humanPlayers[from]?.name, now = this.now();
        if (!this.tauntsEnabled.value || !isTaunt(tauntNo) || name === undefined || this.mutedPlayers.has(name) || now - (this.heardAt.get(from) ?? -Infinity) < TAUNT_GAP_MILLIS) {
            return;
        }
        const player = this.game.getPlayerByName(name);
        // Those who only watch have no country, and nobody to taunt.
        if (!player.country) {
            return;
        }
        this.heardAt.set(from, now);
        this.replayRecorder?.recordTaunt(this.game.currentTick, name, tauntNo);
        void this.tauntPlayback.playTaunt(player, tauntNo);
    };
}
