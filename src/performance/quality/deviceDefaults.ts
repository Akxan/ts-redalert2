import { ModelQuality } from '@/engine/renderable/entity/unit/ModelQuality';
import { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import type { BoxedVar } from '@/util/BoxedVar';
import { EffectsQuality, type QualityTier } from './VisualQuality';
const shadowDefaults: Record<QualityTier, ShadowQuality> = {
    [EffectsQuality.Minimal]: ShadowQuality.Off,
    [EffectsQuality.Low]: ShadowQuality.Low,
    [EffectsQuality.Medium]: ShadowQuality.Medium,
    [EffectsQuality.High]: ShadowQuality.High,
    [EffectsQuality.Ultra]: ShadowQuality.High,
};
/** Options of a player who never chose any. Saved options always win. */
export function applyDeviceDefaults(graphics: { models: BoxedVar<ModelQuality>; shadows: BoxedVar<ShadowQuality> }, tier: QualityTier): void {
    graphics.shadows.value = shadowDefaults[tier];
    if (tier <= EffectsQuality.Low) {
        graphics.models.value = ModelQuality.Low;
    }
}
