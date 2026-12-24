import { clamp, mix } from './geo';
type Numbers = Record<string, number>;
interface Glide {
    readonly target: Numbers;
    readonly from: Numbers;
    /** Only what no newer movement has taken over. */
    readonly to: Numbers;
    /** What the speed from before adds on the way. */
    readonly push: Numbers;
    /** Change per ms with the last picture. */
    readonly speed: Numbers;
    readonly length: number;
    /** Changes a value on the way, for example to fly higher in the middle of it. */
    readonly bend?: (values: Numbers, progress: number) => void;
    spent: number;
}
/** The first step of a movement in ms, however long the last picture is ago. */
const FIRST_STEP = 16;
/**
 * Moves numbers over some time, with a soft start and a soft end. A newer call for the same numbers takes over from where they are now
 * and with the speed they have, so nothing jerks and nothing queues up; an older one goes on with what the newer one does not touch.
 */
export class Glides {
    private readonly running: Glide[] = [];
    /** True while anything moves. */
    get isBusy(): boolean {
        return this.running.length > 0;
    }
    /** @param millis 0 = at once */
    start<T extends object>(target: T, to: Partial<Record<keyof T, number>>, millis: number, bend?: (values: T, progress: number) => void): void {
        const values = target as unknown as Numbers, end = { ...to } as Numbers, from: Numbers = {}, push: Numbers = {}, speed: Numbers = {}, { running } = this;
        for (const key in end) {
            const way = end[key] - values[key], run = (running.find((glide) => glide.target === values && key in glide.to)?.speed[key] ?? 0) * millis;
            from[key] = values[key];
            speed[key] = 0;
            // Not so fast that it would swing far beyond its end.
            push[key] = way > 0 ? clamp(run, -way, way * 3) : clamp(run, way * 3, -way);
        }
        for (let i = running.length - 1; i >= 0; i--) {
            if (running[i].target === values) {
                for (const key in end) {
                    delete running[i].to[key];
                }
                if (!Object.keys(running[i].to).length) {
                    running.splice(i, 1);
                }
            }
        }
        if (millis > 0) {
            running.push({ target: values, from, to: end, push, speed, length: millis, bend: bend as Glide['bend'], spent: 0 });
        }
        else {
            Object.assign(values, end);
        }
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
        if (!(millis > 0)) {
            return;
        }
        for (let i = 0; i < this.running.length; i++) {
            const glide = this.running[i], { target, from, to, push, speed, length } = glide, before = glide.spent;
            // It has begun somewhere between two pictures, not at the last one.
            glide.spent = Math.min(length, before + (before ? millis : Math.min(millis, FIRST_STEP)));
            const t = glide.spent / length, gone = glide.spent - before, progress = t * t * (3 - 2 * t), late = t * (1 - t) ** 2;
            for (const key in to) {
                // The old value for now, the speed below.
                speed[key] = target[key];
                target[key] = mix(from[key], to[key], progress) + late * push[key];
            }
            glide.bend?.(target, progress);
            for (const key in to) {
                speed[key] = (target[key] - speed[key]) / gone;
            }
            onChange?.(target);
            if (glide.spent >= length) {
                this.running.splice(i--, 1);
            }
        }
    }
    /** Everything is where it was going to. */
    finish(onChange?: (target: object) => void): void {
        for (const glide of this.running) {
            glide.spent = Math.max(glide.length - 1, 0.001);
        }
        this.advance(1, onChange);
    }
}
