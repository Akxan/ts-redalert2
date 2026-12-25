/** No screen counts as faster than this, and none as slower, in milliseconds between two pictures. */
const FASTEST = 4, SLOWEST = 20;
/** Nearly every screen shows at least so many. Holds as long as nobody could see more than the pace of a busy card. */
const USUAL = 1000 / 60;
/** Frames whose gaps are compared, and the share of them that is taken for the shortest. */
const FRAMES = 60, SHORT_GAPS = 0.2;
/** A page that is drawn more slowly than before for so many windows in a row has moved to a slower screen. */
const PATIENCE = 6;
/**
 * How often the screen can show a new picture. A match that keeps the graphics card busy never gets to see it: then the gaps between
 * its frames are those of the card. So the menus count too, and the shortest gaps ever seen hold as long as the card may be to blame.
 */
export class ScreenRate {
    private readonly gaps: number[] = [];
    private lastTime?: number;
    private known?: number;
    private slowWindows = 0;
    /** The match draws only every so many pictures of the screen, see `FramePacer`. */
    every = 1;
    /** It is the machine that cannot show all of them, and not the player who does not want them. */
    isShort = false;
    /** Milliseconds between two pictures of the screen, undefined as long as nobody has looked. */
    get gap(): number | undefined {
        return this.known;
    }
    /**
     * Once per picture of the screen, also when nothing is drawn for it.
     * @param isCardBusy The graphics card may be the reason for long gaps
     */
    addFrame(timestamp: number, isCardBusy: boolean): void {
        const { gaps } = this, gap = timestamp - (this.lastTime ?? timestamp);
        this.lastTime = timestamp;
        if (gap <= 0 || gap > 250 || gaps.push(gap) < FRAMES) {
            return;
        }
        // The first look at a card that is too slow would take its pace for that of the screen, and nothing would ever count as too slow.
        const usual = Math.min(this.known === undefined && isCardBusy ? USUAL : SLOWEST, Math.max(FASTEST, gaps.sort((a, b) => a - b)[Math.floor(FRAMES * SHORT_GAPS)]));
        gaps.length = 0;
        if (this.known === undefined || usual < this.known * 1.1) {
            this.known = usual;
            this.slowWindows = 0;
        }
        else if (isCardBusy) {
            this.slowWindows = 0;
        }
        else if (++this.slowWindows >= PATIENCE) {
            this.known = usual;
            this.slowWindows = 0;
        }
    }
}
let screenRate: ScreenRate | undefined;
export function getScreenRate(): ScreenRate {
    return (screenRate ??= new ScreenRate());
}
