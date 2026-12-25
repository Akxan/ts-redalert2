import { expect, spyOn, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { createBattlefieldVfx } from '@/engine/vfx/createBattlefieldVfx';
import { SpriteBank } from '@/engine/vfx/core/SpriteBank';
import { clearGallery } from '@/engine/vfx/core/spriteGallery';
import type { MatchView } from '@/engine/vfx/core/VfxSystem';
import { GameEventBus } from '@/game/GameEventBus';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene } from './fixture';

const SIZE = 48;

/** All sprites that the effects of a match paint at the start, by name. */
function paintAll(theater: TheaterType, weather: WeatherMode, gore: boolean, tier: QualityTier): Map<string, string> {
    clearGallery();
    getVisualQuality().setDeviceTier(tier);
    const found = new Map<string, string>(), define = SpriteBank.prototype.define;
    const spy = spyOn(SpriteBank.prototype, 'define').mockImplementation(function (this: SpriteBank, name, options, draw) {
        const hash = createHash('md5'), isNew = this.isOpening && !found.has(name);
        const sprite = define.call(this, name, options, isNew ? (canvas, ...rest) => {
            draw(canvas, ...rest);
            hash.update(canvas.data);
        } : draw);
        if (isNew) {
            found.set(name, hash.digest('hex'));
        }
        return sprite;
    });
    const map = createMap(SIZE, (rx, ry) => ({ terrainType: rx < 10 ? TerrainType.Water : TerrainType.Clear, z: ry < 8 ? 3 : 0 }));
    const lighting = createLighting().source;
    const match = {
        game: { events: new GameEventBus(), map: map.map, speed: { value: 2 }, getWorld: () => ({ getAllObjects: () => [] }) },
        theater: { type: theater, tileSets: { getTile: () => undefined }, isoPalette: { getColor: () => ({ r: 9 * theater, g: 40, b: 0 }) } },
        worldScene: createScene(),
        lighting: { ...lighting, getAmbient: () => ({}), getBaseAmbient: () => ({}) },
    } as unknown as MatchView;
    const settings = { weather: new BoxedVar(weather), gore: new BoxedVar(gore), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) };
    const system = createBattlefieldVfx(match, settings);
    system.update(1000);
    system.dispose();
    spy.mockRestore();
    return found;
}

test('the sprites that one match leaves to the next are the same on every map, in every weather and at every quality', () => {
    // Some modules miss parts of a real match here.
    const errors = spyOn(console, 'error').mockImplementation(() => { });
    try {
        const first = paintAll(TheaterType.Temperate, WeatherMode.Off, true, EffectsQuality.High);
        expect(first.size).toBeGreaterThan(100);
        for (const [theater, weather, gore, tier] of [
            [TheaterType.Snow, WeatherMode.Snow, false, EffectsQuality.Ultra], [TheaterType.Desert, WeatherMode.Sand, true, EffectsQuality.Low],
        ] as const) {
            const other = paintAll(theater, weather, gore, tier);
            expect([...other].filter(([name, picture]) => first.has(name) && first.get(name) !== picture).map(([name]) => name)).toEqual([]);
        }
    }
    finally {
        errors.mockRestore();
        clearGallery();
        getVisualQuality().setDeviceTier(EffectsQuality.High);
    }
});
