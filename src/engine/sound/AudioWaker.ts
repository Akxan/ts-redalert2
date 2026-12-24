import type { BoxedVar } from "../../util/BoxedVar";
/** What browsers take for a sign that the player wants to hear something. */
const GESTURES = ["pointerdown", "pointerup", "touchend", "keydown"] as const;
/** Wakes the audio with the first click, touch or key. Before that no browser lets a page be heard. */
export class AudioWaker {
    /** @param unlock Called within every gesture until sound can be heard */
    constructor(private context: AudioContext, private isAwake: BoxedVar<boolean>, private unlock: () => void, private target: EventTarget = window) {
        context.addEventListener("statechange", this.follow);
        this.follow();
    }
    dispose(): void {
        this.context.removeEventListener("statechange", this.follow);
        this.ignoreGestures();
        this.isAwake.value = false;
    }
    /** Also comes when the system takes the audio away, as phones do for a call. */
    private follow = (): void => {
        const isAwake = this.context.state === "running";
        if (isAwake) {
            this.ignoreGestures();
        }
        else {
            GESTURES.forEach((name) => this.target.addEventListener(name, this.wake, true));
        }
        this.isAwake.value = isAwake;
    };
    private ignoreGestures(): void {
        GESTURES.forEach((name) => this.target.removeEventListener(name, this.wake, true));
    }
    private wake = (): void => {
        // Stays open until the browser accepts a gesture, so there is nothing to wait for.
        this.context.resume().catch((error) => console.warn("The audio cannot be started", error));
        this.unlock();
    };
}
