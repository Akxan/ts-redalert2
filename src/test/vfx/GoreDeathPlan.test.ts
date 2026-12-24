import { describe, expect, test } from 'bun:test';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { Place, planDeath, Remains, type Circumstances } from '@/engine/vfx/gore/deathPlan';
import { Limb, LIMBS } from '@/engine/vfx/gore/figureCutter';

const CAUSES = [0, 1, 2, 3, 4, 5, 6, 7] as InfDeathType[];
const PLACES = [Place.Ground, Place.Shore, Place.Water, Place.Air, Place.Inside];

function plan(changes: Partial<Circumstances> = {}, gore = true) {
    return planDeath({
        cause: InfDeathType.Gunfire, way: DeathType.Normal, place: Place.Ground, human: true, machine: false, crashed: false, ...changes,
    }, gore);
}

describe('planDeath', () => {
    test('a bullet leaves the body in one piece', () => {
        const { limbs, remains, blood, hot } = plan()!;
        expect({ limbs, remains, blood, hot }).toEqual({ limbs: [], remains: Remains.Kept, blood: 1, hot: false });
    });

    test('an explosion tears off an arm and a leg, a strong one leaves nothing but parts', () => {
        const weak = plan({ cause: InfDeathType.Explode })!;
        expect([...weak.limbs].sort()).toEqual([Limb.RightArm, Limb.LeftLeg]);
        expect(weak.remains).toBe(Remains.Kept);
        const strong = plan({ cause: InfDeathType.ExplodeAlt })!;
        expect(new Set(strong.limbs).size).toBe(LIMBS);
        expect(strong.remains).toBe(Remains.None);
        expect(strong.force).toBeGreaterThan(weak.force);
        expect(weak.hot && strong.hot).toBe(true);
    });

    test('fire, electricity and radiation spill no blood but leave marks of their own', () => {
        const fire = plan({ cause: InfDeathType.Fire })!;
        const shock = plan({ cause: InfDeathType.Electro })!;
        const nuke = plan({ cause: InfDeathType.Nuke })!;
        for (const { blood, limbs, drops, gibs } of [fire, shock, nuke]) {
            expect([blood, limbs.length, drops, gibs]).toEqual([0, 0, 0, 0]);
        }
        expect([fire.remains, shock.remains, nuke.remains]).toEqual([Remains.Burnt, Remains.Burnt, Remains.Melted]);
        expect([fire.flames > 0, shock.sparks > 0, nuke.fumes > 0]).toEqual([true, true, true]);
    });

    test('a vehicle flattens everybody and tears off the limbs, whatever its weapon would have done', () => {
        for (const cause of CAUSES) {
            const { remains, height, limbs, fall, gibs } = plan({ way: DeathType.Crush, cause })!;
            expect(remains).toBe(Remains.Crushed);
            expect([limbs.length, fall]).toEqual([4, 0]);
            expect(gibs).toBeGreaterThan(5);
            expect(height).toBeLessThan(20);
        }
    });

    test('who is erased from time leaves nothing at all', () => {
        for (const place of PLACES) {
            expect(plan({ way: DeathType.Temporal, place })).toBeUndefined();
            expect(plan({ way: DeathType.None, place })).toBeUndefined();
        }
    });

    test('fills in where the match shows nothing: beaches, water, parachutes, transports', () => {
        expect(plan({ place: Place.Shore })!.remains).toBe(Remains.Toppled);
        expect(plan({ place: Place.Shore, cause: InfDeathType.Fire })!.remains).toBe(Remains.Burnt);
        expect(plan({ place: Place.Water })!.remains).toBe(Remains.Thrown);
        expect(plan({ place: Place.Air })!.remains).toBe(Remains.Thrown);
        expect(plan({ place: Place.Air, cause: InfDeathType.ExplodeAlt })!.remains).toBe(Remains.None);
        for (const cause of CAUSES) {
            expect(plan({ place: Place.Inside, cause })!.remains).toBe(Remains.Thrown);
        }
    });

    test('nobody burns in water, and who drowns does not bleed', () => {
        for (const cause of CAUSES) {
            expect(plan({ place: Place.Water, cause })!.flames).toBe(0);
        }
        expect(plan({ place: Place.Water, cause: InfDeathType.None })!.blood).toBe(0);
        expect(plan({ place: Place.Water })!.blood).toBe(1);
    });

    test('animals keep their body and lose one leg at most', () => {
        for (const cause of [InfDeathType.Gunfire, InfDeathType.Explode, InfDeathType.ExplodeAlt, InfDeathType.HeadExplode]) {
            const { remains, limbs } = plan({ human: false, cause })!;
            expect(remains).toBe(Remains.Kept);
            expect(limbs.length).toBeLessThan(2);
        }
        expect(plan({ human: false, place: Place.Shore })!.remains).toBe(Remains.Toppled);
        expect(plan({ human: false, cause: InfDeathType.Fire })!.remains).toBe(Remains.Burnt);
    });

    test('machines give sparks instead of blood', () => {
        for (const cause of CAUSES) {
            const { blood, drops, gibs, limbs, sparks } = plan({ machine: true, cause })!;
            expect([blood, drops, gibs, limbs.length, sparks > 0]).toEqual([0, 0, 0, 0, true]);
        }
    });

    test('without gore only a fall and lost gear are left', () => {
        for (const cause of CAUSES) {
            for (const place of PLACES) {
                for (const way of [DeathType.Normal, DeathType.Crush]) {
                    const { force, fall, gear, height, ...rest } = plan({ cause, place, way }, false)!;
                    expect([force > 0, fall >= 0, gear >= 0, height > 0]).toEqual([true, true, true, true]);
                    expect(rest).toEqual({
                        limbs: [], gibs: 0, drops: 0, blood: 0, bleeding: 0, remains: Remains.None, hot: false, flames: 0, sparks: 0, fumes: 0,
                    });
                }
            }
        }
        expect(plan({ way: DeathType.Temporal }, false)).toBeUndefined();
    });
});
