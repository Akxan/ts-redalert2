/** Milliseconds between two pictures of what stands still. Whoever judges the pace of the screen or of the graphics card takes no notice of gaps like this. */
const REST_GAP = 300;
/** The same for a match that goes on behind a menu: about as many pictures as it has turns. Through the menu nobody sees more of it. */
const DIMMED_GAP = 66;
/** So long everything goes on at full pace after the player has touched something, in milliseconds. */
const AWAKE = 1500, AWAKE_BEHIND_MENU = 500;
const PRESSES = ["pointerdown", "pointerup", "keydown", "wheel", "resize"] as const;
/** How still the match stands. */
export enum Stillness {
    /** It is being played. */
    None = 0,
    /** Paused, but the player may look around and give orders. */
    Paused = 1,
    /** Paused behind a menu, or while the player is elsewhere. */
    Covered = 2,
    /** It goes on, but the player reads a menu that lies over it: others play along, or a recording runs. */
    Dimmed = 3
}
interface Page {
    addEventListener(type: string, listener: (event: any) => void, options?: AddEventListenerOptions): void;
    removeEventListener(type: string, listener: (event: any) => void, options?: EventListenerOptions): void;
}
/**
 * A match that stands still looks the same in every picture. Whoever draws it a hundred times per second all the same keeps the
 * graphics card at full work for nothing. The canvas goes on showing the last picture by itself, so a few per second are enough
 * until the player touches something or the view moves. The turns of the match do not depend on it.
 */
export class PictureRest {
    private awakeUntil = 0;
    private lastPicture = -Infinity;
    private place = NaN;
    /** The last picture came after a rest: how long it took to come says nothing about the computer. */
    isCalm = false;
    /**
     * @param findStillness Asked for every picture
     * @param findPlace A number that changes when the view moves
     */
    constructor(private readonly page: Page, private readonly findStillness: () => Stillness, private readonly findPlace: () => number,
        private readonly now: () => number = () => performance.now()) { }
    init(): void {
        for (const type of PRESSES) {
            this.page.addEventListener(type, this.handlePress, { capture: true, passive: true });
        }
        this.page.addEventListener("pointermove", this.handleMove, { capture: true, passive: true });
    }
    dispose(): void {
        for (const type of PRESSES) {
            this.page.removeEventListener(type, this.handlePress, { capture: true });
        }
        this.page.removeEventListener("pointermove", this.handleMove, { capture: true });
    }
    /** Once per frame. @returns False if the last picture may stay a little longer */
    wantsPicture(): boolean {
        const stillness = this.findStillness(), now = this.now(), place = this.findPlace(), hasMoved = place !== this.place;
        this.place = place;
        if (hasMoved) {
            // The map may scroll without another touch, as long as the pointer stays at the edge.
            this.wake(now, AWAKE);
        }
        const isAwake = stillness === Stillness.None || now < this.awakeUntil;
        if (!isAwake && now - this.lastPicture < (stillness === Stillness.Dimmed ? DIMMED_GAP : REST_GAP)) {
            return false;
        }
        this.isCalm = !isAwake;
        this.lastPicture = now;
        return true;
    }
    private get isBehindMenu(): boolean {
        const stillness = this.findStillness();
        return stillness === Stillness.Covered || stillness === Stillness.Dimmed;
    }
    private wake(now: number, millis: number): void {
        this.awakeUntil = Math.max(this.awakeUntil, now + millis);
    }
    private readonly handlePress = (): void => {
        this.wake(this.now(), this.isBehindMenu ? AWAKE_BEHIND_MENU : AWAKE);
    };
    private readonly handleMove = ({ buttons }: PointerEvent): void => {
        // Behind a menu the pointer moves for the menu, unless it pulls at a slider whose effect is to be seen.
        if (buttons || !this.isBehindMenu) {
            this.handlePress();
        }
    };
}
