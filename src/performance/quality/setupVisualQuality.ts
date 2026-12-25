import type { ModelQuality } from '@/engine/renderable/entity/unit/ModelQuality';
import type { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import type { BoxedVar } from '@/util/BoxedVar';
import { applyDeviceDefaults } from './deviceDefaults';
import { pickDeviceTier, probeDevice, type DeviceFacts } from './DeviceProbe';
import { getVisualQuality, type PaceSettings, type QualityManager } from './QualityManager';
import { EffectsQuality, type QualityTier } from './VisualQuality';
/** What Auto learned about this machine, so that the next start does not stutter first. */
export const LEARNED_QUALITY_KEY = '_r_quality_auto';
export interface VisualQualitySetup {
    rootElement: HTMLElement;
    graphics: {
        effects: BoxedVar<EffectsQuality>;
        models: BoxedVar<ModelQuality>;
        shadows: BoxedVar<ShadowQuality>;
    } & Partial<PaceSettings>;
    storage: {
        getItem(key: string): string | undefined;
        setItem(key: string, value: string): unknown;
    };
    /** Without saved options a weak device starts with simpler models and shadows. */
    hasSavedOptions: boolean;
    quality?: QualityManager;
    facts?: DeviceFacts;
}
const names: Record<QualityTier, string> = {
    [EffectsQuality.Minimal]: 'minimal',
    [EffectsQuality.Low]: 'low',
    [EffectsQuality.Medium]: 'medium',
    [EffectsQuality.High]: 'high',
    [EffectsQuality.Ultra]: 'ultra',
};
function readLearned(raw: string | undefined, gpu: string): { tier: QualityTier; failedTries: number } | undefined {
    const [tier, failedTries, ...name] = (raw ?? '').split('|');
    const value = Number(tier);
    if (name.join('|') !== gpu || !(value in names)) {
        return undefined;
    }
    return { tier: value as QualityTier, failedTries: Math.max(0, Math.floor(Number(failedTries))) || 0 };
}
/** Picks the level for this machine and mirrors it in `data-quality-tier` and `data-ui-motion` for style sheets. */
export function setupVisualQuality({ rootElement, graphics, storage, hasSavedOptions, quality = getVisualQuality(), facts = probeDevice() }: VisualQualitySetup): () => void {
    const deviceTier = pickDeviceTier(facts);
    if (!hasSavedOptions) {
        applyDeviceDefaults(graphics, deviceTier);
    }
    const learned = readLearned(storage.getItem(LEARNED_QUALITY_KEY), facts.gpu);
    quality.setDeviceTier(learned?.tier ?? deviceTier, learned?.failedTries);
    quality.bind(graphics.effects);
    const { frameLimit, performanceFirst } = graphics;
    if (frameLimit && performanceFirst) {
        quality.bindPace({ frameLimit, performanceFirst });
    }
    const calmQuery = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const mirror = () => {
        const profile = quality.profile.value;
        rootElement.dataset.qualityTier = names[profile.tier];
        rootElement.dataset.uiMotion = profile.uiMotion && !calmQuery?.matches ? 'on' : 'off';
    };
    const handleProfileChange = () => {
        mirror();
        if (quality.isAuto && !quality.isCareful && !quality.isSwift) {
            storage.setItem(LEARNED_QUALITY_KEY, [quality.profile.value.tier, quality.failedTries, facts.gpu].join('|'));
        }
    };
    mirror();
    quality.profile.onChange.subscribe(handleProfileChange);
    // Safari before 14 has no addEventListener here.
    calmQuery?.addEventListener?.('change', mirror);
    return () => {
        quality.profile.onChange.unsubscribe(handleProfileChange);
        calmQuery?.removeEventListener?.('change', mirror);
    };
}
