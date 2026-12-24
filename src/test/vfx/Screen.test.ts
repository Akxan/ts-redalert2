import { afterEach, describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode, getQualityProfile } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import { LUT_SIZE, buildLut, reduceColors } from '@/engine/vfx/screen/PaletteLut';
import { ScreenModule } from '@/engine/vfx/screen/ScreenModule';
import { MAX_WAVES } from '@/engine/vfx/screen/ScreenPass';
import { createLighting, createMap, createScene } from './fixture';

const quality = getVisualQuality();
const initialProfile = quality.profile.value;
afterEach(() => { quality.profile.value = initialProfile; });

function createScreen(filter = PixelFilter.Off, tier: Exclude<EffectsQuality, EffectsQuality.Auto> = EffectsQuality.High) {
    quality.profile.value = getQualityProfile(tier);
    const settings = {
        weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true),
        screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(filter),
    };
    const system = new VfxSystem({
        map: createMap(8).map, theater: TheaterType.Temperate, lighting: createLighting().source,
        scene: createScene(), speed: { value: 2 }, settings,
    });
    const screen = new ScreenModule();
    system.add(screen);
    let now = 1000;
    const advance = (seconds: number) => {
        for (let step = 0; step < seconds * 50; step++) {
            system.update(now += 20);
        }
    };
    advance(0.04);
    const blast = (power: number, x = 0, z = 0) => system.ctx.signals.blast.emit({ x, y: 0, z, power, kind: 'shell' });
    return { system, screen, settings, advance, blast };
}
const channels = (color: number) => [color >> 16, (color >> 8) & 255, color & 255];
function lookUp(lut: Uint8Array, color: number) {
    const [r, g, b] = channels(color).map((value) => Math.round(value * (LUT_SIZE - 1) / 255));
    const at = (row: number) => {
        const offset = (r + b * LUT_SIZE + (g + row) * LUT_SIZE * LUT_SIZE) * 4;
        return { color: (lut[offset] << 16) | (lut[offset + 1] << 8) | lut[offset + 2], alpha: lut[offset + 3] };
    };
    return { first: at(0).color, share: at(0).alpha / 255, second: at(LUT_SIZE).color };
}

describe('8-bit palette', () => {
    test('never holds more colours than allowed and always keeps the fixed ones', () => {
        const colors = Array.from({ length: 4000 }, (_, i) => (i * 7919) & 0xffffff);
        const fixed = [0xff0000, 0x00ff00, 0x123456];
        const palette = reduceColors(colors, 64, fixed);
        expect(palette).toHaveLength(64);
        expect(palette.slice(0, 3)).toEqual(fixed);
        expect(reduceColors([0x101010, 0x101010, 0x202020], 64)).toEqual([0x101010, 0x202020]);
        expect(reduceColors([], 64, fixed)).toEqual(fixed);
        expect(reduceColors(colors, 2, fixed)).toEqual(fixed.slice(0, 2));
    });

    test('keeps its own colours and mixes only neighbours', () => {
        const palette = [0x000000, 0xffffff, 0x636363, 0x7b7b7b, 0xff0000];
        const lut = buildLut(palette);
        for (const color of palette) {
            expect(lookUp(lut, color).first).toBe(color);
        }
        const between = lookUp(lut, 0x6f6f6f);
        expect([between.first, between.second].sort()).toEqual([0x636363, 0x7b7b7b]);
        expect(between.share).toBeGreaterThan(0.3);
        // Pink lies between red and white, which are too far apart for a quiet pattern.
        expect(lookUp(lut, 0xff8080).share).toBe(0);
    });
});

describe('screen effects', () => {
    test('are idle without a reason and after everything has faded', () => {
        const { screen, blast, advance, system } = createScreen();
        expect(screen.pass.active).toBe(false);
        blast(5);
        advance(0.1);
        expect(screen.pass.active).toBe(true);
        expect(screen.pass.state.waves).toHaveLength(1);
        advance(5);
        expect(screen.pass.active).toBe(false);
        system.dispose();
    });

    test('ignore blasts far outside the picture and keep the number of waves bounded', () => {
        const { screen, blast, advance, system } = createScreen();
        blast(3, 90000, 0);
        advance(0.1);
        expect(screen.pass.active).toBe(false);
        for (let i = 0; i < 50; i++) {
            blast(4);
        }
        advance(0.1);
        expect(screen.pass.state.waves.length).toBeLessThanOrEqual(MAX_WAVES);
        system.dispose();
    });

    test('respect the shake setting', () => {
        const { screen, settings, blast, advance, system } = createScreen();
        const strongest = () => {
            let shake = 0;
            for (let i = 0; i < 20; i++) {
                blast(12);
                advance(0.06);
                shake = Math.max(shake, Math.abs(screen.pass.state.shakeX), Math.abs(screen.pass.state.shakeY));
            }
            return shake;
        };
        expect(strongest()).toBeGreaterThan(2);
        settings.screenShake.value = false;
        advance(0.1);
        expect(strongest()).toBe(0);
        system.dispose();
    });

    test('stay off on weak devices, except for big pixels which the player asked for', () => {
        const { screen, settings, blast, advance, system } = createScreen(PixelFilter.Palette, EffectsQuality.Low);
        blast(12);
        advance(0.1);
        expect(screen.pass.active).toBe(false);
        settings.pixelFilter.value = PixelFilter.Pixel2;
        expect(screen.pass.state.block).toBe(2);
        expect(screen.pass.active).toBe(true);
        settings.pixelFilter.value = PixelFilter.Off;
        expect(screen.pass.active).toBe(false);
        quality.profile.value = getQualityProfile(EffectsQuality.High);
        settings.pixelFilter.value = PixelFilter.Palette;
        expect(screen.pass.active).toBe(true);
        expect(screen.pass.state.block).toBe(1);
        system.dispose();
    });

    test('big pixels keep their size when the battlefield is drawn with more pixels', () => {
        const { screen, settings, system } = createScreen(PixelFilter.Pixel3);
        const getBlock = (pixelScale: number) => {
            let block = 0;
            const renderer = {
                copyFramebufferToTexture() { },
                getRenderTarget: () => null,
                render: (scene: any) => { block = scene.children[0].material.uniforms.uBlock.value; },
            };
            screen.pass.render(renderer as any, { x: 0, y: 0, width: 640, height: 480 }, pixelScale);
            return block;
        };
        expect([getBlock(1), getBlock(2)]).toEqual([3, 6]);
        settings.pixelFilter.value = PixelFilter.Palette;
        expect([getBlock(1), getBlock(2)]).toEqual([1, 1]);
        system.dispose();
    });
});
