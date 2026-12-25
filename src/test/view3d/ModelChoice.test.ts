import { expect, test } from 'bun:test';
import { ModelQuality } from '@/engine/renderable/entity/unit/ModelQuality';
import { findFinest } from '@/engine/view3d/View3D';
import { EffectsQuality } from '@/performance/quality/VisualQuality';

test('the choice of simple models is seen in the match on every device that can draw more', () => {
    const { Minimal, Low, Medium, High, Ultra } = EffectsQuality, tiers = [Minimal, Low, Medium, High, Ultra];
    expect(tiers.map((tier) => findFinest(tier, ModelQuality.High))).toEqual(['core', 'core', 'detail', 'fine', 'fine']);
    expect(tiers.map((tier) => findFinest(tier, ModelQuality.Low))).toEqual(['core', 'core', 'core', 'detail', 'detail']);
});
