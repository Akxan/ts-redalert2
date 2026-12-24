import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { ShaderSwap } from '@/engine/vfx/terrain/ShaderSwap';
import { createFakeRenderer } from './fakeRenderer';

function createSwap() {
    const disposed: unknown[] = [];
    const swap = new ShaderSwap((defines) => {
        const material = new THREE.RawShaderMaterial({ defines });
        material.addEventListener('dispose', () => disposed.push(material.defines!.LEVEL));
        return material;
    }, { LEVEL: 3 });
    return { swap, disposed, renderer: createFakeRenderer() };
}

describe('exchange of a shader during a match', () => {
    test('the old one stays until the driver has compiled the new one', () => {
        const { swap, disposed, renderer } = createSwap();
        renderer.isBusy = true;
        swap.request({ LEVEL: 1 });
        for (let frame = 0; frame < 5; frame++) {
            expect(swap.advance(renderer)).toBe(false);
        }
        expect(swap.defines).toEqual({ LEVEL: 3 });
        expect(renderer.compiled.length).toBe(1);
        renderer.isBusy = false;
        expect(swap.advance(renderer)).toBe(true);
        expect(swap.current).toBe(renderer.compiled[0]);
        expect(swap.defines).toEqual({ LEVEL: 1 });
        expect(disposed).toEqual([3]);
        expect(swap.advance(renderer)).toBe(false);
    });

    test('only the last wish counts, and going back to the present one needs no work', () => {
        const { swap, disposed, renderer } = createSwap();
        renderer.isBusy = true;
        swap.request({ LEVEL: 2 });
        swap.advance(renderer);
        swap.request({ LEVEL: 1 });
        swap.advance(renderer);
        swap.request({ LEVEL: 1 });
        swap.advance(renderer);
        expect(renderer.compiled.map(({ defines }) => defines!.LEVEL)).toEqual([2, 1]);
        swap.request({ LEVEL: 3 });
        renderer.isBusy = false;
        expect(swap.advance(renderer)).toBe(false);
        expect(swap.defines).toEqual({ LEVEL: 3 });
        expect(disposed).toEqual([2, 1]);
    });

    test('nothing is compiled for a lost context, and after it the work starts again', () => {
        const { swap, renderer } = createSwap();
        renderer.isBusy = true;
        swap.request({ LEVEL: 1 });
        swap.advance(renderer);
        renderer.isLost = true;
        renderer.forget();
        swap.request({ LEVEL: 2 });
        expect(swap.advance(renderer)).toBe(false);
        expect(renderer.compiled.length).toBe(1);
        renderer.isLost = renderer.isBusy = false;
        expect(swap.advance(renderer)).toBe(true);
        expect(renderer.compiled.map(({ defines }) => defines!.LEVEL)).toEqual([1, 2]);
    });

    test('a shader that was on its way when the context got lost is compiled again', () => {
        const { swap, renderer } = createSwap();
        renderer.isBusy = true;
        swap.request({ LEVEL: 1 });
        swap.advance(renderer);
        renderer.forget();
        swap.invalidate();
        renderer.isBusy = false;
        expect(swap.advance(renderer)).toBe(true);
        expect(renderer.compiled.length).toBe(2);
    });

    test('nothing is waited for without a renderer', () => {
        const { swap } = createSwap();
        swap.request({ LEVEL: 1 });
        expect(swap.advance()).toBe(true);
        expect(swap.defines).toEqual({ LEVEL: 1 });
    });
});
