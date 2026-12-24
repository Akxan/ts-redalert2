/** Seconds ahead at which a fade turns round. What is changed for this very moment reaches the browser too late for some samples. */
const LEAD = 0.03;
/** Moves the loudness of what goes through it in straight lines, silent at first. */
export class Fader {
    readonly node: GainNode;
    private from = 0;
    private goal = 0;
    private start = 0;
    private end = 0;
    constructor(context: BaseAudioContext) {
        this.node = context.createGain();
        this.node.gain.value = 0;
    }
    /** Goes on from where it is, also in the middle of the last fade. */
    fade(goal: number, seconds: number): void {
        const { gain, context: { currentTime } } = this.node;
        const turn = currentTime + LEAD;
        const end = Math.max(turn, currentTime + seconds);
        const level = this.getLevel(turn);
        // The last line gets a new end before its old one goes. The other way round it would be torn for a moment, and that clicks.
        gain.linearRampToValueAtTime(level, turn);
        gain.cancelScheduledValues(turn + LEAD / 10);
        gain.linearRampToValueAtTime(goal, end);
        Object.assign(this, { from: level, goal, start: turn, end });
    }
    /** Worked out here, because not every browser tells the value of a gain that is on its way. */
    private getLevel(time: number): number {
        const { from, goal, start, end } = this;
        return time < end ? from + ((goal - from) * (time - start)) / (end - start) : goal;
    }
}
