import { Quaternion, Vector3 } from 'three';
import { describe, expect, test } from 'bun:test';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { ChronoContext } from '@/engine/vfx/chrono/ChronoContext';
import type { Cubes } from '@/engine/vfx/chrono/Cubes';
import { Travellers, Way } from '@/engine/vfx/chrono/Travellers';

describe('things that are erased from time', () => {
    test('leave no cubes in the air when something else ends them away from the screen', () => {
        const figure = { place: new Vector3(), turn: new Quaternion(), scale: 1, isInView: true, model: { def: { bounds: [-50, 0, -50, 50, 80, 50], parts: [] } } } as unknown as Figure;
        const thing = { isDestroyed: false }, bodies = new Set<object>();
        let shown: Figure | undefined = figure;
        const ctx = { models: { find: () => shown }, random: { chance: () => false } } as unknown as ChronoContext, travellers = new Travellers(ctx);
        travellers.cubes = {
            take: () => {
                const body = { goal: new Vector3(), follow: () => { } };
                bodies.add(body);
                return body;
            },
            release: (body: object) => bodies.delete(body),
        } as unknown as Cubes;
        const run = (seconds: number) => {
            for (let i = 0; i < seconds * 30; i++) {
                travellers.update(1 / 30);
            }
        };
        travellers.begin(thing, figure, Way.Erased, undefined, 0, 1).erased = 0.4;
        run(5);
        expect(bodies.size).toBe(1);
        thing.isDestroyed = true;
        shown = undefined;
        run(6);
        expect(bodies.size).toBe(0);
        expect(travellers.all.size).toBe(0);
    });
});
