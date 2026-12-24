import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Palette } from '@/data/Palette';
import { dugGround } from '@/engine/gfx/material/dugGround';
import { PaletteBasicMaterial } from '@/engine/gfx/material/PaletteBasicMaterial';
import { IsoCoords } from '@/engine/IsoCoords';
import { MapSpriteBatchLayer } from '@/engine/renderable/entity/map/MapSpriteBatchLayer';
import { ShpAggregator } from '@/engine/renderable/builder/ShpAggregator';
import { WorldScene } from '@/engine/renderable/WorldScene';

IsoCoords.init({ x: 0, y: 0 });

describe('What lies loose on dug ground', () => {
    test('reads the craters of the terrain, other pictures do not', () => {
        const material = new PaletteBasicMaterial();
        expect(material.defines?.LIES_LOOSE).toBeUndefined();
        material.showCraters();
        expect(material.clone().defines!.LIES_LOOSE).toBe('');
        const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' } as THREE.WebGLProgramParametersWithUniforms;
        material.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
        for (const name of Object.keys(dugGround) as (keyof typeof dugGround)[]) {
            expect(shader.uniforms[name]).toBe(dugGround[name]);
            expect(shader.fragmentShader).toContain(` ${name};`);
        }
    });

    test('is the ore of the map, which gets a mesh of its own', () => {
        const image = { width: 60, height: 30, numImages: 2, getImage: () => ({ x: 0, y: 0, width: 4, height: 4, imageData: new Uint8Array(16).fill(1) }) };
        const rules = [{ name: 'ORE', tiberium: true }, { name: 'FENCE', tiberium: false }];
        const art = { flat: true, hasShadow: false, paletteType: 0, customPaletteName: undefined, lightingType: 0, getDrawOffset: () => ({ x: 0, y: 0 }) };
        const layer = new MapSpriteBatchLayer('overlays', rules, () => 0, { getPalette: () => new Palette(new Array(768).fill(9)) }, { getObject: () => art },
            { findByObjectArt: () => image } as any, WorldScene.createCamera({ width: 800, height: 600 }), { compute: () => new THREE.Color() }, new ShpAggregator());
        layer.create3DObject();
        for (const rule of rules) {
            layer.addObject({
                name: rule.name, rules: rule, art, tile: {}, position: { worldPosition: new THREE.Vector3() }, getFoundation: () => ({ width: 1, height: 1 }),
                isTerrain: () => false, isOverlay: () => true, isBuilding: () => false, isBridge: () => false,
            });
        }
        const meshes = layer.get3DObject()!.children as THREE.Mesh<THREE.BufferGeometry, PaletteBasicMaterial>[];
        expect(meshes.map(({ material }) => material.defines?.LIES_LOOSE)).toEqual(['', undefined]);
    });
});
