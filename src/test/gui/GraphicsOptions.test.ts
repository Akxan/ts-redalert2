import { describe, expect, test } from 'bun:test';
import { GraphicsOptions } from '@/gui/screen/options/GraphicsOptions';

const load = (data: string) => new GraphicsOptions().unserialize(data);

describe('GraphicsOptions', () => {
    test('keeps everything that was saved', () => {
        const options = new GraphicsOptions();
        options.resolution.value = { width: 1600, height: 900 };
        options.gore.value = false;
        options.hdIcons.value = false;
        const saved = options.serialize();
        expect(load(saved).serialize()).toBe(saved);
    });

    test('fills the window where an older version had saved its small default size', () => {
        expect(load('2,2,1024x768,0,0,0,1,1').resolution.value).toBeUndefined();
        expect(load('2,2,1280x720,0,0,0,1,1').resolution.value).toEqual({ width: 1280, height: 720 });
    });

    test('keeps the small size where the player has chosen it', () => {
        expect(load('2,2,1024x768,0,0,0,1,1,1').resolution.value).toEqual({ width: 1024, height: 768 });
    });
});
