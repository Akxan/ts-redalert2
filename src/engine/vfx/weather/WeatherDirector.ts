import { TheaterType } from "@/engine/TheaterType";
import { WeatherMode } from "@/performance/quality/VisualQuality";
import type { VfxRandom } from "../core/VfxRandom";
import { WeatherKind } from "../WeatherInfo";
import { describeAir, getOutlook, getPhaseSeconds, getPinnedKind, getStrongest, type Air } from "./climate";
/** Clouds draw in and clear up over the better part of a minute. */
const CHANGE_SECONDS = [28, 50] as const;
/** How strong the first weather of a match is at its start, and seconds until it is at its full strength. */
const FIRST_STRENGTH = 0.25;
const FIRST_SECONDS = 40;
/** The player just picked something else and wants to see it. */
const PICKED_SECONDS = 8;
const SWITCHED_OFF_SECONDS = 4;
const PICKED_STRENGTH = [0.55, 1] as const;
const WEAKEST = 0.2;
const SUN_BREAK_SECONDS = 28;
/** From this point of a change on it counts as the new weather. */
const TURNING_POINT = 0.4;
interface Phase {
    kind: WeatherKind;
    /** 0 to 1 */
    strength: number;
}
/** Decides what the weather does: which kind, how strong and for how long, with smooth changes in between. */
export class WeatherDirector {
    /** What is in the air right now. */
    readonly air: Air;
    /** 0 to 1, warm light between the clouds after rain. */
    sunBreak = 0;
    private phase: Phase;
    private previous: Phase;
    private origin: Air;
    private target: Air;
    private secondsLeft: number;
    private changeSeconds = 0;
    private progress = 1;
    /** The kinds of this match so far. */
    private past: WeatherKind[] = [];
    constructor(private random: VfxRandom, private theater: TheaterType, private mode: WeatherMode) {
        this.phase = this.previous = this.pickPhase();
        this.past.push(this.phase.kind);
        this.target = this.describe(this.phase);
        this.origin = this.describe({ ...this.phase, strength: this.phase.strength * FIRST_STRENGTH });
        this.air = { ...this.origin };
        this.changeSeconds = FIRST_SECONDS;
        this.progress = 0;
        this.secondsLeft = random.range(...getPhaseSeconds(this.phase.kind));
    }
    get isOn(): boolean {
        return this.mode !== WeatherMode.Off;
    }
    get kind(): WeatherKind {
        return this.isOn ? this.current.kind : WeatherKind.Clear;
    }
    /** 0 to 1, falls and rises again while the weather changes. */
    get intensity(): number {
        const { progress } = this;
        if (this.previous === this.phase) {
            return this.isOn ? this.phase.strength * (FIRST_STRENGTH + (1 - FIRST_STRENGTH) * ease(progress)) : 0;
        }
        const share = progress < TURNING_POINT ? 1 - progress / TURNING_POINT : (progress - TURNING_POINT) / (1 - TURNING_POINT);
        return this.isOn ? this.current.strength * ease(share) : 0;
    }
    /** Follows the setting of the player. */
    setMode(mode: WeatherMode): void {
        if (mode !== this.mode) {
            this.mode = mode;
            const { kind, strength } = this.pickPhase();
            this.change(kind, strength, mode === WeatherMode.Off ? SWITCHED_OFF_SECONDS : PICKED_SECONDS);
        }
    }
    /** @param strength 0 to 1 */
    change(kind: WeatherKind, strength: number, seconds: number = this.random.range(...CHANGE_SECONDS)): void {
        this.previous = this.current;
        this.phase = { kind, strength };
        this.past.push(kind);
        this.origin = { ...this.air };
        this.target = this.describe(this.phase);
        this.changeSeconds = seconds;
        this.progress = 0;
        this.secondsLeft = this.random.range(...getPhaseSeconds(kind));
        if (!this.isOn) {
            this.sunBreak = 0;
        }
        else if (this.origin.rain > 0.15 && !this.target.rain && !this.target.fog) {
            this.sunBreak = 1;
        }
    }
    /** @param seconds Match time, 0 while paused */
    update(seconds: number): void {
        if (seconds <= 0) {
            return;
        }
        if (this.progress < 1) {
            this.progress = Math.min(1, this.progress + seconds / this.changeSeconds);
            const share = ease(this.progress);
            for (const key of Object.keys(this.air) as (keyof Air)[]) {
                this.air[key] = this.origin[key] + (this.target[key] - this.origin[key]) * share;
            }
            return;
        }
        this.sunBreak = Math.max(0, this.sunBreak - seconds / SUN_BREAK_SECONDS);
        this.secondsLeft -= seconds;
        if (this.secondsLeft <= 0 && this.isOn) {
            const { kind, strength } = this.pickPhase();
            this.change(kind, strength);
        }
    }
    private get current(): Phase {
        return this.progress < TURNING_POINT ? this.previous : this.phase;
    }
    private describe({ kind, strength }: Phase): Air {
        return this.isOn ? describeAir(kind, strength, this.theater) : describeAir(WeatherKind.Clear, 0, this.theater);
    }
    private pickPhase(): Phase {
        const { random, theater } = this;
        const pinned = getPinnedKind(this.mode);
        if (pinned !== undefined && theater !== TheaterType.Lunar) {
            return { kind: pinned, strength: random.range(...PICKED_STRENGTH) };
        }
        const outlook = getOutlook(theater, this.past);
        let rest = random.next() * outlook.reduce((sum, [, weight]) => sum + weight, 0);
        const [kind] = outlook.find(([, weight]) => (rest -= weight) < 0) ?? outlook[0];
        return { kind, strength: random.range(WEAKEST, 1) * getStrongest(theater, kind) };
    }
}
function ease(t: number): number {
    return t * t * (3 - 2 * t);
}
