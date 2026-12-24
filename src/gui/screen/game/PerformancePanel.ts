import type { Strings } from '@/data/Strings';
import { snapshotPerformanceTelemetry } from '@/performance/PerformanceRuntime';
import { getOutputScale } from '@/engine/gfx/OutputScale';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import type { BoxedVar } from '@/util/BoxedVar';
const REFRESH_MILLIS = 500;
const TIER_LABELS: Record<QualityTier, string> = {
    [EffectsQuality.Minimal]: 'TS:GfxEffectsMinimal',
    [EffectsQuality.Low]: 'TS:GfxQualityLow',
    [EffectsQuality.Medium]: 'TS:GfxQualityMed',
    [EffectsQuality.High]: 'TS:GfxQualityHigh',
    [EffectsQuality.Ultra]: 'TS:GfxEffectsUltra',
};
/** How long the way to the other players takes. */
export interface LineDelay {
    /** Milliseconds there and back, undefined while nothing has been measured. */
    roundTrip?: number;
    /** The longest delay among all players. */
    slowest?: number;
}
interface PanelSource {
    /** Things in the match right now. */
    countObjects(): number;
    getDrawCalls(): number;
    /** Undefined when the match runs on this computer alone. */
    getDelay(): LineDelay | undefined;
}
/** Shows frame rate, frame times and the delay of the network in the corner of the battlefield while the option is on. */
export class PerformancePanel {
    private readonly element = document.createElement('pre');
    private timer = 0;
    constructor(private readonly canvas: HTMLCanvasElement, private readonly option: BoxedVar<boolean>, private readonly strings: Strings, private readonly source: PanelSource) {
        this.element.className = 'performance-panel';
        option.onChange.subscribe(this.apply);
        this.apply();
    }
    dispose(): void {
        this.option.onChange.unsubscribe(this.apply);
        this.hide();
    }
    private readonly apply = (): void => {
        this.hide();
        if (this.option.value) {
            this.canvas.parentElement?.appendChild(this.element);
            this.refresh();
            this.timer = window.setInterval(this.refresh, REFRESH_MILLIS);
        }
    };
    private hide(): void {
        window.clearInterval(this.timer);
        this.element.remove();
    }
    private readonly refresh = (): void => {
        const { canvas, element, source, strings } = this;
        const { gameFps, gameFrameMs, simulationMs, visualMs, slowestMs } = snapshotPerformanceTelemetry();
        element.style.left = `${canvas.offsetLeft + 8}px`;
        element.style.top = `${canvas.offsetTop + 8}px`;
        element.textContent = [
            strings.get('TS:PerfPanelRate', Math.round(gameFps ?? 0), gameFrameMs ?? 0, slowestMs),
            this.describeDelay(source.getDelay()),
            strings.get('TS:PerfPanelCost', simulationMs, visualMs),
            strings.get('TS:PerfPanelScene', strings.get(TIER_LABELS[getVisualQuality().profile.value.tier]), source.countObjects(), source.getDrawCalls()),
            strings.get('TS:PerfPanelPicture', canvas.width, canvas.height, getOutputScale()),
        ].join('\n');
    };
    private describeDelay(delay: LineDelay | undefined): string {
        const { strings } = this;
        if (!delay) {
            return strings.get('TS:PerfPanelDelayNone');
        }
        if (delay.roundTrip === undefined) {
            return strings.get('TS:PerfPanelDelayUnknown');
        }
        return delay.slowest === undefined
            ? strings.get('TS:PerfPanelDelay', delay.roundTrip)
            : strings.get('TS:PerfPanelDelaySlowest', delay.roundTrip, delay.slowest);
    }
}
