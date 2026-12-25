import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { SequenceType } from '@/game/art/SequenceType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { TerrainType } from '@/engine/type/TerrainType';
import type { Blow, Casualty } from '@/engine/vfx/gore/Casualty';
import { Place, type Circumstances } from '@/engine/vfx/gore/deathPlan';
import { chooseDeath, type Memory } from '@/engine/vfx/gore/dying/chooseDeath';
import type { DeathFx } from '@/engine/vfx/gore/dying/DeathFx';
import { findOptions } from '@/engine/vfx/gore/dying/deathOptions';
import { hangsDead } from '@/engine/vfx/gore/dying/deaths/fallen';
import type { Dying } from '@/engine/vfx/gore/dying/Dying';
import { FigureArt } from '@/engine/vfx/gore/dying/FigureArt';
import { findHarm, Harm } from '@/engine/vfx/gore/dying/harm';
import type { DeathScript } from '@/engine/vfx/gore/dying/moves';
import { Victim } from '@/engine/vfx/gore/dying/Victim';
import type { Look } from '@/engine/vfx/gore/SoldierArt';
import { SpriteFlag } from '@/engine/vfx/core/SpriteBatch';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { createFile, createGore, createLook, createSoldier, SEQUENCES } from './goreFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});
const LAKE = () => ({ terrainType: TerrainType.Water });
const HARMS = Object.values(Harm).filter((harm): harm is Harm => typeof harm === 'number');
const circumstances = (changes: Partial<Circumstances> = {}): Circumstances => ({
    cause: InfDeathType.Gunfire, way: DeathType.Normal, place: Place.Ground, human: true, machine: false, crashed: false, ...changes,
});
const blow = (force: number, kind: Blow['kind'] = 'shell'): Blow => ({ dirX: 1, dirZ: 0, force, kind });

/** With all sequences that soldiers of the game have. */
const createTrooper = () => createLook('E1', {
    sequences: new Map([
        ...SEQUENCES, ...[SequenceType.Walk, SequenceType.Crawl, SequenceType.Down, SequenceType.Cheer, SequenceType.Panic, SequenceType.Paradrop]
            .map((type) => [type, { startFrame: 0, frameCount: 6, facingMult: 0 }] as const),
    ]),
});
/** A stage without a match for single deaths. */
function createStage(spec?: () => { terrainType: TerrainType }) {
    const scene = createGore(16, spec);
    const dying: Dying = (scene.module as any).dying;
    const fx: DeathFx = (dying as any).fx;
    const figures = new FigureArt(scene.ctx.sprites, (scene.module as any).art);
    const createVictim = (harm: Harm, changes: Partial<Casualty> = {}, force?: Blow) => new Victim({
        x: 2048, y: 0, z: 2048, dirX: 1, dirZ: 0, look: createTrooper(), facing: 2, height: 0, isMoving: false, isProne: false,
        circumstances: circumstances(), ...changes,
    }, harm, 1, new VfxRandom(7), figures, force);
    return {
        ...scene, dying, fx, createVictim,
        play: (victim: Victim, death: DeathScript) => (dying as any).start(victim, death(victim, fx)),
    };
}
const countLimbs = ({ ctx }: { ctx: { bodies: any } }) => {
    const { count, types } = ctx.bodies;
    return types.slice(0, count).filter((type: any) => type.sprite.name.includes('limbs')).length;
};

describe('what kills somebody', () => {
    const weapon = (infDeath: InfDeathType, warhead: object = {}, rules: object = {}): any => ({
        rules: { name: 'Gun', ...rules }, warhead: { rules: { name: 'HE', infDeath, ...warhead } },
    });
    const shooter = (changes: object = {}): any => ({ isInfantry: () => false, isBuilding: () => false, isAircraft: () => false, ...changes });
    const find = (changes: Partial<Circumstances>, ...rest: any[]) => findHarm(circumstances(changes), ...rest);

    test('follows the weapon, the way and the place', () => {
        const { Electro, Explode, Fire, Gunfire, HeadExplode, None, Nuke } = InfDeathType;
        const dog = shooter({ isInfantry: () => true });
        expect(find({ way: DeathType.Crush })).toBe(Harm.Tracks);
        expect(find({ place: Place.Inside })).toBe(Harm.Wreck);
        expect(find({ crashed: true })).toBe(Harm.Fall);
        expect(find({}, weapon(Gunfire, { parasite: true }), dog)).toBe(Harm.Teeth);
        expect(find({}, weapon(Gunfire, { parasite: true }), shooter())).toBe(Harm.Blades);
        expect(find({}, weapon(Gunfire, { parasite: true }), shooter({ rules: { naval: true } }))).toBe(Harm.Sea);
        expect(find({ cause: Nuke }, weapon(Nuke, {}, { isRadBeam: true }), dog)).toBe(Harm.Radiation);
        expect(find({ cause: Electro }, weapon(Electro, {}, { isElectricBolt: true }), dog)).toBe(Harm.Electricity);
        expect(find({ cause: Electro }, weapon(Electro, { name: 'PrismWarhead' }), shooter())).toBe(Harm.Beam);
        expect(find({ cause: Fire }, weapon(Fire, {}, { isLaser: true }), shooter())).toBe(Harm.Beam);
        expect(find({ cause: HeadExplode }, weapon(HeadExplode, { psychicDamage: true }), dog)).toBe(Harm.Mind);
        expect(find({}, weapon(Gunfire, { name: 'VirusGas' }), shooter())).toBe(Harm.Gas);
        expect(find({ cause: Fire })).toBe(Harm.Fire);
        expect(find({ cause: Explode })).toBe(Harm.Blast);
        expect(find({ cause: None })).toBe(Harm.Unknown);
        expect(find({ cause: None, place: Place.Water })).toBe(Harm.Sea);
    });

    test('an explosion counts more than the fire of the same bomb when it is close', () => {
        expect(find({ cause: InfDeathType.Fire }, undefined, undefined, blow(0.8))).toBe(Harm.Blast);
        expect(find({ cause: InfDeathType.Fire }, undefined, undefined, blow(0.2))).toBe(Harm.Fire);
        expect(find({ cause: InfDeathType.None }, undefined, undefined, blow(0.4))).toBe(Harm.Blast);
        expect(find({ cause: InfDeathType.None }, undefined, undefined, blow(0.05))).toBe(Harm.Unknown);
    });
});

describe('the choice of a death', () => {
    function choose(harm: Harm, count: number, changes: Partial<Casualty> = {}, force?: Blow) {
        const { createVictim, fx } = createStage();
        const memory: Memory = new Map();
        const random = new VfxRandom(3);
        return Array.from({ length: count }, () => {
            const victim = createVictim(harm, changes, force);
            Object.assign(victim, { random });
            return chooseDeath(victim, fx, memory).name;
        });
    }

    test('ten men killed by the same weapon die in at least six ways', () => {
        const causes: [Harm, Blow?][] = [
            [Harm.Bullet], [Harm.Volley], [Harm.Sniper], [Harm.Blast, blow(0.7)], [Harm.Blast, blow(0.3)], [Harm.Fire], [Harm.Electricity],
            [Harm.Beam], [Harm.Radiation], [Harm.Gas], [Harm.Teeth], [Harm.Blades], [Harm.Mind], [Harm.Tracks], [Harm.Wreck],
        ];
        for (const [harm, force] of causes) {
            expect([Harm[harm], new Set(choose(harm, 10, {}, force)).size >= 6]).toEqual([Harm[harm], true]);
        }
    });

    test('the closer an explosion, the less is left of somebody', () => {
        const near = choose(Harm.Blast, 40, {}, blow(1.2));
        const far = choose(Harm.Blast, 40, {}, blow(0.15));
        expect(near).toContain('tornApart');
        expect(near).not.toContain('pushedOver');
        expect(far).toContain('pushedOver');
        expect(far.some((name) => /torn|cut|loses|blown/i.test(name))).toBe(false);
    });

    test('the stance and the movement matter', () => {
        const prone = choose(Harm.Bullet, 20, { isProne: true });
        expect(new Set(prone)).toEqual(new Set(['diesProne']));
        expect(choose(Harm.Bullet, 20)).not.toContain('runsOn');
        expect(choose(Harm.Bullet, 20, { isMoving: true }).filter((name) => name === 'runsOn').length).toBeGreaterThan(2);
    });

    test('animals, machines, swimmers and paratroopers have ways of their own', () => {
        const names = (changes: Partial<Circumstances>, more: Partial<Casualty> = {}) =>
            new Set(choose(Harm.Bullet, 20, { circumstances: circumstances(changes), ...more }));
        const all = [names({}), names({ human: false }), names({ machine: true }), names({ place: Place.Water }), names({ place: Place.Air })];
        all.forEach((own, i) => all.slice(i + 1).forEach((other) => expect([...own].filter((name) => other.has(name))).toEqual([])));
        expect(names({ place: Place.Air }, { chute: true, height: 400 })).toContain('hangsDead');
        expect(names({ place: Place.Air }, { chute: true, height: 2000 })).not.toContain('hangsDead');
    });
});

describe('every death', () => {
    const noFile: Partial<Look> = { file: undefined, colors: undefined, sequences: new Map() };
    const kinds: [string, Partial<Casualty>][] = [
        ['soldier', {}], ['soldier on the move', { isMoving: true, weapon: 0, helmet: 0 }], ['soldier on his belly', { isProne: true }],
        ['soldier without pictures', { look: createLook('NONE', noFile) }],
        ['soldier who was hit from nowhere', { dirX: 0, dirZ: 0 }],
        ['animal', { circumstances: circumstances({ human: false }), look: createLook('DOG', { animal: true, file: createFile(true) }) }],
        ['animal without pictures', { circumstances: circumstances({ human: false }), look: createLook('COW', { ...noFile, animal: true }) }],
        ['machine', { circumstances: circumstances({ machine: true }) }],
        ['paratrooper', { circumstances: circumstances({ place: Place.Air }), chute: true, y: 500, height: 500 }],
        ['somebody on a bridge that breaks', { circumstances: circumstances({ place: Place.Air }), y: 400, height: 400 }],
        ['one of the dead', { look: createLook('ZCIVA', { risen: 'ZCIVA' }) }],
        ['one of the dead who gets up again', { look: createLook('ZSOLA', { risen: 'ZSOLA' }), isRestless: () => true }],
        ['dead burster', { look: createLook('ZBURST', { risen: 'ZBURST' }) }],
        ['dead brute', { look: createLook('ZBRUTE', { risen: 'ZBRUTE', heft: 3 }) }],
        ['rocketeer', { circumstances: circumstances({ crashed: true }) }],
    ];
    for (const isGore of [true, false]) {
        test.each(kinds)(`comes to an end in time, whoever it is, ${isGore ? 'with' : 'without'} blood: %s`, (_name, changes) => {
            const stage = createStage();
            stage.settings.gore.value = isGore;
            const { fx, dying } = stage;
            for (const harm of HARMS) {
                const sample = stage.createVictim(harm, changes, blow(0.5, 'fire'));
                for (const { death, needsBlood } of findOptions(sample)) {
                    if (needsBlood && !isGore) {
                        continue;
                    }
                    const victim = stage.createVictim(harm, changes, blow(0.5, 'fire'));
                    stage.play(victim, death);
                    stage.run(7.5);
                    expect([death.name, dying.count]).toEqual([death.name, 0]);
                    expect(Number.isFinite(victim.x + victim.y + victim.z)).toBe(true);
                    expect(Math.hypot(victim.x - 2048, victim.z - 2048)).toBeLessThan(1500);
                    if (!isGore) {
                        const { machine } = victim.casualty.circumstances;
                        expect([death.name, stage.count().corpses, stage.spills.length, machine ? 0 : countLimbs(stage) + victim.lost.length])
                            .toEqual([death.name, 0, 0, 0]);
                    }
                }
            }
            expect(fx.isBloody).toBe(isGore);
            expect(stage.hasFailed()).toBe(false);
        });
    }

    test('in the water, too', () => {
        const stage = createStage(LAKE);
        const changes = { circumstances: circumstances({ place: Place.Water }) };
        for (const { death } of findOptions(stage.createVictim(Harm.Bullet, changes))) {
            stage.play(stage.createVictim(Harm.Bullet, changes), death);
            stage.run(9);
            expect([death.name, stage.dying.count, stage.count().corpses]).toEqual([death.name, 0, 0]);
        }
        expect(stage.spills).toHaveLength(0);
        expect(stage.hasFailed()).toBe(false);
    });

    test('does not depend on the frame rate', () => {
        const fall = (rate: number) => {
            const { ctx, createVictim, play, dying } = createStage();
            const victim = createVictim(Harm.Blast, {}, blow(0.6));
            play(victim, function* () {
                victim.fly(300, 500, 100, 5);
                while (victim.isAirborne || victim.speed > 0) {
                    yield 0;
                }
            });
            for (let i = 0; i < rate * 3; i++) {
                dying.update(1 / rate);
            }
            expect(ctx.particles.count).toBeGreaterThanOrEqual(0);
            return [victim.x, victim.z];
        };
        const [slow, fast] = [fall(20), fall(120)];
        expect(Math.abs(slow[0] - fast[0])).toBeLessThan(25);
        expect(Math.abs(slow[1] - fast[1])).toBeLessThan(25);
    });
});

describe('the dying in a match', () => {
    test('the match does not draw somebody who dies in his own way', () => {
        const scene = createGore();
        const soldier = createSoldier(4, 4);
        const shown: any = {};
        scene.shown.set(soldier, shown);
        scene.kill(soldier);
        expect(shown.isDeathTaken).toBe(true);
        scene.run(0.1);
        expect(scene.count().dying).toBe(1);
        scene.run(7);
        expect(scene.count()).toMatchObject({ dying: 0, corpses: 1 });
    });

    test('nor does it hide somebody nobody can take over', () => {
        const isTaken = (soldier: any, prepare?: (scene: ReturnType<typeof createGore>) => void) => {
            const scene = createGore();
            const shown: any = {};
            prepare?.(scene);
            scene.shown.set(soldier, shown);
            scene.kill(soldier);
            return !!shown.isDeathTaken;
        };
        expect(isTaken(createSoldier(4, 4))).toBe(true);
        expect(isTaken(createSoldier(4, 4, { deathType: DeathType.Temporal }))).toBe(false);
        expect(isTaken(createSoldier(4, 4), (scene) => (scene.shroud.isHidden = true))).toBe(false);
        expect(isTaken(createSoldier(4, 4), (scene) => ((scene.module as any).dying.limit = 0))).toBe(false);
        expect(isTaken(createSoldier(4, 4, { position: { worldPosition: { x: 90000, y: 0, z: 0 } } }))).toBe(false);
    });

    test('only as many as the quality allows, the match shows the others', () => {
        for (const [maxDecals, most] of [[48, 6], [128, 9], [320, 22], [1400, 48]]) {
            const scene = createGore(12);
            scene.module.onQualityChange({ ...scene.ctx.quality, maxDecals });
            let taken = 0;
            for (let i = 0; i < 80; i++) {
                const soldier = createSoldier(1 + (i % 10), 1 + ((i * 7) % 10));
                const shown: any = {};
                scene.shown.set(soldier, shown);
                scene.kill(soldier);
                taken += shown.isDeathTaken ? 1 : 0;
            }
            expect(taken).toBe(most);
            scene.run(0.02);
            expect(scene.count().dying).toBeLessThanOrEqual(48);
            scene.run(8);
            expect(scene.count().dying).toBe(0);
            expect(scene.hasFailed()).toBe(false);
        }
    });

    test('of many who are killed at once some begin a moment later', () => {
        const scene = createGore(12);
        const { dying } = scene.module as any;
        dying.limit = 48;
        const spray = spyOn(dying.fx, 'spray');
        for (let i = 0; i < 12; i++) {
            scene.kill(createSoldier(1 + (i % 6), 2 + Math.floor(i / 6) * 3));
        }
        const victims = () => new Set(spray.mock.calls.map(([victim]) => victim)).size;
        scene.run(1 / 60);
        expect([victims(), scene.count().dying]).toEqual([4, 12]);
        scene.run(0.15);
        expect(victims()).toBe(12);
    });

    test('without blood the body lies there for a moment and fades', () => {
        const scene = createGore();
        scene.settings.gore.value = false;
        scene.kill(createSoldier(4, 4));
        scene.run(0.5);
        expect(scene.count().dying).toBe(1);
        scene.run(7);
        expect(scene.count()).toMatchObject({ dying: 0, corpses: 0, stains: 0, wounds: 0, bodies: scene.count().bodies });
        expect(scene.spills).toHaveLength(0);
    });

    test('a parachute goes on alone', () => {
        const scene = createGore();
        const add = spyOn(scene.ctx.decals, 'add');
        scene.kill(createSoldier(4, 4, { stance: StanceType.Paradrop, position: { worldPosition: { x: 1024, y: 700, z: 1024 } } }));
        scene.run(12);
        const cloths = add.mock.calls.filter(([{ sprite }]) => sprite.name.endsWith(':cloth'));
        expect(cloths).toHaveLength(1);
        expect(scene.count()).toMatchObject({ dying: 0, corpses: 1 });
        expect(scene.corpses[0].y).toBe(0);
    });

    test('a tank presses blood and limbs out to both sides and takes red tracks along', () => {
        const scene = createGore(12);
        const tank: any = {
            isSpawned: true, rules: {}, position: { worldPosition: { x: 1024, y: 0, z: 1280 } }, isVehicle: () => true, isInfantry: () => false,
        };
        const sides: number[] = [];
        const { fragments } = (scene.module as any).aftermath;
        const spy = spyOn(fragments, 'tearOff').mockImplementation((...[push]: any[]) => void sides.push(Math.sign(push.dirZ)));
        for (let i = 0; i < 8; i++) {
            tank.position.worldPosition.x = 1024;
            scene.kill(createSoldier(5, 5, { deathType: DeathType.Crush }), { obj: tank });
            scene.run(3, (seconds) => (tank.position.worldPosition.x += 300 * seconds));
        }
        spy.mockRestore();
        expect(sides.filter((side) => side > 0).length).toBeGreaterThan(3);
        expect(sides.filter((side) => side < 0).length).toBeGreaterThan(3);
        expect(scene.corpses.filter(({ flat }: any) => flat).length).toBeGreaterThan(2);
        expect(scene.count().stains).toBeGreaterThan(10);
        expect(scene.hasFailed()).toBe(false);
    });

    test('without blood nobody is pressed flat, he only lies there', () => {
        const pictures = (isGore: boolean) => {
            const stage = createStage();
            stage.settings.gore.value = isGore;
            const names = new Set<string>();
            for (const changes of [{}, { circumstances: circumstances({ human: false }), look: createLook('DOG', { animal: true }) }]) {
                for (const { death, needsBlood } of findOptions(stage.createVictim(Harm.Tracks, changes))) {
                    if (!needsBlood) {
                        const victim = stage.createVictim(Harm.Tracks, changes);
                        stage.play(victim, death);
                        stage.run(2);
                        names.add(victim.figure.sprite.name);
                    }
                }
            }
            return [...names].filter((name) => name.endsWith('crushed'));
        };
        expect(pictures(true)).toHaveLength(2);
        expect(pictures(false)).toEqual([]);
    });

    test('who dies on his parachute hangs on it until he is down', () => {
        const { ctx, createVictim, play, run, dying } = createStage();
        const add = spyOn(ctx.decals, 'add');
        const victim = createVictim(Harm.Bullet, { circumstances: circumstances({ place: Place.Air }), chute: true, y: 300, height: 300 });
        play(victim, hangsDead);
        run(0.5);
        expect([!!victim.canopy, victim.y > 0, add.mock.calls.length]).toEqual([true, true, 0]);
        run(6);
        expect([!!victim.canopy, victim.y, dying.count]).toEqual([false, 0, 0]);
        expect(add.mock.calls.filter(([{ sprite }]) => sprite.name.endsWith(':cloth'))).toHaveLength(1);
    });

    test('radiation leaves a heap where somebody stood, or bones the way he lay', () => {
        const { createVictim, fx, settings } = createStage();
        const victim = createVictim(Harm.Radiation);
        const heap = fx.props.puddle(victim).image;
        const bones = [[1, -1], [1, 0], [1, 0.5], [-1, 1]].map(([x, z]) => {
            victim.lie(x, z);
            return fx.props.puddle(victim);
        });
        expect(bones.map(({ image }) => image)).not.toContain(heap);
        expect(new Set(bones.slice(0, 3).map(({ image }) => image)).size).toBe(3);
        // To the left is the mirror image of to the right.
        expect([bones[3].image, bones[3].flags]).toEqual([bones[0].image, SpriteFlag.FlipX]);
        settings.gore.value = false;
        expect(fx.props.puddle(victim).sprite).not.toBe(bones[0].sprite);
    });

    test('who swims goes under and leaves nothing but rings', () => {
        const scene = createGore(8, LAKE);
        for (let i = 0; i < 6; i++) {
            scene.kill(createSoldier(4, 4, { zone: ZoneType.Water, infDeathType: InfDeathType.None }));
            scene.run(0.3);
        }
        scene.run(14);
        expect(scene.count()).toMatchObject({ dying: 0, corpses: 0, stains: 0 });
        expect(scene.spills).toHaveLength(0);
    });
});
