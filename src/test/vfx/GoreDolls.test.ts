import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { SequenceType } from '@/game/art/SequenceType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { TerrainType } from '@/engine/type/TerrainType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { Blow, Casualty } from '@/engine/vfx/gore/Casualty';
import { Place, type Circumstances } from '@/engine/vfx/gore/deathPlan';
import { findAngle } from '@/engine/vfx/gore/doll/Dolls';
import type { DeathFx } from '@/engine/vfx/gore/dying/DeathFx';
import { hangsDead } from '@/engine/vfx/gore/dying/deaths/fallen';
import { findOptions } from '@/engine/vfx/gore/dying/deathOptions';
import type { Dying } from '@/engine/vfx/gore/dying/Dying';
import { FigureArt } from '@/engine/vfx/gore/dying/FigureArt';
import { Harm } from '@/engine/vfx/gore/dying/harm';
import { Victim } from '@/engine/vfx/gore/dying/Victim';
import { Limb } from '@/engine/vfx/gore/figureCutter';
import type { Look } from '@/engine/vfx/gore/SoldierArt';
import type { Figure } from '@/engine/view3d/model/Figure';
import { FakeView, hasPeople } from './dollFixture';
import { createFile, createGore, createLook, createSoldier, SEQUENCES } from './goreFixture';
import { FAST, Stillness, WARM } from './stillness';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors.mock.calls).toEqual([]);
    errors.mockClear();
});
const LAKE = () => ({ terrainType: TerrainType.Water });
const HARMS = Object.values(Harm).filter((harm): harm is Harm => typeof harm === 'number');
const circumstances = (changes: Partial<Circumstances> = {}): Circumstances => ({
    cause: InfDeathType.Gunfire, way: DeathType.Normal, place: Place.Ground, human: true, machine: false, crashed: false, ...changes,
});
const createTrooper = (name = 'GI', changes: Partial<Look> = {}) => createLook(name, {
    sequences: new Map([
        ...SEQUENCES, [SequenceType.Die1, { startFrame: 0, frameCount: 12, facingMult: 0 }], ...[SequenceType.Walk, SequenceType.Crawl, SequenceType.Down, SequenceType.Cheer, SequenceType.Panic, SequenceType.Paradrop]
            .map((type) => [type, { startFrame: 0, frameCount: 6, facingMult: 0 }] as const),
    ]), ...changes,
});
const createDog = () => createTrooper('DOG', { animal: true, file: createFile(true) });
/** World units that a part may move from one frame to the next: 130 km/h. Only whoever falls from high above is faster. */
const FASTEST = 32;
const FALLING = 38;
/** So deep below the ground nobody sees that a body is taken away. */
const DEEP = 24;
/** The model of a parachute. */
const CANOPY = 'PARACH';

/** The gore module with a 3D view, and somebody who watches that nobody is shown twice, jumps or vanishes. */
function createStage(spec?: () => { terrainType: TerrainType }, size = 16) {
    const scene = createGore(size, spec);
    const view = new FakeView(scene.ctx);
    const parts = scene.module as any;
    const dying: Dying = parts.dying;
    const fx: DeathFx = (dying as any).fx;
    const figures = new FigureArt(scene.ctx.sprites, parts.art);
    const last = new Map<Figure, Map<string, number[]>>();
    const problems = new Set<string>();
    /** Whoever is torn to pieces is gone at once. */
    let isTorn = false, fastest = FASTEST;
    const watch = (what: string) => {
        const shown = view.look(), seen = new Set<string>();
        for (const { figure, parts: names } of shown) {
            const { matrices } = figure.pose, { place, scale, turn } = figure, places = new Map<string, number[]>();
            for (const name of names) {
                const key = `${figure.model.name}:${name}`;
                if (seen.has(key)) {
                    problems.add(`${what}: ${key} is there twice`);
                }
                seen.add(key);
                const row = figure.model.def.parts.findIndex((part) => part.name === name) * 12;
                const at = place.clone().set(matrices[row + 3], matrices[row + 7], matrices[row + 11]).multiplyScalar(scale).applyQuaternion(turn).add(place);
                places.set(name, at.toArray());
                if (!at.toArray().every(Number.isFinite)) {
                    problems.add(`${what}: ${key} is nowhere`);
                }
                const before = last.get(figure)?.get(name);
                const way = before ? Math.hypot(...at.toArray().map((v, i) => v - before[i])) : 0;
                if (way > fastest) {
                    problems.add(`${what}: ${key} jumps by ${way.toFixed(0)}`);
                }
            }
            last.set(figure, places);
        }
        for (const [figure, places] of last) {
            if (!shown.some((other) => other.figure === figure)) {
                // Bones and burnt bodies are models of their own.
                const wasReplaced = parts.corpses.dolls.dolls.some((doll: any) => [...doll.figures.values()].includes(figure));
                const top = Math.max(...[...places.values()].map(([x, y, z]) => y - scene.ctx.ground.floorY(x, z, y)));
                if (!isTorn && !wasReplaced && figure.model.name !== CANOPY && top > -DEEP + 40 && figure.place.y > -DEEP) {
                    problems.add(`${what}: a body vanishes ${figure.place.y.toFixed(0)}`);
                }
                last.delete(figure);
            }
        }
        const { layer } = parts.corpses, { bodies } = (dying as any).layer;
        if (layer.ground.count + layer.air.count + bodies.count) {
            problems.add(`${what}: a picture shows a body or his parachute`);
        }
    };
    return {
        ...scene, dying, fx, problems, view, dolls: parts.corpses.dolls,
        get corpses() {
            return parts.corpses.corpses as any[];
        },
        tear: (is: boolean) => (isTorn = is),
        drop: () => (fastest = FALLING),
        /** Runs the match and looks at every frame. */
        see: (seconds: number, what = 'he') => {
            for (let i = Math.round(seconds * 60); i > 0; i--) {
                scene.run(1 / 60);
                watch(what);
            }
        },
        createVictim: (harm: Harm, changes: Partial<Casualty> = {}, force?: Blow, seed = 7) => {
            const { dolls } = parts.corpses, place = { x: 2048, y: 0, z: 2048, ...changes }, look = changes.look ?? createTrooper();
            return new Victim({
                dirX: 1, dirZ: 0, look, facing: 2, height: 0, isMoving: false, isProne: false, circumstances: circumstances(),
                doll: dolls.make(look, place, 2), ...changes, ...place,
            } as Casualty, harm, 1, new VfxRandom(seed), figures, force);
        },
    };
}
const blow = (force: number, kind: Blow['kind'] = 'shell'): Blow => ({ dirX: 1, dirZ: 0, force, kind });
/** @param isAlone His parachute lies there on its own */
const sizeOf = (view: FakeView, isAlone = false) => view.look().reduce((sum, { figure, parts }) => isAlone && figure.model.name === CANOPY ? sum : sum + parts.length, 0);
/** World units from the place of a figure up to the highest part of it. A rifle may lean on him. */
const heightOf = ({ figure, parts }: ReturnType<FakeView['look']>[number]) => Math.max(...parts.filter((name) => name !== 'weapon').map((name) =>
    figure.pose.matrices[figure.model.def.parts.findIndex((part) => part.name === name) * 12 + 7] * figure.scale));
/** Nothing of somebody who lies there is higher. */
const LYING = 42;

describe.skipIf(!hasPeople)('one death is one body', () => {
    const causes = Object.values(InfDeathType).filter((cause): cause is InfDeathType => typeof cause === 'number');
    for (const isCrowded of [false, true]) {
        for (const isGore of [true, false]) {
            test(`whatever killed him, ${isCrowded ? 'when many die' : 'alone'}, ${isGore ? 'with' : 'without'} blood`, () => {
                for (const cause of causes) {
                    const stage = createStage();
                    stage.settings.gore.value = isGore;
                    if (isCrowded) {
                        (stage.dying as any).limit = 0;
                    }
                    const what = InfDeathType[cause], soldier = createSoldier(8, 8, { infDeathType: cause });
                    const figure = stage.view.enter(soldier, 'GI', 1);
                    const shown: any = {};
                    stage.shown.set(soldier, shown);
                    const isBlown = cause === InfDeathType.ExplodeAlt || cause === InfDeathType.Explode;
                    stage.tear(isBlown);
                    stage.kill(soldier);
                    expect([what, shown.isDeathTaken, stage.view.taken]).toEqual([what, true, 1]);
                    stage.see(9, what);
                    expect([...stage.problems]).toEqual([]);
                    // Two halves of the same body, `see` finds every part that is there twice.
                    expect(stage.corpses.length).toBeLessThanOrEqual(isBlown ? 2 : 1);
                    // Nobody holds ashes, they sink into the ground by themselves.
                    expect(stage.dolls.count).toBeGreaterThanOrEqual(stage.corpses.length);
                    if (stage.corpses.length) {
                        expect(stage.corpses[0].doll.isDown).toBe(true);
                        // Fire and radiation change how he looks, everybody else is the same as before.
                        expect(stage.view.figures.has(figure)).toBe(true);
                    }
                    stage.tear(false);
                    stage.see(290, what);
                    expect([...stage.problems]).toEqual([]);
                    expect([stage.view.figures.size, stage.corpses.length, stage.dolls.count]).toEqual([0, 0, 0]);
                    expect(stage.hasFailed()).toBe(false);
                }
            });
        }
    }

    test('below a tank, in the water, out of the air and out of a wreck', () => {
        const kinds: [string, object, (() => { terrainType: TerrainType })?][] = [
            ['tank', { deathType: DeathType.Crush }], ['sea', { zone: ZoneType.Water }, LAKE], ['drowned', { zone: ZoneType.Water, infDeathType: InfDeathType.None }, LAKE],
            ['parachute', { stance: StanceType.Paradrop, position: { worldPosition: { x: 2048, y: 700, z: 2048 } } }],
            ['passenger', { isSpawned: false }], ['no wound', { infDeathType: InfDeathType.None }],
        ];
        for (const isCrowded of [false, true]) {
            for (const [what, changes, spec] of kinds) {
                const stage = createStage(spec ?? undefined);
                if (isCrowded) {
                    (stage.dying as any).limit = 0;
                }
                const soldier = createSoldier(8, 8, changes);
                if (what === 'parachute') {
                    stage.drop();
                }
                if (what !== 'passenger') {
                    stage.view.enter(soldier, 'CONS');
                }
                stage.kill(soldier);
                stage.see(12, what);
                expect([...stage.problems]).toEqual([]);
                expect(stage.view.figures.size).toBeLessThanOrEqual(2);
                stage.see(290, what);
                expect([what, ...stage.problems]).toEqual([what]);
                expect([what, stage.view.figures.size, stage.corpses.length, stage.dolls.count]).toEqual([what, 0, 0, 0]);
                expect(stage.hasFailed()).toBe(false);
            }
        }
    });

    test('whoever is only taken away has no body', () => {
        for (const deathType of [DeathType.Temporal, DeathType.None]) {
            const stage = createStage();
            const soldier = createSoldier(8, 8, { deathType });
            stage.view.enter(soldier);
            stage.kill(soldier);
            stage.run(1);
            expect([stage.view.taken, stage.dolls.count, stage.corpses.length]).toEqual([0, 0, 0]);
        }
    });
});

describe.skipIf(!hasPeople)('every death', () => {
    const kinds: [string, Partial<Casualty>, (() => { terrainType: TerrainType })?][] = [
        ['soldier', { helmet: 0 as any, weapon: 0 as any }], ['soldier on the move', { isMoving: true }], ['soldier on his belly', { isProne: true }],
        ['soldier who was hit from nowhere', { dirX: 0, dirZ: 0 }],
        ['animal', { circumstances: circumstances({ human: false }), look: createDog() }],
        ['machine', { circumstances: circumstances({ machine: true }), look: createTrooper('SHK') }],
        ['paratrooper', { circumstances: circumstances({ place: Place.Air }), chute: true, y: 500, height: 500 } as Partial<Casualty>],
        ['rocketeer', { circumstances: circumstances({ crashed: true }), look: createTrooper('ROCK') }],
        ['swimmer', { circumstances: circumstances({ place: Place.Water }) }, LAKE],
    ];
    kinds.forEach(([name, changes, spec]) => test(`moves the one figure without jumps: ${name}`, () => {
        const stage = createStage(spec);
        const { dying, fx, view } = stage;
        if (name === 'paratrooper') {
            stage.drop();
        }
        for (const harm of HARMS) {
            for (const { death } of findOptions(stage.createVictim(harm, changes, blow(0.5, 'fire')))) {
                stage.dolls.clear();
                // The parachute of the one before still lies there.
                (fx as any).parts.chutes.clear();
                const victim = stage.createVictim(harm, changes, blow(0.5, 'fire'), harm * 31 + death.name.length);
                expect(victim.doll).toBeDefined();
                const whole = sizeOf(view);
                stage.tear(true);
                (dying as any).start(victim, death(victim, fx));
                stage.see(8, death.name);
                expect([...stage.problems]).toEqual([]);
                expect([death.name, dying.count]).toEqual([death.name, 0]);
                // What flies about is not on him any more.
                expect(sizeOf(view, true) <= whole).toBe(true);
                expect([death.name, stage.dolls.count >= stage.corpses.length]).toEqual([death.name, true]);
                const isLying = stage.corpses.every(({ doll }) => heightOf(view.look().find(({ figure }) => figure === doll.model)!) < LYING);
                expect([death.name, isLying]).toEqual([death.name, true]);
                stage.corpses.length = 0;
            }
        }
        expect(stage.hasFailed()).toBe(false);
    }));
});

describe.skipIf(!hasPeople)('the figures of the dead', () => {
    test('are gone with the view, and pictures go on', () => {
        const stage = createStage();
        for (let i = 0; i < 6; i++) {
            const soldier = createSoldier(4 + i, 8);
            stage.view.enter(soldier);
            stage.kill(soldier);
        }
        stage.run(0.4);
        expect(stage.dolls.count).toBe(6);
        stage.view.close();
        stage.run(8);
        expect([stage.dolls.count, stage.corpses.length, stage.corpses.some(({ doll }) => doll)]).toEqual([0, 6, false]);
        const { layer } = (stage.module as any).corpses;
        expect(layer.ground.count).toBe(6);
        const next = new FakeView(stage.ctx);
        stage.run(1.5);
        expect([next.figures.size, stage.dolls.count, layer.ground.count]).toEqual([6, 6, 0]);
        expect(stage.hasFailed()).toBe(false);
    });

    test('are there with the first picture of the 3D view, also of those who were still falling', () => {
        const stage = createStage(), { corpses, dying } = stage.module as any;
        stage.view.close();
        for (let i = 0; i < 4; i++) {
            stage.kill(createSoldier(4 + i, 8));
        }
        stage.run(6);
        const fallen = stage.corpses.length;
        for (let i = 0; i < 4; i++) {
            stage.kill(createSoldier(4 + i, 11));
        }
        stage.run(0.2);
        const falling = dying.actors.length;
        expect([fallen, falling > 0]).toEqual([4, true]);
        const next = new FakeView(stage.ctx);
        stage.run(0.05);
        expect(corpses.layer.ground.count).toBe(0);
        expect(dying.actors.every(({ victim }: any) => victim.doll)).toBe(true);
        expect(stage.corpses.every(({ doll }) => doll)).toBe(true);
        expect(next.figures.size).toBe(stage.corpses.length + dying.actors.length);
        stage.run(4);
        expect([stage.corpses.length, stage.hasFailed()]).toEqual([8, false]);
    });

    test('get their figures as soon as the models have come, not only with the first picture', () => {
        const stage = createStage(), { corpses } = stage.module as any;
        stage.view.close();
        for (let i = 0; i < 3; i++) {
            stage.kill(createSoldier(4 + i, 8));
        }
        stage.run(6);
        const next = new FakeView(stage.ctx), make = next.makeBody.bind(next);
        next.makeBody = () => undefined;
        stage.run(2);
        const before = stage.corpses.filter(({ doll }) => doll).length;
        next.makeBody = make;
        stage.run(0.6);
        expect([before, stage.corpses.filter(({ doll }) => doll).length, corpses.layer.ground.count, corpses.rebuildIn]).toEqual([0, 3, 0, Infinity]);
    });

    test('a body that goes wrong is taken away, and nothing else ends', () => {
        const stage = createStage();
        for (const rx of [5, 9]) {
            const soldier = createSoldier(rx, 8);
            stage.view.enter(soldier);
            stage.kill(soldier);
        }
        stage.run(8);
        const [first, second] = stage.corpses;
        first.doll.lie = () => {
            throw new Error('broken');
        };
        stage.run(1);
        expect([stage.corpses.length, stage.corpses[0], stage.dolls.count, stage.hasFailed()]).toEqual([1, second, 1, false]);
        expect(errors.mock.calls).toHaveLength(1);
        errors.mockClear();
    });

    test('who hangs dead on a parachute hangs on a model of one until he is down', () => {
        const stage = createStage(), { dying, fx, view } = stage;
        const hang = () => {
            const victim = stage.createVictim(Harm.Bullet, { circumstances: circumstances({ place: Place.Air }), chute: true, y: 300, height: 300 });
            (dying as any).start(victim, hangsDead(victim, fx));
            return victim;
        };
        const findCanopies = () => [...view.figures].filter(({ model }) => model.name === CANOPY);
        const add = spyOn(stage.ctx.decals, 'add'), victim = hang();
        for (let i = 0; i < 30; i++) {
            stage.see(1 / 60);
            const canopies = findCanopies();
            expect(canopies).toHaveLength(1);
            // The straps, 168 cm above the feet of who hangs in them, lie on his shoulders, however he swings.
            const [{ place, turn }] = canopies, end = new THREE.Vector3(0, 86, 0).applyQuaternion(turn).add(place);
            expect(end.y - victim.y).toBeGreaterThan(20);
            expect(end.distanceTo(new THREE.Vector3(victim.x, victim.y, victim.z))).toBeLessThan(48);
        }
        // Then it falls together over him, until it is as flat as the cloth that stays there.
        const countCloth = () => add.mock.calls.filter(([{ sprite }]) => sprite.name.endsWith(':cloth')).length;
        let height = 1, heights = 0;
        for (let i = 0; i < 360; i++) {
            stage.see(1 / 60);
            const [canopy] = findCanopies(), now = canopy?.pose.matrices[5] ?? height;
            expect(now).toBeLessThanOrEqual(height);
            expect(now > 0.1 ? countCloth() : 0).toBe(0);
            heights += now < height ? 1 : 0;
            height = now;
        }
        expect(heights).toBeGreaterThan(40);
        expect(height).toBeLessThan(0.1);
        // It stays there as a model that the wind can fill again, not as a picture of cloth, and goes after some time.
        expect([[...stage.problems], findCanopies().length, countCloth()]).toEqual([[], 1, 0]);
        stage.see(110);
        expect(findCanopies()).toEqual([]);
        add.mockRestore();
        // Whoever has no figure any more is a picture with everything that he has on him.
        const other = hang();
        stage.run(0.2);
        expect(findCanopies()).toHaveLength(1);
        other.doll = undefined;
        stage.run(1 / 60);
        expect(findCanopies()).toEqual([]);
        stage.dolls.clear();
        hang();
        stage.run(0.2);
        view.close();
        stage.run(1);
        expect(stage.hasFailed()).toBe(false);
    });
    test('whoever comes to rest is down, even if only his knees and his forehead touch the ground', () => {
        const stage = createStage(), doll = stage.dolls.make(createTrooper(), { x: 2048, y: 0, z: 2048 }, 0)!, limp = doll.letGo()!;
        Object.defineProperty(limp, 'hasLanded', { get: () => false, set: () => { } });
        for (let frame = 0; frame < 900 && doll.limp; frame++) {
            expect(doll.isDown).toBe(false);
            doll.hold();
            stage.dolls.update(1 / 60);
        }
        expect([!!doll.limp, doll.isDown, doll.isSolid]).toEqual([false, true, true]);
    });
    test('a rifle that he has let go of is no arm that an explosion could tear off', () => {
        const stage = createStage(), doll = stage.dolls.make(createTrooper(), { x: 2048, y: 0, z: 2048 }, 0)!;
        // In the models it is the hand on the other side that holds it.
        doll.lose([Limb.LeftArm]);
        expect([doll.hasLimb(Limb.LeftArm), doll.has('weapon')]).toEqual([false, false]);
        let dropped = 0;
        for (let i = 0; i < 20; i++) {
            const other = stage.dolls.make(createTrooper(), { x: 2300, y: 0, z: 2048 }, 0)!;
            other.letGo();
            for (let frame = 0; frame < 90; frame++) {
                other.hold();
                stage.dolls.update(1 / 60);
            }
            other.lose([Limb.LeftArm]);
            dropped += other.has('weapon') ? 1 : 0;
            expect([other.hasLimb(Limb.LeftArm), other.hasLimb(Limb.RightArm)]).toEqual([false, true]);
            stage.dolls.remove(other);
        }
        expect(dropped).toBeGreaterThan(5);
    });
    test('an explosion tears limbs off and throws the rest, until nothing is left that holds together', () => {
        const stage = createStage(), soldier = createSoldier(8, 8);
        stage.view.enter(soldier);
        stage.kill(soldier);
        stage.see(9);
        const sizes = [sizeOf(stage.view)];
        for (let i = 0; i < 9 && stage.corpses.length; i++) {
            const [{ x, y, z }] = stage.corpses;
            stage.tear(true);
            stage.ctx.signals.blast.emit({ x: x + 20, y, z, power: 1, kind: 'explosive' } as any);
            stage.see(1 / 60, `blast ${i}`);
            stage.tear(false);
            expect(stage.dolls.count).toBe(stage.corpses.length);
            stage.see(4, `blast ${i}`);
            sizes.push(sizeOf(stage.view));
        }
        expect([...stage.problems]).toEqual([]);
        expect(sizes.every((size, i) => !i || size < sizes[i - 1])).toBe(true);
        expect(sizes.length).toBeGreaterThan(2);
        expect([sizes[sizes.length - 1], stage.dolls.count, stage.corpses.length, stage.hasFailed()]).toEqual([0, 0, 0, false]);
    });

    test('a vehicle presses them flat and wide', () => {
        const stage = createStage(), doll = stage.createVictim(Harm.Bullet).doll!, size = () => {
            const [{ figure: { pose: { matrices }, model } }] = stage.view.look();
            // Height and width of the breast in the world.
            const row = model.def.parts.findIndex(({ name }) => name === 'chest') * 12;
            return [matrices.subarray(row + 4, row + 7), matrices.subarray(row, row + 3)].map((way) => Math.hypot(...way));
        };
        const rest = (seconds: number) => {
            for (let i = seconds * 60; i > 0; i--) {
                doll.hold();
                doll.lie({ x: 2048, y: 0, z: 2048 }, { x: 0, y: 0 }, 0);
                stage.dolls.update(1 / 60);
            }
        };
        rest(1);
        const [height, width] = size();
        doll.flatten();
        rest(1);
        const [flat, wide] = size();
        expect(flat).toBeLessThan(height * 0.3);
        expect(wide).toBeGreaterThan(width * 1.3);
    });

    test('flames and smoke find a place on what is left of them', () => {
        const stage = createStage(), doll = stage.createVictim(Harm.Bullet).doll!, random = new VfxRandom(3), spot = { x: 0, y: 0, z: 0 };
        doll.lose([Limb.LeftLeg, Limb.RightLeg]);
        for (let i = 0; i < 60; i++) {
            doll.hold();
            doll.lie({ x: 2048, y: 0, z: 2048 }, { x: 0, y: 0 }, 0);
            stage.dolls.update(1 / 60);
        }
        const [{ figure, parts }] = stage.view.look(), { matrices } = figure.pose, { place, scale } = figure;
        const places = parts.map((name) => {
            const row = figure.model.def.parts.findIndex((part) => part.name === name) * 12;
            return [3, 7, 11].map((i) => matrices[row + i] * scale);
        });
        for (let i = 0; i < 200; i++) {
            doll.findSpot(random, spot);
            const at = [spot.x - place.x, spot.y - place.y, spot.z - place.z];
            expect(Math.min(...places.map((other) => Math.hypot(...other.map((v, j) => v - at[j]))))).toBeLessThan(30);
            expect(spot.y).toBeGreaterThan(-6);
            expect(spot.y).toBeLessThan(45);
        }
    });

    test('blood soaks into the ground below them, and drops lie only where there is none', () => {
        const stage = createStage(), { stains } = stage.module as any, spilled = () => stage.spills.length;
        stains.drop(2048, 0, 2048, 0.5);
        stains.track(2048, 0, 2048, 1, 0, 1);
        stains.splatter(2048, 0, 2048, 1, 0, 0.1);
        stage.run(0.3);
        expect(stains.count).toBe(0);
        expect(spilled()).toBeGreaterThan(5);
        // Not on a bridge.
        let before = spilled();
        stains.drop(2048, 100, 2048, 0.5);
        expect([stains.count, spilled()]).toEqual([1, before]);
        stage.settings.gore.value = false;
        stains.drop(2048, 0, 2048, 0.5);
        stains.drop(2048, 100, 2048, 0.5);
        expect([stains.count, spilled()]).toEqual([0, 0]);
        stage.settings.gore.value = true;
        stage.view.close();
        before = spilled();
        stains.drop(2048, 0, 2048, 0.5);
        expect([stains.count, spilled()]).toEqual([1, before]);
    });

    test('look the way the pictures do', () => {
        // On the map: 0 = away from the viewer, then to the left.
        const ways = [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1]];
        ways.forEach(([x, z], facing) => {
            const angle = findAngle(facing), length = Math.hypot(x, z);
            expect(Math.cos(angle)).toBeCloseTo(x / length);
            expect(-Math.sin(angle)).toBeCloseTo(z / length);
        });
    });

    test('whoever is thrown never stands still in a picture of a fast screen', () => {
        const stage = createStage(undefined, 24), seen = new Stillness();
        stage.run(WARM, undefined, FAST);
        for (let i = 0; i < 12; i++) {
            const soldier = createSoldier(6 + (i % 4) * 3, 6 + (i >> 2) * 4, { infDeathType: i % 2 ? InfDeathType.Explode : InfDeathType.ExplodeAlt });
            stage.view.enter(soldier);
            stage.kill(soldier);
        }
        // What lies there may be still, so only while they are in the air.
        for (let frame = 0; frame < 2 * FAST; frame++) {
            stage.run(1 / FAST, undefined, FAST);
            for (const figure of [...stage.view.figures, ...stage.view.pieces]) {
                if (figure.place.y > 60) {
                    seen.noteFigure(figure);
                }
            }
        }
        const { moved, still, short } = seen.count();
        expect(moved).toBeGreaterThan(FAST);
        expect(still).toBe(0);
        expect(short).toBeLessThan(0.05 * moved);
    });

    test('there are only as many as the device can show', () => {
        const stage = createStage(undefined, 24);
        for (let i = 0; i < 150; i++) {
            const soldier = createSoldier(1 + (i % 20), 1 + ((i * 7) % 20));
            stage.view.enter(soldier);
            stage.kill(soldier);
            stage.run(0.05);
        }
        stage.run(20);
        const { quality } = stage.ctx;
        expect(stage.dolls.count).toBe(stage.corpses.length);
        expect(stage.dolls.count).toBeLessThanOrEqual(130);
        expect(stage.view.figures.size).toBeLessThanOrEqual(stage.dolls.count * 2);
        expect(quality.maxDecals).toBeGreaterThan(0);
        expect(stage.hasFailed()).toBe(false);
    });
});
