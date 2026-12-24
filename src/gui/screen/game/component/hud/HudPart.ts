import { reportFailure } from "@/engine/gfx/pixel/reportFailure";
import { UiComponent, type UiComponentProps } from "@/gui/jsx/UiComponent";
/**
 * HUD component whose per-frame code cannot end a match: after an exception the broken stage stands still.
 * `animate` holds what the player cannot do without, `decorate` whatever lies on top of it.
 */
export abstract class HudPart<T extends UiComponentProps = UiComponentProps> extends UiComponent<T> {
    private hasFailed = false;
    private isPlain = false;
    onFrame(now: number): void {
        if (this.hasFailed) {
            return;
        }
        if (!this.attempt(this.animate, now)) {
            this.hasFailed = true;
        }
        else if (this.decorate && !this.isPlain && !this.attempt(this.decorate, now)) {
            this.isPlain = true;
            this.clearDecoration?.();
        }
    }
    protected abstract animate(now: number): void;
    protected decorate?(now: number): void;
    /** Takes away what a broken `decorate` has left on the screen. */
    protected clearDecoration?(): void;
    private attempt(stage: (now: number) => void, now: number): boolean {
        try {
            stage.call(this, now);
            return true;
        }
        catch (error) {
            reportFailure("HUD part", error);
            return false;
        }
    }
}
