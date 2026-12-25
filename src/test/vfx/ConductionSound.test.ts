import { afterEach, describe, expect, test } from 'bun:test';
import { getFlicker, STEP_SECONDS } from '@/engine/vfx/core/currentPace';
import { SINGLES } from '@/engine/vfx/sound/library';
import { Liquid } from '@/game/event/ConductionEvent';
import { EventType } from '@/game/event/EventType';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createSoundScene, type SceneOptions, type Started } from './soundFixture';

const PATIENT = 60_000;
const CENTER: [number, number] = [12, 12];
let scene: ReturnType<typeof createSoundScene> | undefined;
afterEach(() => {
    scene?.dispose();
    scene = undefined;
});
/** Some seconds after a coil came into the view, everything is loaded. */
async function open(options?: SceneOptions) {
    scene?.dispose();
    scene = createSoundScene(options);
    const { ctx, objects, stand, run, audio } = scene;
    objects.push(stand(CENTER, { armedTrait: { getWeapons: () => [{ rules: { isElectricBolt: true } }] } }));
    ctx.weather.wetness = 1;
    await run(3, 10);
    return { ...scene, loaded: () => [...audio.loaded].filter((file) => file.startsWith('volt/')).sort() };
}
const names = (sounds: readonly Started[]) => [...new Set(sounds.map(({ name }) => name))].sort();
const PUDDLES = (rx: number, ry: number) => (rx * 7 + ry * 3) % 4 ? Liquid.Wet : undefined;

describe('current in open water', () => {
    test('is loaded as soon as somebody could need it, and starts nothing by itself', async () => {
        const { heard, loaded } = await open();
        expect(heard()).toHaveLength(0);
        expect(loaded()).toContain('volt/voltPlunge');
        expect(loaded()).toContain('volt/voltRun');
        expect(loaded()).toContain('volt/voltSnap');
        // Only lightning needs that one.
        expect(loaded()).not.toContain('volt/voltStroke');
    }, PATIENT);

    test('goes in with a blow, runs outwards, hums, steams, ticks and drips', async () => {
        const { shoot, run, heard } = await open();
        shoot(CENTER);
        await run(2.5);
        expect(names(heard())).toEqual(['voltDash', 'voltDrip', 'voltHum', 'voltPlunge', 'voltRun', 'voltSteam', 'voltTick']);
        const { length } = heard();
        expect(length).toBeGreaterThan(7);
        expect(length).toBeLessThan(14);
    }, PATIENT);

    test('is heard at a place in the moment in which it gets there', async () => {
        for (const fps of [60, 20]) {
            const { shoot, run, heard, audio } = await open({ fps });
            const hit = audio.currentTime;
            shoot(CENTER);
            await run(2);
            const at = (name: string) => heard().filter((sound) => sound.name === name).map((sound) => sound.at - hit);
            expect(at('voltPlunge')[0]).toBeCloseTo(1 / fps, 3);
            expect(at('voltRun')[0]).toBeCloseTo(Math.max(1 / fps, STEP_SECONDS), 3);
            expect(at('voltHum')[0]).toBeCloseTo(Math.max(1 / fps, STEP_SECONDS), 3);
            for (const arrival of at('voltDash')) {
                // The rim of a current in open water is three or four steps away. Two at once may push each other by some milliseconds.
                expect(Math.min(Math.abs(arrival - 3 * STEP_SECONDS), Math.abs(arrival - 4 * STEP_SECONDS))).toBeLessThan(0.05);
                expect(arrival).toBeGreaterThan(3 * STEP_SECONDS - 0.001);
            }
            for (const tick of at('voltTick')) {
                expect(tick).toBeGreaterThan(3 * STEP_SECONDS + getFlicker(200) - 0.001);
                expect(tick).toBeLessThan(4 * STEP_SECONDS + getFlicker(200) + 0.3);
            }
        }
    }, PATIENT);

    test('wanders with the arc that it follows', async () => {
        const { shoot, run, heard } = await open();
        shoot(CENTER);
        await run(0.5);
        const run_ = heard().find(({ name }) => name === 'voltRun')!;
        expect(Math.abs(run_.pan)).toBeLessThan(0.05);
        expect(run_.panTo).toBeDefined();
        expect(run_.panAt! - run_.at).toBeLessThan(5 * STEP_SECONDS);
    }, PATIENT);

    test('follows the speed of the match', async () => {
        const { shoot, run, heard, audio, speed, system } = await open();
        speed.value = 1;
        await run(0.1);
        const pace = system.frame.realDt / system.frame.dt, hit = audio.currentTime;
        expect(pace).toBeGreaterThan(1.2);
        shoot(CENTER);
        await run(3);
        const tick = heard().find(({ name }) => name === 'voltTick')!.at - hit;
        expect(tick).toBeGreaterThan(pace * (3 * STEP_SECONDS + getFlicker(200)) - 0.01);
        expect(tick).toBeLessThan(pace * (4 * STEP_SECONDS + getFlicker(200) + 0.3));
    }, PATIENT);

    test('is louder for a stronger shot, softer far away and small in a pond', async () => {
        const loudness = async (power: number, cell: [number, number] = CENTER, options?: SceneOptions) => {
            const { shoot, run, heard } = await open(options);
            shoot(cell, { power });
            await run(0.2);
            const { name, volume, take } = heard()[0];
            const [, , , level] = (SINGLES as any)[name][take];
            return { name, decibels: 20 * Math.log10(volume) + level };
        };
        const coil = await loudness(200), charged = await loudness(300), far = await loudness(200, [16, 8]);
        expect(coil.name).toBe('voltPlunge');
        // Every sound differs by up to 1.4 dB from the last one of its kind.
        expect(coil.decibels).toBeGreaterThan(-20);
        expect(coil.decibels).toBeLessThan(-16);
        expect(charged.decibels).toBeGreaterThan(coil.decibels - 1.4);
        expect(far.decibels).toBeLessThan(coil.decibels);
        const trooper = await loudness(50);
        expect(trooper.name).toBe('voltDip');
        expect(trooper.decibels).toBeLessThan(coil.decibels - 1);
        const pond = await loudness(200, CENTER, { liquid: (rx, ry) => Math.hypot(rx - 12, ry - 12) < 1.1 ? Liquid.Water : undefined });
        expect(pond.name).toBe('voltDip');
    }, PATIENT);

    test('sizzles around the hull of a ship and snaps at a body', async () => {
        const { shoot, stand, run, heard, audio } = await open();
        const hit = audio.currentTime;
        shoot(CENTER, { hurt: [{ cell: [13, 12], obj: stand([13, 12]) }, { cell: [12, 14], obj: stand([12, 14], { isInfantry: () => true, isVehicle: () => false }) }] });
        await run(1);
        const hull = heard().filter(({ name }) => name === 'voltHull');
        expect(hull).toHaveLength(1);
        expect(hull[0].at - hit).toBeCloseTo(STEP_SECONDS, 2);
        expect(heard().some(({ name, at }) => name === 'voltDash' && Math.abs(at - hit - 2 * STEP_SECONDS) < 0.03)).toBeTrue();
    }, PATIENT);
});

describe('current on wet ground', () => {
    test('snaps, hops from puddle to puddle and is lighter', async () => {
        const { shoot, run, heard } = await open({ liquid: PUDDLES });
        shoot([13, 12]);
        await run(2);
        expect(names(heard())).toEqual(['voltHop', 'voltPatter', 'voltSizzle', 'voltSnap', 'voltTick']);
    }, PATIENT);

    test('only makes a snap where a single puddle is', async () => {
        const { shoot, run, heard } = await open({ liquid: (rx, ry) => rx === 12 && ry === 12 ? Liquid.Wet : undefined });
        shoot(CENTER);
        await run(2);
        expect(names(heard())).toEqual(['voltPatter', 'voltSizzle', 'voltSnap']);
    }, PATIENT);
});

describe('lightning', () => {
    test('throws up the whole lake', async () => {
        const { shoot, send, run, heard, loaded } = await open();
        send(EventType.LightningStormManifest, {});
        await run(0.2);
        expect(loaded()).toContain('volt/voltStroke');
        shoot(CENTER, { power: 250, isLightning: true });
        await run(1.5);
        expect(names(heard())).toEqual(['voltDash', 'voltHum', 'voltRun', 'voltStroke', 'voltTick']);
    }, PATIENT);

    test('of a whole storm stays within the voices', async () => {
        const { shoot, run, heard, count } = await open();
        let most = 0;
        for (let i = 0; i < 36; i++) {
            shoot([10 + (i * 5) % 7, 9 + (i * 3) % 8], { power: 250, isLightning: true });
            await run(0.33, 30);
            most = Math.max(most, count());
        }
        expect(most).toBeLessThanOrEqual(18);
        const strokes = heard().filter(({ name }) => name === 'voltStroke');
        expect(strokes.length).toBeGreaterThan(8);
        strokes.slice(1).forEach(({ at }, i) => expect(at - strokes[i].at).toBeGreaterThan(0.75));
    }, PATIENT);
});

describe('many shots', () => {
    test('of ten coils at once stay few voices, and no recording comes twice in a row', async () => {
        for (const [tier, limit] of [[EffectsQuality.Minimal, 4], [EffectsQuality.High, 16]] as const) {
            const { shoot, run, heard, count } = await open({ tier });
            const last = new Map<string, number>();
            let most = 0, seen = 0;
            for (let round = 0; round < 5; round++) {
                for (let coil = 0; coil < 10; coil++) {
                    shoot([8 + coil % 5 * 2, 9 + Math.floor(coil / 5) * 5]);
                }
                for (let i = 0; i < 40; i++) {
                    await run(1 / 20, 20);
                    most = Math.max(most, count());
                }
            }
            expect(most).toBeGreaterThan(2);
            expect(most).toBeLessThanOrEqual(limit);
            for (const { name, take } of heard()) {
                expect(take).not.toBe(last.get(name));
                last.set(name, take);
                seen++;
            }
            // Even the weakest device hears the blow and the crackle of every round.
            expect(seen).toBeGreaterThanOrEqual(10);
        }
    }, PATIENT);
});

describe('what the player must not hear', () => {
    test('nothing comes from the shroud, not even the arrival at a ship under it', async () => {
        const { shoot, stand, run, heard } = await open({ isRevealed: () => false });
        shoot(CENTER, { hurt: [{ cell: [13, 12], obj: stand([13, 12]) }] });
        await run(2);
        expect(heard()).toHaveLength(0);
    }, PATIENT);

    test('at its edge only the revealed side is heard', async () => {
        const { shoot, stand, run, heard } = await open({ isRevealed: (rx) => rx <= 12 });
        shoot(CENTER, { hurt: [{ cell: [14, 12], obj: stand([14, 12]) }] });
        await run(2);
        expect(names(heard())).toContain('voltPlunge');
        expect(names(heard())).not.toContain('voltHull');
    }, PATIENT);

    test('but the own shot and the own ship', async () => {
        const { shoot, stand, run, heard, player } = await open({ isRevealed: () => false });
        shoot(CENTER, { owner: player, hurt: [{ cell: [13, 12], obj: stand([13, 12], { owner: player }) }, { cell: [11, 12], obj: stand([11, 12]) }] });
        await run(2);
        expect(heard().map(({ name }) => name).sort()).toEqual(['voltHull', 'voltPlunge']);
    }, PATIENT);

    test('nothing goes on while the match is paused, the rest comes afterwards', async () => {
        const { shoot, run, heard, speed } = await open();
        shoot(CENTER);
        await run(0.1);
        const before = heard().length;
        speed.value = 0;
        await run(2);
        expect(heard()).toHaveLength(before);
        speed.value = 2;
        await run(1.5);
        expect(names(heard().slice(before))).toContain('voltTick');
    }, PATIENT);

    test('nothing piles up without audio or in a hidden tab, and all ends with the match', async () => {
        const { shoot, run, heard, audio, skip, system } = await open();
        audio.state = 'suspended';
        shoot(CENTER);
        await run(0.1);
        audio.state = 'running';
        await run(1.5);
        expect(heard()).toHaveLength(0);
        shoot(CENTER);
        skip(5000);
        await run(1.5);
        expect(heard()).toHaveLength(0);
        shoot(CENTER);
        await run(0.3);
        const before = heard().length;
        expect(before).toBeGreaterThan(3);
        system.dispose();
        expect(heard().filter(({ stoppedAt, at, seconds, rate }) => stoppedAt === undefined && at + seconds / rate > audio.currentTime)).toHaveLength(0);
        shoot(CENTER);
        await run(1);
        expect(heard()).toHaveLength(before);
    }, PATIENT);

    test('a place that is no number stays silent', async () => {
        const { shoot, run, heard } = await open();
        shoot([NaN, 12]);
        await run(0.5);
        expect(heard()).toHaveLength(0);
    }, PATIENT);
});

describe('a coil at rest', () => {
    test('is heard when it is seen to spit a spark', async () => {
        const { ctx, run, heard } = await open();
        ctx.signals.sputter.emit({ x: 12 * 256, y: 0, z: 12 * 256, size: 1 });
        await run(1);
        ctx.signals.sputter.emit({ x: 12 * 256, y: 0, z: 12 * 256, size: 0.6 });
        await run(1);
        const [coil, tank, ...others] = heard();
        expect(others).toHaveLength(0);
        expect([coil.name, tank.name]).toEqual(['voltCoil', 'voltCoil']);
        expect(coil.take).not.toBe(tank.take);
    }, PATIENT);
});
