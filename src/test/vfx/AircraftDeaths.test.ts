import { afterEach, describe, expect, test } from 'bun:test';
import { Object3D, Vector3 } from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { Blast, Splash } from '@/engine/vfx/core/VfxSignals';
import type { CrashFate } from '@/engine/vfx/wreck/death/aircraft/crashes';
import type { CrashScene } from '@/engine/vfx/wreck/death/aircraft/CrashScene';
import { getCrashChances, type CraftKind } from '@/engine/vfx/wreck/death/aircraft/fates';
import type { Cause } from '@/engine/vfx/wreck/death/blow';
import { Variety } from '@/engine/vfx/wreck/death/Variety';
import { getCraftKind } from '@/engine/vfx/wreck/match/describeCraft';
import { fromDirection, multiply, tilt, turnVector } from '@/engine/vfx/wreck/solid/rotation';
import { EventType } from '@/game/event/EventType';
import { LocomotorType } from '@/game/type/LocomotorType';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { createObject, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';
import { FAST, Stillness, WARM } from './stillness';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const CAUSES: Cause[] = ['shell', 'bomb', 'bullets', 'laser', 'tesla', 'fire', 'toxic', 'sonic', 'claws', 'nuke'];
const TICKS_PER_SECOND = 30;
const look = { isVoxel: true, remapable: true, paletteType: 0 };
/** What each kind looks like in the match, and how it falls there with every tick. */
const KINDS: Record<CraftKind, { craft: Record<string, unknown>; height: number; vx: number; fall: number }> = {
    plane: { craft: { name: 'ORCA', rules: { strength: 150, locomotor: LocomotorType.Aircraft, explosion: ['BOOM'] } }, height: 1500, vx: 14, fall: 30 },
    helicopter: {
        craft: {
            name: 'SHAD', art: { ...look, imageName: 'copter', rotors: [{ name: 'ROTOR', axis: new Vector3(0, 0, 1) }] },
            rules: { strength: 175, locomotor: LocomotorType.Jumpjet, explosion: ['BOOM'] },
        }, height: 500, vx: 0, fall: 80,
    },
    airship: {
        craft: { name: 'ZEP', art: { ...look, imageName: 'airship' }, rules: { strength: 2000, locomotor: LocomotorType.Jumpjet, explosion: ['BOOM'] } },
        height: 750, vx: 0, fall: 24,
    },
};
const kinds = Object.keys(KINDS) as CraftKind[];
const getFates = (kind: CraftKind) => Object.keys(getCrashChances(kind, 'shell', true)) as CrashFate[];

type Options = Parameters<typeof createWreckScene>[0];
/** A match in which aircraft are shot down. */
function createSky(options: Options = {}) {
    const drawn = new Map<object, { poseObj: Object3D; isLeftToWreck: boolean; crashElsewhere(): void; getPosition(): Vector3 }>();
    const explosions: { name: string; position: Vector3 }[] = [];
    const scene = createWreckScene({
        ...options, match: {
            renderableManager: {
                getRenderableByGameObject: (object: object) => drawn.get(object),
                createTransientAnim: (name: string, place: (anim: object) => void) =>
                    place({ setPosition: (position: Vector3) => explosions.push({ name, position }) }),
            },
        },
    });
    const falling: { craft: ReturnType<typeof createObject>; vx: number; fall: number }[] = [];
    let due = 0;
    return {
        ...scene, drawn, explosions,
        scenes: (): CrashScene[] => [...(scene.module.aircraft as any).scenes.values()],
        force: (fate: CrashFate) => (scene.module as any).aircraft.fates.choose = () => fate,
        shoot: (kind: CraftKind, rx = 12, ry = 12, extra: Record<string, unknown> = {}) => {
            const { craft: type, height, vx, fall } = KINDS[kind];
            const craft = createObject('Aircraft', rx, ry, { ...type, isCrashing: true, direction: 270, ...extra });
            Object.assign(craft.position.worldPosition, { y: height });
            drawn.set(craft, {
                poseObj: new Object3D(), isLeftToWreck: false, crashElsewhere() { this.isLeftToWreck = true; },
                getPosition: () => new Vector3().copy(craft.position.worldPosition),
            });
            scene.events.dispatch({ type: EventType.ObjectCrashing, gameObject: craft } as any);
            falling.push({ craft, vx, fall });
            return craft;
        },
        /** The match goes on: everything falls with each tick and is destroyed at the ground. */
        fly: (seconds: number, framesPerSecond = 60) => {
            for (let frame = Math.round(seconds * framesPerSecond); frame > 0; frame--) {
                for (due += TICKS_PER_SECOND / framesPerSecond; due >= 1; due--) {
                    for (const { craft, vx, fall } of falling.filter(({ craft }) => craft.isSpawned)) {
                        const { worldPosition } = craft.position as unknown as { worldPosition: Vector3 };
                        worldPosition.x += vx;
                        worldPosition.y = Math.max(0, worldPosition.y - fall);
                        if (!worldPosition.y) {
                            scene.kill(craft);
                            craft.isSpawned = false;
                        }
                    }
                }
                scene.run(1 / framesPerSecond, framesPerSecond);
            }
        },
        countTaken: () => [...scene.tools.solids.palette.rows.values()].reduce((sum: number, row: any) => sum + row.users, 0),
    };
}

describe('the way to crash', () => {
    test('differs again and again for one type and one weapon', () => {
        for (const [kind, least] of [['plane', 5], ['helicopter', 4], ['airship', 4]] as [CraftKind, number][]) {
            for (const cause of CAUSES) {
                for (let seed = 1; seed < 30; seed++) {
                    const variety = new Variety<CrashFate>(new VfxRandom(seed));
                    const seen = Array.from({ length: 10 }, () => variety.choose('ORCA', getCrashChances(kind, cause, true))!);
                    expect(new Set(seen).size).toBeGreaterThanOrEqual(least);
                    expect(seen.some((fate, i) => i > 0 && fate === seen[i - 1])).toBe(false);
                }
            }
        }
    });

    test('follows the weapon and what the craft has', () => {
        const share = (fate: CrashFate, kind: CraftKind, cause: Cause, hasRotor = true) => {
            const chances = getCrashChances(kind, cause, hasRotor);
            return (chances[fate] ?? 0) / Object.values(chances).reduce((sum, value) => sum + value, 0);
        };
        expect(share('loseWing', 'plane', 'laser')).toBeGreaterThan(share('loseWing', 'plane', 'shell'));
        expect(share('burst', 'plane', 'bomb')).toBeGreaterThan(share('burst', 'plane', 'bullets') * 3);
        expect(share('bombsGoOff', 'airship', 'nuke')).toBeGreaterThan(0.4);
        expect(share('loseRotor', 'helicopter', 'shell')).toBeGreaterThan(0.1);
        expect(share('loseRotor', 'helicopter', 'shell', false)).toBe(0);
        expect(share('burnThrough', 'plane', 'fire')).toBe(0);
    });

    test('depends on what keeps it in the air', () => {
        for (const kind of kinds) {
            expect(getCraftKind(createObject('Aircraft', 0, 0, KINDS[kind].craft))).toBe(kind);
        }
        const jet = { rules: { strength: 100, locomotor: LocomotorType.Jumpjet } };
        expect(getCraftKind(createObject('Vehicle', 0, 0, jet))).toBe('helicopter');
        expect(getCraftKind(createObject('Aircraft', 0, 0, { art: undefined, rules: undefined }))).toBe('plane');
    });
});

describe('every way to crash', () => {
    test('shows the craft until it lies on the ground and leaves nothing for ever', () => {
        for (const kind of kinds) {
            for (const fate of getFates(kind)) {
                const { module, shoot, fly, force, drawn, explosions, tools, countTaken, count, listen, ctx } = createSky({ hasTerrain: true, seed: 5 });
                const blasts = listen<Blast>(ctx.signals.blast);
                force(fate);
                const craft = shoot(kind);
                expect([fate, drawn.get(craft)!.poseObj.visible, drawn.get(craft)!.isLeftToWreck]).toEqual([fate, false, true]);
                expect([module.aircraft.count, tools.solids.count > 0]).toEqual([1, true]);
                fly(7);
                expect([fate, module.aircraft.count, module.crashes.count, explosions.length]).toEqual([fate, 0, 0, 1]);
                expect([fate, blasts.length > 1, tools.solids.count > 0, tools.fires.count > 0]).toEqual([fate, true, true, true]);
                for (const { body, isHeld, isAloft } of tools.solids.pieces) {
                    expect([body.x, body.y, body.z, ...body.rotation].every(Number.isFinite)).toBe(true);
                    expect([fate, isHeld, isAloft, body.y < 300]).toEqual([fate, false, false, true]);
                    expect(Math.hypot(body.x - 13 * TILE, body.z - 12 * TILE)).toBeLessThan(8 * TILE);
                }
                fly(60, 20);
                expect([fate, tools.solids.count, tools.schedule.count, tools.wheels.count, countTaken(), count().bodies]).toEqual([fate, 0, 0, 0, 0, 0]);
            }
        }
    }, 60000);

    test('comes down where the match lets a plane crash, however fast the pictures come', () => {
        for (const framesPerSecond of [20, 30, 60, 144]) {
            const { shoot, fly, force, scenes } = createSky();
            force('dive');
            const { worldPosition } = shoot('plane').position;
            const [scene] = scenes();
            const landing = 13 * TILE - 16;
            for (let time = 0; time < 3 && scene.isFlying; time += 0.05) {
                fly(0.05, framesPerSecond);
                expect(Math.abs(scene.hull.body.x - worldPosition.x)).toBeLessThan(90);
            }
            expect(scene.isDown).toBe(true);
            expect(Math.abs(worldPosition.x - landing)).toBeLessThan(500);
        }
    });

    test('falls at the same speed however fast the pictures come', () => {
        const fallFor = (kind: CraftKind, framesPerSecond: number) => {
            const { shoot, fly, force, scenes } = createSky();
            force(kind === 'airship' ? 'sag' : 'loseTailRotor');
            shoot(kind);
            const [scene] = scenes();
            const start = scene.hull.body.y;
            fly(1, framesPerSecond);
            return start - scene.hull.body.y;
        };
        for (const kind of ['helicopter', 'airship'] as const) {
            const way = fallFor(kind, 60);
            expect(way).toBeGreaterThan(25);
            for (const framesPerSecond of [20, 30, 144]) {
                expect(Math.abs(fallFor(kind, framesPerSecond) - way)).toBeLessThan(way * 0.15);
            }
        }
    });

    test('splashes into water and leaves nothing on it', () => {
        for (const kind of kinds) {
            for (const fate of getFates(kind)) {
                const { shoot, fly, force, listen, ctx, tools, module } = createSky({ spec: () => ({ terrainType: TerrainType.Water }) });
                const splashes = listen<Splash>(ctx.signals.splash);
                force(fate);
                shoot(kind);
                fly(9);
                expect([fate, splashes.length > 0, tools.solids.count, module.aircraft.count]).toEqual([fate, true, 0, 0]);
                // Oil goes on burning for a while.
                fly(30, 20);
                expect([fate, tools.fires.count, tools.schedule.count]).toEqual([fate, 0, 0]);
            }
        }
    }, 60000);

    test('is not shown over ground nobody has seen', () => {
        const { shoot, fly, force, tools, explosions, module } = createSky({ isHidden: (rx) => rx > 12 });
        force('dive');
        shoot('plane', 11);
        expect(tools.solids.count).toBe(1);
        fly(3);
        expect([tools.solids.count, explosions.length, module.aircraft.count]).toEqual([0, 0, 0]);
    });
});

describe('an aircraft in the air', () => {
    test('has its nose down and its right side down for positive angles', () => {
        for (const direction of [0, 70, 200]) {
            const dive = multiply(fromDirection(direction), tilt(30, 0));
            expect(turnVector(dive, 1, 0, 0).y).toBeCloseTo(-0.5);
            expect(turnVector(dive, 0, 1, 0).y).toBeCloseTo(0);
            const bank = multiply(fromDirection(direction), tilt(0, 30));
            expect(turnVector(bank, 0, -1, 0).y).toBeCloseTo(-0.5);
            expect(turnVector(bank, 1, 0, 0).y).toBeCloseTo(0);
        }
    });

    test('never stands still in a picture of a fast screen', () => {
        for (const rate of [FAST, 144]) {
            const { shoot, fly, force, scenes, tools } = createSky(), seen = new Stillness();
            force('dive');
            fly(WARM, rate);
            shoot('helicopter');
            shoot('plane', 14, 12);
            for (let frame = 0; frame < 3 * rate; frame++) {
                fly(1 / rate, rate);
                // Their hulls and what has broken off.
                for (const body of new Set([...scenes().map(({ hull }) => hull.body), ...tools.solids.pieces.map((piece: any) => piece.body)])) {
                    seen.note(body, [body.x, body.y, body.z, ...Array.from<number>(body.rotation).map((value) => value * 100)]);
                }
            }
            const { moved, still, short } = seen.count();
            expect(moved).toBeGreaterThan(rate);
            expect(still).toBe(0);
            expect(short).toBeLessThan(0.05 * moved);
        }
    });

    test('goes on turning in the same way when it hits the ground', () => {
        const { shoot, fly, force, scenes } = createSky();
        force('dive');
        shoot('helicopter');
        const [scene] = scenes();
        scene.steer({ nose: 0, rolling: 260, pitching: -170, turning: 140 });
        scene.onLand = undefined;
        const { body } = scene.hull;
        const frames = 240;
        let before = body.rotation.slice();
        let last = before;
        while (scene.isFlying) {
            before = last;
            last = body.rotation.slice();
            fly(1 / frames, frames);
        }
        // What turns the picture before the last one into the last one.
        const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = multiply(last, transpose(before));
        const angle = Math.acos(Math.min(1, (xx + yy + zz - 1) / 2));
        const factor = (angle / (2 * Math.sin(angle))) * frames;
        const turned = [(zy - yz) * factor, (xz - zx) * factor, (yx - xy) * factor];
        expect(Math.hypot(...turned)).toBeGreaterThan(1);
        [body.wx, body.wy, body.wz].forEach((speed, axis) => expect(Math.abs(speed - turned[axis])).toBeLessThan(0.35));
    });

    test('burns on when something breaks off', () => {
        const { shoot, fly, force, scenes } = createSky();
        force('burnThrough');
        shoot('airship');
        const [scene] = scenes();
        fly(0.8);
        const { wear: { gone } } = scene.hull;
        expect(gone).toBeGreaterThan(50);
        const tail = scene.shed({ x: -1, y: 0, z: 0, distance: 15, ragged: 1, glow: 0 }, { out: 40 })!;
        expect([tail.wear.gone, scene.hull.wear.gone]).toEqual([gone, gone]);
        fly(0.3);
        expect(scene.hull.wear.gone).toBeGreaterThan(gone + 15);
        expect(tail.wear.gone).toBeGreaterThan(gone + 15);
    });
});

describe('limits of the crashes', () => {
    test('leave the rest to the match', () => {
        const { shoot, fly, drawn, module, tools } = createSky();
        const crafts = Array.from({ length: 10 }, (_, i) => shoot('plane', 9 + (i % 5), 10 + i % 4));
        const taken = crafts.filter((craft) => !drawn.get(craft)!.poseObj.visible);
        expect([module.aircraft.count, taken.length, module.crashes.count]).toEqual([6, 6, 10]);
        fly(5);
        expect([module.aircraft.count, module.crashes.count]).toEqual([0, 0]);
        expect(tools.solids.count).toBeGreaterThan(6);
    });

    test('hold for each quality level', () => {
        for (const [tier, limit] of [[EffectsQuality.Low, 18], [EffectsQuality.Medium, 60], [EffectsQuality.High, 130]] as [QualityTier, number][]) {
            const { shoot, fly, system, tools, countTaken } = createSky({ tier });
            for (let i = 0; i < 24; i++) {
                shoot(kinds[i % 3], 9 + (i % 7), 9 + (i % 5));
                fly(0.1);
                expect(tools.solids.count).toBeLessThanOrEqual(limit);
            }
            fly(3);
            system.dispose();
            expect(countTaken()).toBe(0);
        }
    });

    test('weak devices see the picture of the match until it blows up', () => {
        const { shoot, fly, drawn, module, tools, listen, ctx } = createSky({ tier: EffectsQuality.Minimal });
        const blasts = listen<Blast>(ctx.signals.blast);
        const craft = shoot('plane');
        expect([drawn.get(craft)!.poseObj.visible, drawn.get(craft)!.isLeftToWreck, module.crashes.count]).toEqual([true, false, 1]);
        fly(3);
        expect([tools.solids.count, blasts.length > 0]).toEqual([0, true]);
    });

    test('do nothing for what cannot be drawn', () => {
        const { shoot, fly, drawn, module, tools } = createSky();
        const unknown = shoot('plane', 12, 12, { art: { ...look, imageName: 'unknown' } });
        const picture = shoot('plane', 12, 12, { art: { ...look, imageName: 'house', isVoxel: false } });
        const outside = shoot('plane', 12, 300);
        expect(module.aircraft.count).toBe(0);
        for (const craft of [unknown, picture, outside]) {
            expect(drawn.get(craft)!.poseObj.visible).toBe(true);
        }
        fly(3);
        expect(tools.solids.count).toBe(0);
    });
});

function transpose(m: ArrayLike<number>): Float32Array {
    return Float32Array.of(m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]);
}
