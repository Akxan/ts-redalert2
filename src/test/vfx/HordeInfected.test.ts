import { describe, expect, test } from 'bun:test';
import { packSickness } from '@/engine/view3d/model/sicknessShader';
import { classifyBlast } from '@/engine/vfx/combat/blastClass';
import { classifyWeapon } from '@/engine/vfx/combat/weaponClass';
import { bodyOf } from '@/engine/vfx/gore/doll/bodyOf';
import { unarmoured } from '@/engine/vfx/horde/armour';
import { HordeModule } from '@/engine/vfx/horde/HordeModule';
import { Infected } from '@/engine/vfx/horde/Infected';
import { infectionOf } from '@/engine/vfx/horde/infection';
import { HordeSignal, HordeSignalEvent } from '@/game/horde/hordeSignals';
import { HORDE_WARHEADS } from '@/game/horde/kinds';
import { createWeapon, loadRules } from './combatFixture';
import { createGore, createSoldier } from './goreFixture';

function setup() {
    const gore = createGore(12), infected = new Infected(gore.ctx, () => true);
    const play = (seconds: number) => {
        for (let i = Math.round(seconds * 30); i > 0; i--) {
            infected.update(1 / 30);
        }
    };
    return { ...gore, infected, play };
}
/** A body that only remembers what is done to it. */
function lay(unit: object) {
    const body = { isGone: false, x: 5 * 256, z: 5 * 256, shares: [] as number[], jerks: 0, infect: (share: number) => body.shares.push(share), jerk: (way: number) => { body.jerks += +(way !== 0); } };
    bodyOf.set(unit, body as any);
    return body;
}

describe('whoever was bitten', () => {
    test('shows more of it with every bite, and loses it when he is healed', () => {
        const { infected, play } = setup(), man = createSoldier(5, 5, { healthTrait: { health: 80 } });
        infected.bite(man, 80);
        play(3);
        const first = infectionOf(man);
        expect(first).toBeGreaterThan(0.1);
        for (let i = 0; i < 8; i++) {
            infected.bite(man, 60);
        }
        play(5);
        expect(infectionOf(man)).toBeGreaterThan(first);
        // Only the dead turn, however often somebody was bitten.
        expect(infectionOf(man)).toBeLessThan(0.75);
        man.healthTrait.health = 100;
        play(12);
        expect(infectionOf(man)).toBe(0);
        expect(infected.count).toBe(0);
    });

    test('loses dark drops as he goes', () => {
        const { infected, play, ctx } = setup(), man = createSoldier(5, 5, { healthTrait: { health: 40 } }), wounds: any[] = [];
        ctx.signals.wound.on((wound) => wounds.push(wound));
        infected.bite(man, 40);
        play(8);
        expect(wounds.length).toBeGreaterThan(1);
        expect(wounds.every(({ isRotten, kind }) => isRotten && kind === 'drip')).toBe(true);
    });

    test('is not carried on when he is gone', () => {
        const { infected, play } = setup(), man = createSoldier(5, 5, { healthTrait: { health: 40 }, isDestroyed: true });
        infected.bite(man, 40);
        play(0.1);
        expect(infected.count).toBe(0);
    });
});

describe('whoever will get up again', () => {
    test('turns within his time, twitches more and more and lies in black blood', () => {
        const { infected, play, ctx } = setup(), man = createSoldier(5, 5), body = lay(man), spots: number[] = [], spill = ctx.terrain.spill.bind(ctx.terrain);
        ctx.terrain.spill = (fluid: any, x: number, z: number, ...rest: any[]) => {
            spots.push(Math.hypot(x - body.x, z - body.z));
            return (spill as any)(fluid, x, z, ...rest);
        };
        infected.turn(man, 5 * 256, 0, 5 * 256, 6, false);
        // One of them may be lucky, four are not.
        const others = [7, 8, 9].map((rx) => { const other = createSoldier(rx, 5), lies = lay(other); infected.turn(other, rx * 256, 0, 5 * 256, 6, true); return lies; });
        const count = () => others.reduce((sum, { jerks }) => sum + jerks, body.jerks);
        play(2);
        const atFirst = count();
        play(1);
        const half = body.shares[body.shares.length - 1], near = Math.max(...spots);
        expect(half).toBeCloseTo(0.5, 1);
        play(1);
        const before = count();
        play(2);
        expect(body.shares[body.shares.length - 1]).toBeCloseTo(1, 1);
        expect(count() - before).toBeGreaterThan(atFirst);
        expect(Math.max(...spots)).toBeGreaterThan(near);
        play(2);
        expect(infected.count).toBe(0);
    });

    test('takes his body along, wherever a blow has thrown it', () => {
        const gore = createGore(12), { kill, run, ctx } = gore, man = createSoldier(5, 5);
        kill(man);
        run(6);
        expect(gore.corpses).toHaveLength(1);
        const call: any = { x: 5 * 256, z: 5 * 256, isRisen: false };
        ctx.signals.wake.emit(call);
        expect(gore.corpses).toHaveLength(0);
        expect(Math.hypot(call.body.x - call.x, call.body.z - call.z)).toBeLessThan(400);
    });

    test('gets up even while he is still falling', () => {
        const gore = createGore(12), { kill, run, ctx } = gore, man = createSoldier(5, 5);
        kill(man);
        run(0.2);
        const call: any = { x: 5 * 256, z: 5 * 256, isRisen: false };
        ctx.signals.wake.emit(call);
        expect(call.body).toBeDefined();
        run(6);
        expect(gore.corpses).toHaveLength(0);
    });
});

describe('the picture of an infection', () => {
    const figure = (changes: object) => ({ taint: 0, isWithering: false, isPlant: false, isBone: false, isTurning: false, ...changes }) as any;
    test('has a code that nothing else has', () => {
        const turning = packSickness(figure({ isTurning: true }));
        for (let taint = 0; taint <= 1; taint += 0.05) {
            for (const kind of [{}, { isWithering: true }, { isPlant: true }, { isBone: true }]) {
                expect(packSickness(figure({ taint, ...kind }))).not.toBe(turning);
            }
        }
    });
});

describe('weapons of the dead', () => {
    const rules = loadRules();
    test('are teeth, fists and acid: nothing of them fires or explodes', () => {
        const { rules: own, projectileRules, warhead } = createWeapon(rules, '120mmx');
        for (const name of HORDE_WARHEADS) {
            const theirs = Object.create(warhead.rules, { name: { value: name } });
            expect(classifyBlast(theirs, 200)).toBeUndefined();
            expect(classifyWeapon({ rules: own, projectileRules, warhead: { ...warhead, rules: theirs } } as any)).toBeUndefined();
        }
    });
});

describe('helmet and vest of a dead soldier', () => {
    test('are gone from his model once they are broken, whoever saw it', () => {
        const { ctx } = createGore(12), horde = new HordeModule(), listeners: [unknown, (event: any) => void][] = [], unit = createSoldier(5, 5, { name: 'ZSOLA' });
        horde.init(ctx);
        horde.connect({ on: (type: unknown, listener: (event: any) => void) => listeners.push([type, listener]), isRevealed: () => false, renderableManager: { getRenderableByGameObject: () => undefined } } as any);
        const event = new HordeSignalEvent(HordeSignal.VestBroken, unit, { rx: 5, ry: 5 } as any, {});
        expect(unarmoured.has(unit)).toBe(false);
        listeners.forEach(([type, listen]) => type === event.type && listen(event));
        expect(unarmoured.has(unit)).toBe(true);
    });
});
