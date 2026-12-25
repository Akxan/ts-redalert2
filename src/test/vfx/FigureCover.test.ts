import { expect, test } from 'bun:test';
import * as THREE from 'three';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import { FigureCover } from '@/engine/vfx/exposure/people/FigureCover';
import { createSprite, PIXEL, readCorners } from '../gfx/spriteFixture';

test('what sticks to somebody ends at the water that he stands in', () => {
    const root = new THREE.Group();
    const covers = new FigureCover({ root } as unknown as VfxContext);
    const man = createSprite();
    const getLowest = () => {
        covers.begin();
        covers.add(man as Parameters<FigureCover['add']>[0], { wet: 1, snow: 0, ice: 0, dust: 0 }, 0, 0xffffff, new THREE.Vector3());
        covers.end();
        const { attributes: { position, uv } } = (root.children[0] as THREE.Mesh).geometry;
        const corners = readCorners(man, position.array, uv.array);
        expect(Math.max(...corners.map(({ error }) => error))).toBeLessThan(0.01);
        return Math.min(...corners.map(({ height }) => height));
    };
    expect(getLowest()).toBeCloseTo(0, 3);
    man.hiddenHeight = 9 * PIXEL;
    expect(getLowest()).toBeCloseTo(9, 3);
    covers.dispose();
});
