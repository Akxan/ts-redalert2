import { CancellationTokenSource, type CancellationToken } from '@puzzl/core/lib/async/cancellation';
import type { SideType } from '@/game/SideType';
interface Watched {
    isObserver?: boolean;
    country?: { side: SideType };
}
/** Whoever watches a player sees the side bar of that player's side. Its pictures have to be read first, until then the old frame stays. */
export class WatchedSide {
    private shown: SideType;
    private wanted: SideType;
    private isReading = false;
    private readonly end = new CancellationTokenSource();
    /**
     * @param home Side of the frame without a player
     * @param read Puts the pictures of a side in place of the others, false if there are none
     * @param show Has to build the frame at once, because only these pictures are there now
     */
    constructor(private readonly home: SideType, private readonly read: (side: SideType, token: CancellationToken) => Promise<boolean>, private readonly show: (side: SideType) => void) {
        this.shown = this.wanted = home;
    }
    follow(player?: Watched): void {
        this.wanted = (player?.isObserver ? undefined : player?.country?.side) ?? this.home;
        if (!this.isReading) {
            void this.change();
        }
    }
    /** Somebody who goes through all players quickly only waits for the last of them. */
    private async change(): Promise<void> {
        const { token } = this.end;
        this.isReading = true;
        try {
            while (this.wanted !== this.shown) {
                const side = this.wanted, isThere = await this.read(side, token);
                if (!isThere || token.isCancelled()) {
                    return;
                }
                this.shown = side;
                this.show(side);
            }
        }
        catch (error) {
            if (!token.isCancelled()) {
                console.warn('The side bar keeps its frame', error);
            }
        }
        finally {
            this.isReading = false;
        }
    }
    dispose(): void {
        this.end.cancel();
    }
}
