import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { PaletteBasicMaterial } from '@/engine/gfx/material/PaletteBasicMaterial';
import { PalettePhongMaterial } from '@/engine/gfx/material/PalettePhongMaterial';

test.each([['sprites', PaletteBasicMaterial], ['models', PalettePhongMaterial]] as const)('the renderer sees when it has to forget the shader of a material for %s', (_, Material) => {
    const material: THREE.Material & { isShaderMaterial?: boolean } = new Material();
    const seen: unknown[] = [];
    material.addEventListener('dispose', ({ target }) => seen.push(target === material && material.isShaderMaterial));
    material.dispose();
    material.dispose();
    expect(seen).toEqual([true, true]);
    expect(material.isShaderMaterial).toBeUndefined();
});
