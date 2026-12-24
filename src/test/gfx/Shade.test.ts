import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { shade } from '@/engine/gfx/lighting/shade';
import { PaletteBasicMaterial } from '@/engine/gfx/material/PaletteBasicMaterial';
import { createShadowMaterial } from '@/engine/renderable/entity/map/MapSurface';

const compile = (material: THREE.Material, { uniforms = {}, vertexShader = '', fragmentShader = '' } = {}) => {
    const shader = { uniforms, vertexShader, fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
    return shader;
};

describe('Colour and strength of shadows', () => {
    test('are the same for drawn shadows and for those of the sun', () => {
        const drawn = new PaletteBasicMaterial({ transparent: true }), sun = createShadowMaterial();
        drawn.showShade();
        for (const shader of [compile(drawn), compile(sun, THREE.ShaderLib.shadow)]) {
            expect(shader.uniforms.shade).toBe(shade);
            expect(shader.fragmentShader).toContain('shade.a * ');
        }
    });
    test('batches show shadows as well, other pictures do not', () => {
        const drawn = new PaletteBasicMaterial();
        expect(drawn.defines?.SHADE).toBeUndefined();
        drawn.showShade();
        expect(drawn.clone().defines!.SHADE).toBe('');
    });
});
