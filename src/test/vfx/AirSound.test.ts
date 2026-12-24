import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { HitMaterial } from '@/engine/vfx/combat/ImpactFx';
import type { Blast } from '@/engine/vfx/core/VfxSignals';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { SOUND_SPEED } from '@/engine/vfx/sound/air/Ear';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { WeatherMode } from '@/performance/quality/VisualQuality';
import { createSounds, createWind, type Heard, type Scenery } from './soundFixture';

const errors = spyOn(console, 'error');
const open: { close(): void }[] = [];
afterEach(() => {
    open.splice(0).forEach((match) => match.close());
    expect(errors).toHaveBeenCalledTimes(0);
});
function create(scenery?: Scenery) {
    const match = createSounds(scenery);
    open.push(match);
    return match;
}
type Match = ReturnType<typeof create>;
const MIDDLE = 32 * 256;
/** Something that stands on the map. */
const thing = (name: string, x: number, z: number, more: object = {}) => ({
    name, isSpawned: true, isDestroyed: false, position: { worldPosition: { x, y: 0, z } }, rules: {}, art: { height: 2 },
    isTerrain: () => /TREE/.test(name), isBuilding: () => !/TREE/.test(name), isOverlay: () => false, ...more,
});
/** Air below the blades of a transport helicopter. To be told in every frame. */
const hover = ({ ctx }: Match, height: number, x = MIDDLE, z = MIDDLE, key: object = ctx) => () =>
    ctx.air.wash(key, { x, y: height, z, floor: 0, radius: 172, power: 1, speed: 650 });
const names = (sounds: Heard[]) => sounds.map(({ name }) => name);
const find = (sounds: Heard[], name: string) => sounds.find((sound) => sound.name === name);
/** Loudest moment of a loop that plays now, 0 if it does not. */
const loudness = ({ heard }: Match, name: string) => Math.max(0, ...heard.filter((sound) => sound.name === name && sound.isLoop && !sound.isOver).map((sound) => sound.volume()));

describe('The ground below a rotor', () => {
    const WATER = { terrainType: TerrainType.Water }, ROAD = { terrainType: TerrainType.Pavement }, BEACH = { terrainType: TerrainType.Shore };
    test.each([['rushGrass', {}, 'grass'], ['rushWater', WATER, 'water'], ['rushGrit', ROAD, 'a road'], ['rushSand', BEACH, 'a beach']] as const)(
        '%s answers and comes to rest again', async (name, tile) => {
            const match = create({ spec: () => tile }), { run, loops } = match;
            await run(4);
            expect(loops().filter((loop) => loop.startsWith('rush'))).toEqual([]);
            await run(2.5, hover(match, 220));
            expect(loops().filter((loop) => loop.startsWith('rush'))).toEqual([name]);
            const loud = loudness(match, name);
            await run(1);
            expect(loudness(match, name)).toBeLessThan(0.2 * loud);
            await run(2.5);
            expect(loops()).not.toContain(name);
        });
    test('is quieter the higher it flies, and is not heard from high above', async () => {
        const match = create(), { run } = match, heights = [220, 700, 1200, 2400], loud: number[] = [];
        await run(4);
        for (const height of heights) {
            await run(3, hover(match, height));
            loud.push(loudness(match, 'rushGrass'));
        }
        expect(loud[0]).toBeGreaterThan(0);
        expect(loud[1]).toBeLessThan(1.3 * loud[0]);
        expect(loud[2]).toBeLessThan(loud[1]);
        expect(loud[3]).toBeLessThan(0.1 * loud[0]);
    });
    test('answers from the side where it is', async () => {
        const match = create(), { run, heard } = match;
        await run(4);
        await run(3, hover(match, 220, MIDDLE + 600, MIDDLE - 600));
        const right = find(heard, 'rushGrass')!.pan();
        await run(3);
        await run(3, hover(match, 220, MIDDLE - 600, MIDDLE + 600));
        const left = heard.filter(({ name, isOver }) => name === 'rushGrass' && !isOver).pop()!.pan();
        expect(Math.abs(right - left)).toBeGreaterThan(0.3);
    });
    test('grit rattles against a tank below it, on a road and not on a meadow', async () => {
        const listen = async (tile: object) => {
            const match = create({ spec: () => tile, vehicles: [thing('MTNK', MIDDLE + 150, MIDDLE)] });
            await match.run(4);
            await match.run(20, hover(match, 220));
            return names(match.heard).filter((name) => name === 'gritOnSheet').length;
        };
        expect(await listen(ROAD)).toBeGreaterThan(2);
        expect(await listen({})).toBe(0);
    });
    test('its blades run down when it has landed, but not when it flies away or is shot down', async () => {
        const machine: any = thing('SHAD', MIDDLE, MIDDLE), match = create({ vehicles: [machine] }), { run, news } = match;
        await run(4);
        await run(2, hover(match, 160));
        news();
        await run(3);
        expect(names(news()).filter((name) => name === 'rotorStops')).toHaveLength(1);
        await run(2, hover(match, 700));
        news();
        await run(3);
        expect(names(news())).not.toContain('rotorStops');
        await run(2, hover(match, 160));
        machine.isDestroyed = true;
        news();
        await run(3);
        expect(names(news())).not.toContain('rotorStops');
    });
});

describe('What lives there', () => {
    test('birds fall silent below a rotor and sing again when it has gone', async () => {
        const trees = Array.from({ length: 40 }, (_, i) => thing('TREE01', (24 + (i * 7) % 17 + 0.5) * 256, (24 + (i * 5) % 16 + 0.5) * 256));
        const match = create({ objects: trees }), { run, place } = match;
        trees.forEach((tree) => place(tree as any, [[Math.floor(tree.position.worldPosition.x / 256), Math.floor(tree.position.worldPosition.z / 256)]], true));
        await run(12);
        const song = loudness(match, 'birdsDay');
        expect(song).toBeGreaterThan(0);
        await run(4, hover(match, 220));
        expect(loudness(match, 'birdsDay')).toBeLessThan(0.2 * song);
        await run(20);
        expect(loudness(match, 'birdsDay')).toBeGreaterThan(0.5 * song);
    });
});

describe('The front of an explosion', () => {
    const shell = (x: number, more: Partial<Blast> & { material?: HitMaterial } = {}) => ({ x, y: 10, z: MIDDLE, power: 1, kind: 'shell' as const, ...more });
    test('arrives with the speed of sound, later and duller from afar', async () => {
        const { ctx, run, news, context } = create();
        await run(4);
        news();
        const from = context.currentTime;
        ctx.signals.blast.emit(shell(MIDDLE + 200));
        await run(1);
        ctx.signals.blast.emit(shell(MIDDLE + 3500));
        await run(1);
        const [near, far] = news().filter(({ name }) => name === 'airPush');
        expect(near.at - from).toBeCloseTo(200 / SOUND_SPEED, 1);
        expect(near.tone).toBeUndefined();
        expect(far.at - from - 1).toBeCloseTo(3500 / SOUND_SPEED, 1);
        expect(far.tone).toBeLessThan(12000);
    });
    test('panes, sheet metal and wires answer when the front that one sees gets to them, and the air runs back', async () => {
        const near = thing('CAHOUSE01', MIDDLE + 420, MIDDLE), far = thing('CAHOUSE02', MIDDLE - 1100, MIDDLE);
        const { ctx, run, news, context } = create({ buildings: [near, far] });
        await run(4);
        news();
        const from = context.currentTime, passed = new Map<object, number>(), flow = { x: 0, y: 0, z: 0 };
        ctx.signals.blast.emit(shell(MIDDLE, { power: 2.4 }));
        await run(3, () => [near, far].forEach((house) => {
            flow.x = flow.y = flow.z = 0;
            const { x, z } = house.position.worldPosition;
            if (!passed.has(house) && ctx.air.shockAt(x, 40, z) > 0) {
                passed.set(house, context.currentTime - from);
            }
        }));
        const sounds = news(), answers = sounds.filter(({ name }) => name === 'paneRattle' || name === 'sheetJolt');
        expect(answers.length).toBeGreaterThan(0);
        expect(answers[0].at - from).toBeGreaterThan(passed.get(near)! - 0.05);
        expect(answers[0].at - from).toBeLessThan(passed.get(near)! + 0.15);
        const pull = find(sounds, 'airPull')!;
        expect(pull.at).toBeGreaterThan(find(sounds, 'airPush')!.at + 0.2);
    });
    test('earth that was thrown up comes down again, but only where there is any', async () => {
        const rain = async (tile: object, blast = shell(MIDDLE)): Promise<number> => {
            const { ctx, run, news, context } = create({ spec: () => tile });
            await run(4);
            news();
            const from = context.currentTime;
            ctx.signals.blast.emit(blast);
            await run(2);
            return (find(news(), 'earthRain')?.at ?? from) - from;
        };
        expect(await rain({})).toBeGreaterThan(0.4);
        expect(await rain({ terrainType: TerrainType.Pavement })).toBe(0);
        expect(await rain({ terrainType: TerrainType.Water })).toBe(0);
        expect(await rain({}, shell(MIDDLE, { material: HitMaterial.Metal }))).toBe(0);
        expect(await rain({}, shell(MIDDLE, { power: 0.3 }))).toBe(0);
        expect(await rain({}, shell(MIDDLE, { y: 600 }))).toBe(0);
    });
    test('that of a nuclear bomb is awaited, and seconds later the air runs back', async () => {
        const { ctx, run, news, context } = create();
        await run(4);
        news();
        const from = context.currentTime, far = 3000;
        ctx.signals.blast.emit(shell(MIDDLE + far, { power: 12, kind: 'nuke' }));
        await run(9);
        const sounds = news(), wave = find(sounds, 'nukeWave')!, pull = find(sounds, 'nukePull')!;
        expect(sounds.filter(({ name }) => name === 'nukeWave')).toHaveLength(1);
        expect(wave.at - from).toBeGreaterThan(far / SOUND_SPEED);
        expect(pull.at - wave.at).toBeGreaterThan(2.5);
        expect(names(sounds)).not.toContain('airPush');
    });
    test('gas pushes nothing', async () => {
        const { ctx, run, news } = create();
        await run(4);
        news();
        ctx.signals.blast.emit(shell(MIDDLE, { kind: 'toxic', power: 2 }));
        await run(2);
        expect(names(news()).filter((name) => /air|wave|earth/i.test(name))).toEqual([]);
    });
});

describe('What flies past', () => {
    test('is heard when it is there, and its rush goes to the side where it has gone', async () => {
        const plane = thing('ORCA', MIDDLE - 3000, MIDDLE - 60, { zone: 1 }), { x } = plane.position.worldPosition;
        plane.position.worldPosition.y = 500;
        const { run, news, context } = create({ aircraft: [plane] });
        await run(4);
        news();
        const from = context.currentTime, speed = 1200;
        await run(5, (time) => { plane.position.worldPosition.x = x + speed * time; });
        const rush = news().filter(({ name }) => name === 'passRush');
        expect(rush).toHaveLength(1);
        expect(rush[0].at - from).toBeCloseTo(3000 / speed, 1);
    });
    test('one that hovers makes no such sound', async () => {
        const plane = thing('ORCA', MIDDLE, MIDDLE), { run, news } = create({ aircraft: [plane] });
        await run(4);
        await run(3, (time) => { plane.position.worldPosition.x = MIDDLE + 100 * Math.sin(3 * time); });
        expect(names(news())).not.toContain('passRush');
    });
});

describe('The wind', () => {
    /** When a gust is loudest in its recordings, see `Gusts`. */
    const SWELLING: Record<string, readonly number[]> = { gustSoft: [1.6, 2.05, 1.95, 1.8], gustStrong: [1.85, 3.25, 1.55, 2.75], gustGale: [1.35, 1.6, 1.15, 2.15, 1.5] };
    test('a gust is heard when it is where one looks', async () => {
        const match = create(), { ctx, run, news, context } = match, blow = createWind(match, WeatherKind.Storm, 1), wind: number[] = [];
        news();
        const from = context.currentTime;
        await run(60, () => {
            blow();
            wind.push(Math.hypot(ctx.wind.x, ctx.wind.z));
        });
        const late = news().filter(({ name, at }) => name in SWELLING && at - from > 3 && at - from < 54).map(({ name, take, at }) => {
            const loudest = at - from + SWELLING[name][take], first = Math.round((loudest - 2) * 60), part = wind.slice(first, first + 240);
            return Math.abs(part.indexOf(Math.max(...part)) / 60 - 2);
        });
        expect(late.length).toBeGreaterThan(3);
        // Half of them at least: another gust can follow so closely that the search takes that one.
        expect(late.sort((a, b) => a - b)[Math.floor(late.length / 2)]).toBeLessThan(0.7);
    });
    test('a wood roars in it, and below its crowns it is calmer than in the open', async () => {
        const listen = async (hasWood: boolean) => {
            const trees: any[] = [];
            for (let rx = 16; hasWood && rx < 48; rx++) {
                for (let ry = 16; ry < 48; ry++) {
                    trees.push(thing('TREE01', (rx + 0.5) * 256, (ry + 0.5) * 256));
                }
            }
            const match = create({ objects: trees });
            trees.forEach((tree) => match.place(tree, [[Math.floor(tree.position.worldPosition.x / 256), Math.floor(tree.position.worldPosition.z / 256)]], true));
            const blow = createWind(match, WeatherKind.Storm, 1), sums = { roar: 0, wind: 0 };
            await match.run(6, blow);
            await match.run(20, () => {
                blow();
                sums.roar += loudness(match, 'woodRoar');
                sums.wind += loudness(match, 'windStrong');
            });
            return sums;
        };
        const meadow = await listen(false), wood = await listen(true);
        expect(meadow.roar).toBe(0);
        expect(wood.roar).toBeGreaterThan(0);
        expect(wood.wind).toBeLessThan(0.6 * meadow.wind);
    });
    test('sand hisses over a desert, but not when it is wet', async () => {
        const listen = async (wetness: number) => {
            const match = create({ theater: TheaterType.Desert, spec: () => ({ terrainType: TerrainType.Shore }) });
            match.ctx.weather.wetness = wetness;
            await match.run(10, createWind(match, WeatherKind.Sand, 1));
            return loudness(match, 'driftSand');
        };
        expect(await listen(0)).toBeGreaterThan(0);
        expect(await listen(1)).toBe(0);
    });
    test('a mast hums or its rope slaps, sheets and doors rattle at the houses', async () => {
        const corners = [[34, 31], [29, 29], [35, 35], [30, 36]], houses = corners.map(([rx, ry], i) => thing(`CAHOUSE0${i + 1}`, rx * 256, ry * 256));
        const match = create({ buildings: houses, objects: [thing('CAPOL01', 32 * 256, 33 * 256)] });
        corners.forEach(([rx, ry], i) => match.place(houses[i] as any, [[rx - 1, ry - 1], [rx - 1, ry], [rx, ry - 1], [rx, ry]], true));
        await match.run(4);
        match.news();
        await match.run(90, createWind(match, WeatherKind.Gale, 1));
        const sounds = names(match.news());
        expect(sounds.filter((name) => name === 'wireHum' || name === 'ropeSlap').length).toBeGreaterThan(0);
        expect(sounds.filter((name) => /sheet|cloth|shutter|gritOn/i.test(name)).length).toBeGreaterThan(0);
    });
    test('a flag flaps in gusts and in the front of an explosion, until it has fallen', async () => {
        const flag = thing('CAUSFGL', MIDDLE + 300, MIDDLE), match = create({ buildings: [flag], objects: [flag] }), { run, news, ctx } = match;
        match.place(flag as any, [[33, 32]], true);
        await run(4);
        news();
        await run(90, createWind(match, WeatherKind.Gale, 1));
        const sounds = names(news());
        expect(sounds.filter((name) => name === 'clothFlap' || name === 'ropeSlap').length).toBeGreaterThan(1);
        expect(sounds.filter((name) => /sheet|shutter|door/i.test(name))).toEqual([]);
        ctx.wind.x = ctx.wind.z = 0;
        await run(6);
        news();
        ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 1, kind: 'shell' });
        await run(1);
        expect(names(news()).filter((name) => name === 'clothFlap' || name === 'ropeSlap')).toHaveLength(1);
        flag.isSpawned = false;
        ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 1, kind: 'shell' });
        await run(1);
        expect(names(news()).filter((name) => name === 'clothFlap' || name === 'ropeSlap')).toEqual([]);
    });
    test('a wreck whistles in it and falls silent with it', async () => {
        const match = create(), place = { x: MIDDLE, y: 600, z: MIDDLE };
        let isFalling = true;
        await match.run(4);
        match.ctx.signals.ruin.emit({ ...place, fate: 'spin', locate: () => place, isFalling: () => isFalling });
        const blow = createWind(match, WeatherKind.Gale, 1);
        await match.run(4, blow);
        expect(loudness(match, 'wreckWhistle')).toBe(0);
        // Now it lies there.
        isFalling = false;
        place.y = 0;
        await match.run(4, blow);
        expect(loudness(match, 'wreckWhistle')).toBeGreaterThan(0);
        match.ctx.wind.x = match.ctx.wind.z = 0;
        await match.run(4);
        expect(loudness(match, 'wreckWhistle')).toBe(0);
    });
    test('without weather nothing of it is heard', async () => {
        const match = create();
        match.settings.weather.value = WeatherMode.Off;
        await match.run(20, createWind(match, WeatherKind.Gale, 1));
        expect(names(match.heard).filter((name) => /wind|gust|breeze|wood|whistle|leaf|wire|rope|sheet/i.test(name))).toEqual([]);
    });
});

describe('Moving air', () => {
    test('is not heard in the classic view', async () => {
        const plane = thing('ORCA', MIDDLE - 1500, MIDDLE), match = create({ aircraft: [plane], buildings: [thing('CAHOUSE01', MIDDLE + 300, MIDDLE)] });
        viewFrame.isSolid = false;
        await match.run(4);
        match.news();
        match.ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 3, kind: 'shell' });
        const press = hover(match, 220);
        await match.run(3, (time) => {
            press();
            plane.position.worldPosition.x = MIDDLE - 1500 + 1200 * time;
        });
        expect(names(match.news()).filter((name) => /^(air|rush|pass|blastWave|pane|sheetJolt|echo|earth|rotor)/.test(name))).toEqual([]);
    });
    test('stops with the pause and with the match', async () => {
        const match = create(), { run, speed, heard } = match;
        await run(4);
        await run(3, hover(match, 220));
        expect(loudness(match, 'rushGrass')).toBeGreaterThan(0);
        // The clock of the match stands still.
        speed.value = 0;
        const before = heard.length;
        match.ctx.signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power: 1, kind: 'shell' });
        await run(2);
        expect(heard).toHaveLength(before);
        speed.value = 2;
        await run(1, hover(match, 220));
        open.splice(0);
        match.close();
        match.context.advance(5);
        expect(heard.filter((sound) => sound.isLoop && !sound.isOver)).toEqual([]);
    });
});
