import { describe, expect, test } from 'bun:test';
import { Reaction, type RunningReaction } from '@/engine/vfx/hits/HitState';
import { getMovement, type Movement } from '@/engine/vfx/hits/body/movement';
import { FallStage, getFall, getLimp, getPosture, getSeconds, type Bearing } from '@/engine/vfx/hits/body/posture';
import { getModel, hasPeople } from './dollFixture';

/** He looks to -x. */
const STANDING: Bearing = { isBusy: false, isAnimal: false, direction: 90 };
const DOG: Bearing = { ...STANDING, isAnimal: true };
const KINDS = [Reaction.Duck, Reaction.Flinch, Reaction.Cower, Reaction.Retch, Reaction.Stagger, Reaction.Twitch, Reaction.Burn, Reaction.Fall];
/** @param dirX Way that he is pushed: 1 = by somebody in front of him, -1 = from behind */
const react = (kind: Reaction, { bearing = STANDING, dirX = 1, force = 0.7, seed = 7 } = {}): RunningReaction =>
    ({ kind, force, dirX, dirZ: 0, seconds: getSeconds(kind, force, bearing), born: 0, seed });
/** What the body does at so many moments between the hit and the end of it. */
const play = (reaction: RunningReaction, bearing = STANDING, steps = 200) => Array.from({ length: steps }, (_, i) => {
    const now = (i / steps) * reaction.seconds;
    return getMovement(getPosture(reaction, now, bearing), reaction, now, bearing);
});
const list = (movements: readonly (Movement | undefined)[]) => {
    const names = movements.map((movement) => movement?.clip);
    return names.filter((name, i) => name !== names[i - 1]);
};

describe('the body of somebody who is hit', () => {
    test.skipIf(!hasPeople)('only does what its model can do', () => {
        for (const [bearing, model] of [[STANDING, getModel('GI')], [{ ...STANDING, isBusy: true }, getModel('GI')], [DOG, getModel('DOG')]] as const) {
            for (const kind of KINDS) {
                for (const seed of [6, 7, 8]) {
                    for (const movement of play(react(kind, { bearing, seed }), bearing)) {
                        if (movement?.clip) {
                            expect(model.clip(movement.clip)).toBeDefined();
                        }
                        expect(movement?.share ?? 0).toBeWithin(0, 1.0001);
                    }
                }
            }
        }
    });

    test('is thrown on its back from the front and head first from behind, gets up and walks back', () => {
        const falls = [1, -1].map((dirX) => play(react(Reaction.Fall, { dirX })));
        expect(falls.map(list)).toEqual([['Die2', 'Up', 'Walk'], ['Die2_2', 'Up', 'Walk']]);
        // He keeps looking to where he looked, and goes back the way he came.
        for (const [fall, back] of [[falls[0], 90], [falls[1], 270]] as const) {
            expect(Math.cos(((fall[0]!.heading! - 90) * Math.PI) / 180)).toBeCloseTo(1);
            expect(Math.cos(((fall.at(-1)!.heading! - back) * Math.PI) / 180)).toBeCloseTo(1);
        }
    });

    test('touches the ground when the flight is over and does not move on before it gets up', () => {
        const reaction = react(Reaction.Fall), fall = play(reaction, STANDING, 400);
        const stages = fall.map((_, i) => getFall(reaction, (i / 400) * reaction.seconds, STANDING).stage);
        const shares = fall.map((movement) => movement!.share!), landing = stages.indexOf(FallStage.Lying), rising = stages.indexOf(FallStage.Rising);
        expect(shares.slice(0, landing).every((share, i) => !i || share >= shares[i - 1])).toBe(true);
        expect(shares[landing]).toBeWithin(0.55, 0.65);
        expect(shares[rising - 1]).toBe(1);
        expect(stages).toEqual([...stages].sort());
    });

    test('steps back from a push and forward if it came from behind, then returns', () => {
        const [back, forward] = [1, -1].map((dirX) => play(react(Reaction.Stagger, { dirX })).filter((movement) => movement!.clip === 'Walk').map((movement) => movement!.share!));
        const grows = (shares: number[], i: number) => shares[i + 1] > shares[i];
        expect([grows(back, 0), grows(back, back.length - 5)]).toEqual([false, true]);
        expect([grows(forward, 0), grows(forward, forward.length - 5)]).toEqual([true, false]);
    });

    test('runs about in flames, rolls on the ground once there and back, and is on its feet at the end', () => {
        const burning = play(react(Reaction.Burn)), rolls = burning.map((movement) => movement!.roll ?? 0);
        expect(list(burning)).toEqual(['Panic', 'Prone', 'Up']);
        expect(Math.max(...rolls.map(Math.abs))).toBeWithin(6, 6.3);
        const lying = rolls.filter((_, i) => burning[i]!.clip === 'Prone');
        expect([lying[0], lying.at(-1)!].every((roll) => Math.abs(roll) < 0.2)).toBe(true);
        expect(burning.at(-1)!.share).toBeGreaterThan(0.9);
    });

    test('takes cover and gets up again, whoever has to go on crawls', () => {
        expect(list(play(react(Reaction.Cower)))).toEqual(['Down', 'Prone', 'Up']);
        const busy = { ...STANDING, isBusy: true };
        expect(list(play(react(Reaction.Duck, { bearing: busy }), busy))).toEqual(['Crawl']);
    });

    test('flinches in more than one way and is upright again', () => {
        const flinches = [6, 7, 8].map((seed) => play(react(Reaction.Flinch, { seed })));
        expect(new Set(flinches.flatMap(list)).size).toBe(3);
        for (const flinch of flinches) {
            expect(Math.max(...flinch.map((movement) => movement!.share!))).toBeLessThan(0.4);
            expect(flinch.at(-1)!.share).toBeLessThan(0.02);
        }
    });

    test('of a dog never lies down for cover, it only turns away', () => {
        for (const kind of [Reaction.Duck, Reaction.Cower, Reaction.Flinch]) {
            expect(list(play(react(kind, { bearing: DOG }), DOG))).toEqual([undefined]);
        }
        expect(list(play(react(Reaction.Fall, { bearing: DOG }), DOG))).toEqual(['Die2', 'Die1', 'Walk']);
    });

    test('goes down on one knee now and then if it is badly hurt', () => {
        const moments = Array.from({ length: 60 }, (_, i) => i / 10);
        const kneeling = moments.map((time) => getLimp(20, time, 0, false, false)).map((posture) => posture && getMovement(posture, undefined, 0, STANDING));
        expect(kneeling.filter((movement) => movement?.clip === 'Down').length).toBeWithin(20, 60);
        // Every other step gives way, but the match says that he walks.
        expect(moments.map((time) => getLimp(20, time, 0, true, false)).some((posture) => posture && getMovement(posture, undefined, 0, STANDING))).toBe(false);
    });
});
