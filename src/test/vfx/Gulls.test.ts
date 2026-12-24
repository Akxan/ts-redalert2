import { afterEach, describe, expect, test } from 'bun:test';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createSea, createSwimmer, TILE } from './seaFixture';

const X = 12 * TILE;
const Z = 20 * TILE;
function createBay(rain = 0) {
    const sea = createSea({ screen: 1600 });
    sea.ctx.weather.rain = rain;
    return { ...sea, gulls: (sea.module as any).gulls };
}

afterEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));

describe('gulls', () => {
    test('come to a carcass after a while, stay near it, and fly off again', () => {
        const { gulls, hasFailed, kill, run } = createBay();
        kill(createSwimmer('DLPH', 12, 20));
        run(9);
        expect(gulls.count).toBe(0);
        run(20);
        expect(gulls.count).toBeGreaterThan(1);
        for (const gull of gulls.companies[0].gulls) {
            expect(Math.hypot(gull.x - X, gull.z - Z)).toBeLessThan(900);
            expect(gull.y).toBeGreaterThan(-5);
        }
        run(100);
        expect(gulls.count).toBe(0);
        expect(gulls.companies.length).toBe(0);
        expect(hasFailed()).toBe(false);
    });
    test('fly off when something explodes, those on their way wait', () => {
        const { ctx, gulls, run } = createBay();
        const explode = () => ctx.signals.blast.emit({ x: X, y: 0, z: Z, power: 1, kind: 'shell' });
        gulls.lure(X, Z);
        run(6);
        explode();
        run(11);
        expect(gulls.count).toBe(0);
        run(6);
        expect(gulls.count).toBeGreaterThan(0);
        explode();
        const { left } = gulls.companies[0];
        expect(left).toBe(0);
    });
    test('do not come in heavy rain, to weak devices, or in clouds', () => {
        const { gulls } = createBay(1);
        gulls.lure(X, Z);
        expect(gulls.companies.length).toBe(0);
        const calm = createBay().gulls;
        for (let i = 0; i < 30; i++) {
            calm.lure((3 + i) * TILE, Z);
        }
        expect(calm.companies.length).toBe(2);
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        const weak = createBay().gulls;
        weak.lure(X, Z);
        expect(weak.companies.length).toBe(0);
    });
});
