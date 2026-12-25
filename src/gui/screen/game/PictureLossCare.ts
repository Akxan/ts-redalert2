import { getGraphicsHealth, GraphicsState, type GraphicsHealth, type UnseenMatch } from '@/engine/gfx/recovery/GraphicsHealth';
import type { SilenceReason } from '@/engine/sound/AudioSystem';
interface CareParts {
    /** Nobody else takes part, so the match stands still while nothing can be seen. */
    isHeld: boolean;
    pointer: { lock(): void; unlock(): void; getUserLockMode(): boolean };
    sound?: { audioSystem: { setMuted(isMuted: boolean, reason: SilenceReason): void } };
    isMenuOpen(): boolean;
    /** Stores what the match has recorded so far. */
    save?(): Promise<void>;
    health?: GraphicsHealth;
}
/** Looks after a match while the graphics card is gone. The animation loop itself holds it. */
export class PictureLossCare {
    private readonly health: GraphicsHealth;
    private readonly match: UnseenMatch;
    private hasReleasedPointer = false;
    private isMuted = false;
    constructor(private readonly parts: CareParts) {
        this.health = parts.health ?? getGraphicsHealth();
        this.match = this.health.match = { isHeld: parts.isHeld, isSaved: false };
        this.health.state.onChange.subscribe(this.handleChange);
    }
    dispose(): void {
        this.health.state.onChange.unsubscribe(this.handleChange);
        this.setMuted(false);
        if (this.health.match === this.match) {
            this.health.match = undefined;
        }
    }
    private readonly handleChange = (state: GraphicsState): void => {
        const { pointer, isHeld, isMenuOpen } = this.parts;
        if (state === GraphicsState.Lost) {
            this.save();
        }
        else if (state === GraphicsState.Blocked) {
            // The player needs the mouse for the notice.
            this.hasReleasedPointer = pointer.getUserLockMode();
            pointer.unlock();
            this.setMuted(isHeld);
        }
        else {
            this.setMuted(false);
            if (this.hasReleasedPointer && !isMenuOpen()) {
                pointer.lock();
            }
            this.hasReleasedPointer = false;
        }
    };
    private save(): void {
        this.match.isSaved = false;
        this.parts.save?.().then(() => {
            this.match.isSaved = true;
        }).catch((error) => console.error('The recording of the match so far could not be stored', error));
    }
    private setMuted(isMuted: boolean): void {
        if (isMuted !== this.isMuted) {
            this.isMuted = isMuted;
            this.parts.sound?.audioSystem.setMuted(isMuted, 'picture');
        }
    }
}
