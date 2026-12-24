import type { BoxedVar } from "@/util/BoxedVar";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
/** A 4K screen and a half. A larger drawing buffer costs an old graphics card more than sharp text is worth. */
const MAX_BUFFER_PIXELS = 3840 * 2160 * 1.5;
/** Browsers do not report the ratio of an odd zoom level exactly. */
const TOLERANCE = 0.02;
export interface ViewSize {
    width: number;
    height: number;
    /** Size on the page per game pixel. */
    scale?: number;
}
let current = 1;
/** Drawing buffer pixels per game pixel in each direction. A whole number, so that pixel art stays even. */
export function getOutputScale(): number {
    return current;
}
/** As many pixels as the screen really shows, rounded up. */
export function computeOutputScale(devicePixelRatio: number, { width, height, scale = 1 }: ViewSize, limit: number): number {
    const shown = Math.ceil(devicePixelRatio * scale - TOLERANCE);
    const affordable = Math.floor(Math.sqrt(MAX_BUFFER_PIXELS / (width * height)));
    return Math.max(1, Math.min(shown, limit, affordable) || 1);
}
/** Notices what changes the output scale without changing the size of the game: another screen, another quality level. */
export class OutputScaleWatcher {
    private ratioQuery?: MediaQueryList;
    constructor(private window: Window, private getView: () => ViewSize, private profile: BoxedVar<QualityProfile>, private onChange: () => void) { }
    init(): void {
        this.refresh();
        this.watchRatio();
        this.profile.onChange.subscribe(this.check);
    }
    /** To be called whenever the size of the game changes, before anything is drawn for it. */
    refresh(): void {
        current = computeOutputScale(this.window.devicePixelRatio, this.getView(), this.profile.value.maxOutputScale);
    }
    dispose(): void {
        this.ratioQuery?.removeEventListener("change", this.handleRatioChange);
        this.profile.onChange.unsubscribe(this.check);
        // The test pages that may follow draw one pixel per game pixel.
        current = 1;
    }
    private watchRatio(): void {
        this.ratioQuery = this.window.matchMedia(`(resolution: ${this.window.devicePixelRatio}dppx)`);
        this.ratioQuery.addEventListener("change", this.handleRatioChange, { once: true });
    }
    private handleRatioChange = (): void => {
        // A query knows one ratio only.
        this.watchRatio();
        this.check();
    };
    /** Also to be called when the game keeps its size, but is shown larger or smaller on the page. */
    readonly check = (): void => {
        const before = current;
        this.refresh();
        if (current !== before) {
            this.onChange();
        }
    };
}
