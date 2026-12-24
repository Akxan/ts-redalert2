import type { Strings } from '@/data/Strings';
import type { QualityManager, QualityStep } from '@/performance/quality/QualityManager';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
/** What the options call the levels. */
export const TIER_LABELS: Record<QualityTier, string> = {
    [EffectsQuality.Minimal]: 'TS:GfxEffectsMinimal',
    [EffectsQuality.Low]: 'TS:GfxQualityLow',
    [EffectsQuality.Medium]: 'TS:GfxQualityMed',
    [EffectsQuality.High]: 'TS:GfxQualityHigh',
    [EffectsQuality.Ultra]: 'TS:GfxEffectsUltra',
};
/** Milliseconds without another step before the player is told: a slow machine loses several levels in a row. */
const CALM = 6000;
/** Milliseconds for which the note stays. */
const NOTE_TIME = 12000;
/** Tells the player that Auto has taken something away from the picture, which looks like a fault otherwise. A level that comes back needs no words. */
export class QualityNotice {
    /** The level before the first of the steps nobody has talked about yet. */
    private before?: QualityTier;
    private timer?: ReturnType<typeof setTimeout>;
    constructor(private readonly quality: Pick<QualityManager, 'onStep' | 'isAuto' | 'isCareful' | 'profile'>, private readonly strings: Pick<Strings, 'get'>, private readonly show: (text: string, millis: number) => void, private readonly calm = CALM) {
        quality.onStep.subscribe(this.handleStep);
    }
    dispose(): void {
        clearTimeout(this.timer);
        this.quality.onStep.unsubscribe(this.handleStep);
    }
    private readonly handleStep = ({ from }: QualityStep): void => {
        this.before ??= from;
        clearTimeout(this.timer);
        this.timer = setTimeout(this.tell, this.calm);
    };
    private readonly tell = (): void => {
        const { quality: { profile: { value: { tier } }, isAuto, isCareful }, strings, before } = this;
        this.before = undefined;
        // By now the player may have chosen a level, or the graphics card has given up, which has a note of its own.
        if (tier < before! && isAuto && !isCareful) {
            this.show(strings.get('TS:QualityLowered', strings.get(TIER_LABELS[tier])), NOTE_TIME);
        }
    };
}
