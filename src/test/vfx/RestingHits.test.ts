import { expect, test } from 'bun:test';
import { HitsModule } from '@/engine/vfx/hits/HitsModule';
import type { HitSurfaces } from '@/engine/vfx/hits/HitSurfaces';
import { getCooling, getGlow, HitState, MarkKind, Part, type HitMark } from '@/engine/vfx/hits/HitState';
import type { MotionModule } from '@/engine/vfx/motion/MotionModule';
import { startMotion } from './motionFixture';

// These tests count work and do not measure time: old marks have to cost next to nothing, and new ones have to be there at once.
const FRAMES = 60;
const mark = (changes: Partial<HitMark> = {}): Omit<HitMark, 'born'> =>
    ({ part: Part.Body, x: 0, y: 10, z: 0, nx: 1, ny: 0, nz: 0, kind: MarkKind.Pit, size: 1, turn: 0, heat: 0, seed: 7, ...changes });

/** The module for hits with vehicles that count how often somebody looks at them, on models of the 3D view. */
function startHits(count: number) {
    const { ctx } = startMotion([]);
    const surfaces = { update: () => { }, isShown: () => true, getFigure: () => ({}) } as unknown as HitSurfaces;
    const module = new HitsModule(surfaces, {} as MotionModule);
    module.init(ctx);
    const looks = new Map<object, number>(), seconds = new Map<object, number>();
    const targets = Array.from({ length: count }, (_, id) => ({
        id, isSpawned: true, isMoving: false, isFiring: false, healthTrait: { health: 60 },
        isBuilding: () => false, isInfantry: () => false, isVehicle: () => true, isAircraft: () => false, isOverlay: () => false,
    }));
    Object.assign(module, {
        world: { scan: { vehicles: targets, aircraft: [], buildings: [], infantry: [] } },
        hulls: {
            wear: () => { }, rests: () => true,
            update: (target: object, _state: unknown, { dt }: { dt: number }) => {
                looks.set(target, (looks.get(target) ?? 0) + 1);
                seconds.set(target, (seconds.get(target) ?? 0) + dt);
            },
        },
    });
    let time = 0;
    const run = (frames: number) => {
        looks.clear();
        seconds.clear();
        for (let i = 0; i < frames; i++) {
            module.update({ dt: 1 / FRAMES, time: (time += 1 / FRAMES), realDt: 1 / FRAMES });
        }
    };
    return { module, targets, looks, seconds, run };
}

test('looks at vehicles with old marks that stand every fourth frame, and nobody misses any time by that', () => {
    const { module, targets, looks, seconds, run } = startHits(40);
    targets.forEach((target) => module.state.mark(target, mark()));
    run(FRAMES);
    run(4 * FRAMES);
    const all = [...looks.values()];
    expect(Math.max(...all)).toBeLessThanOrEqual(FRAMES + 1);
    expect(Math.min(...all)).toBeGreaterThan(40);
    // Smoke and sparks come out of them as often as if somebody had looked in every frame.
    expect(Math.min(...seconds.values())).toBeGreaterThan(3.9);
});

test('looks at once at whoever moves, fires, burns or gets a new mark', () => {
    const { module, targets, looks, run } = startHits(5);
    targets.forEach((target) => module.state.mark(target, mark()));
    run(FRAMES);
    const [moving, firing, burning, hit, resting] = targets;
    moving.isMoving = true;
    firing.isFiring = true;
    module.state.open(burning).burning = 5;
    run(FRAMES);
    expect([moving, firing, burning].map((target) => looks.get(target))).toEqual([FRAMES, FRAMES, FRAMES]);
    expect(looks.get(resting)!).toBeLessThan(FRAMES / 3);
    for (let i = 0; i < 8; i++) {
        module.state.mark(hit, mark({ seed: 100 + i }));
        run(1);
        expect(looks.get(hit)).toBe(1);
    }
});

test('goes through the marks of everybody once a second and not in every frame', () => {
    const state = new HitState({ marksPerTarget: 30, marksInTotal: 9000 });
    let reads = 0;
    for (let i = 0; i < 300; i++) {
        const target = {};
        state.mark(target, mark({ kind: i % 2 ? MarkKind.Blood : MarkKind.Pit }));
        const known = state.find(target)!, { marks } = known;
        Object.defineProperty(known, 'marks', { get: () => (reads++, marks) });
    }
    for (let i = 0; i < FRAMES; i++) {
        state.update(1 / FRAMES);
    }
    expect(reads).toBeLessThanOrEqual(300 * 2);
    // The blood of others is still gone after a while, and nothing else.
    for (let i = 0; i < 73; i++) {
        state.update(1);
    }
    expect(state.markCount).toBe(150);
});

test('knows when a mark has cooled down', () => {
    for (const [heat, size, born] of [[1, 1, 0], [0.7, 0.3, 5], [0.9, 1.6, 100]]) {
        const hot = { ...mark({ heat, size }), born };
        for (const limit of [0.2, 0.55]) {
            const at = getCooling(hot, limit);
            expect(getGlow(hot, at)).toBeLessThan(limit);
            expect(getGlow(hot, at - 0.02)).toBeGreaterThan(limit);
        }
    }
    expect(getCooling({ ...mark({ heat: 0.1 }), born: 3 }, 0.2)).toBe(3);
});
