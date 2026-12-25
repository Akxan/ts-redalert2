import { describe, expect, spyOn, test } from 'bun:test';
import type * as THREE from 'three';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { BREAK_BITS, PLAIN_BIT } from '@/engine/vfx/terrain/paint/landKinds';
import { createLandMap, LAND_REACH } from '@/engine/vfx/terrain/paint/landMap';
import { LAND_TONES } from '@/engine/vfx/terrain/paint/landTones';
import { LandWind, WIND_WRAP } from '@/engine/vfx/terrain/paint/LandWind';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { TerrainPicture } from '@/engine/vfx/terrain/TerrainPicture';
import { OVERLAP } from '@/engine/vfx/terrain/terrainShader';
import { PART_CELLS, PART_COLUMNS, type TileParts } from '@/engine/vfx/terrain/TileParts';
import { EffectsQuality, getQualityProfile } from '@/performance/quality/VisualQuality';
import { createFakeRenderer } from './fakeRenderer';
import { createPools, type TileSpec } from './fixture';

const SIZE = 16;
const KINDS: Record<string, Surface> = { g: Surface.Grass, r: Surface.Hard, s: Surface.Sand, w: Surface.Water, c: Surface.Rock };

/** A map with one kind of ground per tile, `x` is half grass and half sand. */
function createLand(kindAt: (rx: number, ry: number) => string, spec?: (rx: number, ry: number) => TileSpec) {
    const { ground, light, view, random } = createPools(SIZE, spec);
    const parts: TileParts = {
        kinds: new Uint8Array(SIZE * SIZE), numbers: new Uint8Array(SIZE * SIZE * 2),
        masks: new Uint8Array(PART_COLUMNS * PART_CELLS * PART_CELLS), height: PART_CELLS,
    };
    for (let row = 0; row < PART_CELLS; row++) {
        for (let column = 0; column < PART_CELLS; column++) {
            parts.masks[column + row * PART_COLUMNS * PART_CELLS] = column < PART_CELLS / 2 ? Surface.Grass : Surface.Sand;
        }
    }
    for (let index = 0; index < SIZE * SIZE; index++) {
        const name = kindAt(index % SIZE, Math.floor(index / SIZE));
        parts.kinds[index] = KINDS[name] ?? Surface.Grass;
        parts.numbers[index * 2] = name === 'x' ? 1 : 0;
    }
    return { ground, light, view, random, parts };
}

describe('facts about the land', () => {
    const facts = (kindAt: (rx: number, ry: number) => string) => {
        const { ground, parts } = createLand(kindAt);
        const data = createLandMap(ground, parts);
        return (rx: number, ry: number) => {
            const at = (rx + ry * SIZE) * 4;
            return { number: data[at] + data[at + 2] * 256, water: (data[at + 1] / 255) * LAND_REACH, lush: data[at + 3] / 255 };
        };
    };

    test('grass is lush deep in a meadow and poor next to a road', () => {
        const at = facts((rx) => (rx === 0 ? 'r' : 'g'));
        expect(at(0, 8).lush).toBe(0);
        expect(at(1, 8).lush).toBeGreaterThan(0);
        expect(at(2, 8).lush).toBeGreaterThan(at(1, 8).lush);
        expect(at(6, 8).lush).toBeGreaterThan(at(2, 8).lush);
        expect(at(12, 8).lush).toBeCloseTo(at(6, 8).lush, 2);
    });

    test('a tile that is only half grass is half a border', () => {
        const at = facts((rx) => (rx === 0 ? 'x' : 'g'));
        const next = facts((rx) => (rx === 0 ? 's' : 'g'));
        expect(at(0, 8).lush).toBeGreaterThan(0);
        expect(at(1, 8).lush).toBeGreaterThan(next(1, 8).lush);
    });

    test('a tile keeps the number of its parts, also a large one', () => {
        const { ground, parts } = createLand(() => 'g');
        parts.masks = new Uint8Array(400 * PART_CELLS * PART_CELLS).fill(Surface.Grass);
        parts.numbers.set([300 & 255, 300 >> 8], 5 * 2);
        const data = createLandMap(ground, parts);
        expect([4, 5].map((index) => data[index * 4] + data[index * 4 + 2] * 256)).toEqual([0, 300]);
    });

    test('distances to water count tiles, further than they reach they stay the same', () => {
        const at = facts((rx) => (rx === 0 ? 'w' : 'g'));
        expect(at(0, 5).water).toBe(0);
        expect(at(3, 5).water).toBeCloseTo(3, 1);
        expect(at(12, 5).water).toBeCloseTo(LAND_REACH, 5);
        // Water makes the meadow next to it greener.
        expect(at(1, 8).lush).toBeGreaterThan(facts((rx) => (rx === 0 ? 'r' : 'g'))(1, 8).lush);
    });
});

test('the tones of the meadow in the shade lie below those in the sun, the shader mixes both in one reading', () => {
    const rows = Object.keys(LAND_TONES);
    expect(rows.indexOf('MEADOW_SHADE')).toBe(rows.indexOf('MEADOW_SUN') + 1);
});

describe('wind over the land', () => {
    const blow = (wind: LandWind, x: number, z: number, seconds: number, step = 0.05) => {
        for (let time = 0; time < seconds; time += step) {
            wind.update({ x, z }, step);
        }
    };

    test('gives direction and strength, and grows softly', () => {
        const wind = new LandWind();
        wind.update({ x: 300, z: 400 }, 0.05);
        expect([wind.force.x, wind.force.y]).toEqual([0.6, 0.8]);
        expect(wind.force.z).toBeLessThan(0.15);
        blow(wind, 300, 400, 10);
        expect(wind.force.z).toBeGreaterThan(0.85);
        // Nothing left of the gust when it blows steadily.
        expect(wind.force.w).toBeLessThan(0.01);
    });

    test('a light wind already moves the grass, a storm does not let the waves race', () => {
        const forceAt = (speed: number) => {
            const wind = new LandWind();
            blow(wind, speed, 0, 10);
            return wind.force.z;
        };
        const runAt = (speed: number) => {
            const wind = new LandWind();
            wind.update({ x: 0, z: -speed }, 0.05);
            return -wind.way.y / 0.05;
        };
        expect(forceAt(40)).toBeGreaterThan(0.2);
        expect(forceAt(110) - forceAt(40)).toBeGreaterThan(2 * (forceAt(700) - forceAt(630)));
        expect(forceAt(900)).toBeLessThan(1);
        // Ahead of the wind, 15 times the wind is about 6 times the speed.
        expect(runAt(40)).toBeGreaterThan(3 * 40);
        expect(runAt(600) / runAt(40)).toBeCloseTo(15 ** 0.65, 2);
        expect(runAt(0)).toBeCloseTo(0, 10);
    });

    test('a gust shows as long as it is stronger than the usual wind', () => {
        const wind = new LandWind();
        blow(wind, 100, 0, 10);
        blow(wind, 220, 0, 1);
        expect(wind.force.w).toBeGreaterThan(0.5);
        blow(wind, 220, 0, 60);
        expect(wind.force.w).toBeLessThan(0.05);
    });

    test('stands still while the match is paused, and keeps its direction in a calm', () => {
        const wind = new LandWind();
        blow(wind, 0, 100, 2);
        const [force, way] = [wind.force.clone(), wind.way.clone()];
        wind.update({ x: 500, z: 0 }, 0);
        expect(wind.force.equals(force)).toBe(true);
        expect(wind.way.equals(way)).toBe(true);
        blow(wind, 0, 0, 20);
        expect([wind.force.x, wind.force.y]).toEqual([0, 1]);
        expect(wind.force.z).toBeLessThan(0.001);
    });

    test('its way only jumps where the pattern in the grass repeats', () => {
        const wind = new LandWind();
        let [last, first, jumps, error] = [0, 0, 0, 0];
        for (let i = 0; i < 5000; i++) {
            wind.update({ x: 800, z: 0 }, 0.05);
            const step = wind.way.x - last;
            last = wind.way.x;
            jumps += step < 0 ? 1 : 0;
            first ||= step;
            error = Math.max(error, Math.abs((step < 0 ? step + WIND_WRAP : step) - first));
        }
        expect(jumps).toBeGreaterThan(0);
        expect(error).toBeLessThan(0.001);
        expect(Math.abs(wind.way.x)).toBeLessThanOrEqual(WIND_WRAP / 2);
    });
});

describe('levels of the painted ground', () => {
    const createPicture = (painted: number, spec?: (rx: number, ry: number) => TileSpec) => {
        const { ground, light, view, random, parts } = createLand((rx, ry) => (rx === 8 && ry === 8 ? 'x' : rx < 3 ? 'r' : 'g'), spec);
        const picture = new TerrainPicture(new TerrainGrid(ground, random, 4), ground, light, view, { steps: 0, painted });
        picture.setParts(parts);
        const { material } = picture.root.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
        return { picture, material };
    };

    test('only the lowest quality shows the pictures of the map tiles', () => {
        const tiers = [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.High, EffectsQuality.Ultra] as const;
        expect(tiers.map((tier) => getQualityProfile(tier).paintedGround)).toEqual([false, true, true, true, true]);
    });

    test('a new level comes with a shader of its own for the whole map, the same one does not', () => {
        const { picture, material } = createPicture(3);
        const shown = () => picture.root.children.map((mesh) => (mesh as THREE.Mesh).material as THREE.RawShaderMaterial);
        expect(material.defines).toMatchObject({ STEPS: 0, PAINTED: 3, DETAIL: 2 });
        picture.setDetail({ steps: 0, painted: 3 });
        picture.updateShader();
        expect(shown().every((other) => other === material)).toBe(true);
        picture.setDetail({ steps: 0, painted: 1 });
        picture.updateShader();
        expect(shown().every((other) => other === shown()[0] && other !== material)).toBe(true);
        expect(shown()[0].defines).toMatchObject({ PAINTED: 1, DETAIL: 0 });
        expect(shown()[0].uniforms).toBe(material.uniforms);
    });

    test('where the graphics driver does not take the painter the pictures of the map stay', () => {
        const { picture } = createPicture(3);
        const renderer = createFakeRenderer(({ defines }) => defines!.PAINTED === 0);
        const level = () => ((picture.root.children[0] as THREE.Mesh).material as THREE.RawShaderMaterial).defines!.PAINTED;
        const warn = spyOn(console, 'warn').mockImplementation(() => { });
        for (let frame = 0; frame < 3; frame++) {
            picture.updateShader(renderer);
            renderer.draw(picture.root);
        }
        expect(level()).toBe(0);
        picture.setDetail({ steps: 8, painted: 2 });
        for (let frame = 0; frame < 3; frame++) {
            picture.updateShader(renderer);
            renderer.draw(picture.root);
        }
        expect(level()).toBe(0);
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    test('painted land is always drawn, without the painter only what has changed', () => {
        for (const [painted, visible] of [[1, true], [0, false]] as const) {
            const { picture } = createPicture(painted);
            picture.update(1, 0.02, 0, 4);
            expect(picture.root.children[0].visible).toBe(visible);
        }
    });

    const readCodes = (material: THREE.RawShaderMaterial) => {
        const data = (material.uniforms.uTiles.value as THREE.DataTexture).image.data as Uint8Array;
        return (rx: number, ry: number) => data[(rx + ry * SIZE) * 4 + 3];
    };

    test('a tile among its own kind is marked, next to another kind or a mixed tile it is not', () => {
        const codeAt = readCodes(createPicture(3).material);
        expect(codeAt(12, 3)).toBe(Surface.Grass | PLAIN_BIT);
        expect(codeAt(1, 3)).toBe(Surface.Hard | PLAIN_BIT);
        expect(codeAt(2, 3)).toBe(Surface.Hard);
        expect(codeAt(3, 3)).toBe(Surface.Grass);
        expect([codeAt(8, 8), codeAt(7, 7), codeAt(9, 8)]).toEqual([Surface.Grass, Surface.Grass, Surface.Grass]);
    });

    test('the sides of a tile where the ground breaks off are marked from below and from above', () => {
        const isUp = (rx: number, ry: number) => rx >= 6 && rx <= 9 && ry >= 6 && ry <= 9;
        const hill = (rx: number, ry: number) => (isUp(rx, ry) ? { z: 1 } : rx === 5 && ry === 9 ? { rampType: 1 } : {});
        const codeAt = readCodes(createPicture(3, hill).material);
        const breaksAt = (rx: number, ry: number) => ['-x', '+x', '-z', '+z'].filter((_, side) => codeAt(rx, ry) & BREAK_BITS[side]).join(' ');
        expect([breaksAt(5, 7), breaksAt(6, 7)]).toEqual(['+x', '-x']);
        expect([breaksAt(9, 7), breaksAt(10, 7)]).toEqual(['+x', '-x']);
        expect([breaksAt(7, 5), breaksAt(7, 6)]).toEqual(['+z', '-z']);
        expect([breaksAt(9, 9), breaksAt(7, 7), breaksAt(12, 3)]).toEqual(['+x +z', '', '']);
        // Up the ramp the meadow goes on.
        expect([breaksAt(5, 9), breaksAt(6, 9)]).toEqual(['-z +z', '+z']);
        // The end of the map is a side like that too.
        expect([breaksAt(0, 0), breaksAt(15, 15)]).toEqual(['-x -z', '+x +z']);
    });

    test('blades have room to stand out over the far edges of a plateau, and nowhere else', () => {
        const isUp = (rx: number, ry: number) => rx >= 6 && rx <= 9 && ry >= 6 && ry <= 9;
        const { picture } = createPicture(3, (rx, ry) => (isUp(rx, ry) ? { z: 1 } : {}));
        const { position, aTile } = (picture.root.children[0] as THREE.Mesh).geometry.attributes;
        const found = new Set<string>();
        for (let i = 0; i < position.count; i++) {
            const [rx, ry] = [aTile.getX(i), aTile.getY(i)];
            const isFar = Math.min(position.getX(i) - rx * 256, position.getZ(i) - ry * 256) < -OVERLAP;
            if (isFar && rx > 0 && ry > 0) {
                found.add(`${rx},${ry}`);
            }
        }
        expect([...found].sort()).toEqual(['6,6', '6,7', '6,8', '6,9', '7,6', '8,6', '9,6']);
    });

    test('pieces of the map are drawn from the back to the front', () => {
        const { ground, light, view, random } = createPools(40);
        const picture = new TerrainPicture(new TerrainGrid(ground, random, 4), ground, light, view, { steps: 0, painted: 3 });
        const meshes = [...picture.root.children].sort((a, b) => a.renderOrder - b.renderOrder) as THREE.Mesh[];
        const corners = meshes.map(({ geometry }) => [geometry.attributes.aTile.getX(0), geometry.attributes.aTile.getY(0)]);
        expect(corners).toEqual([[0, 0], [32, 0], [0, 32], [32, 32]]);
        expect(new Set(meshes.map(({ renderOrder }) => renderOrder)).size).toBe(4);
    });
});
