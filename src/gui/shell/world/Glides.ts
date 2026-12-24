import { mix } from './geo';
type Numbers = Record<string, number>;
interface Glide {
    readonly target: Numbers;
    readonly from: Numbers;
    readonly to: Numbers;
    readonly length: number;
    readonly isQuick: boolean;
    /** Changes a value on the way, for example to fly higher in the middle of it. */
    readonly bend?: (values: Numbers, progress: number) => void;
    spent: number;
}
/** The first step of a movement in ms, however long the last picture is ago. */
const FIRST_STEP = 16;
const easeOut = (t: number): number => 1 - (1 - t) ** 3;
const easeInOut = (t: number): number => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
/** Moves numbers over some time. A newer call for the same numbers takes over from where they are now; nothing queues up. */
export class Glides {
    private readonly running: Glide[] = [];
    /** True while anything moves. */
    get isBusy(): boolean {
        return this.running.length > 0;
    }
    /** @param millis 0 = at once */
    start<T extends object>(target: T, to: Partial<Record<keyof T, number>>, millis: number, { isQuick = false, bend }: { isQuick?: boolean; bend?: (values: T, progress: number) => void } = {}): void {
        const values = target as unknown as Numbers, end = to as Numbers;
        for (let i = this.running.length - 1; i >= 0; i--) {
            if (this.running[i].target === values && Object.keys(end).some((key) => key in this.running[i].to)) {
                this.running.splice(i, 1);
            }
        }
        if (!(millis > 0)) {
            Object.assign(values, end);
            return;
        }
        const from: Numbers = {};
        for (const key of Object.keys(end)) {
            from[key] = values[key];
        }
        this.running.push({ target: values, from, to: { ...end }, length: millis, isQuick, bend: bend as Glide['bend'], spent: 0 });
    }
    /** How long the numbers of this object still move, in ms. */
    timeLeft(target: object): number {
        let left = 0;
        for (const glide of this.running) {
            if (glide.target === target) {
                left = Math.max(left, glide.length - glide.spent);
            }
        }
        return left;
    }
    /** @param onChange Hears which objects have other numbers now */
    advance(millis: number, onChange?: (target: object) => void): void {
        for (let i = 0; i < this.running.length; i++) {
            const glide = this.running[i];
            // It has begun somewhere between two pictures, not at the last one.
            glide.spent = Math.min(glide.length, glide.spent + (glide.spent ? millis : Math.min(millis, FIRST_STEP)));
            const progress = (glide.isQuick ? easeOut : easeInOut)(glide.spent / glide.length);
            for (const key in glide.to) {
                glide.target[key] = mix(glide.from[key], glide.to[key], progress);
            }
            glide.bend?.(glide.target, progress);
            onChange?.(glide.target);
            if (glide.spent >= glide.length) {
                this.running.splice(i--, 1);
            }
        }
    }
    /** Everything is where it was going to. */
    finish(onChange?: (target: object) => void): void {
        for (const glide of this.running) {
            glide.spent = glide.length;
        }
        this.advance(1, onChange);
    }
}
