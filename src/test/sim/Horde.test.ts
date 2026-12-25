import { describe, expect, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { HordeNews } from '@/game/event/HordeEvent';
import { EventType } from '@/game/event/EventType';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { GameStatus } from '@/game/Game';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { ALL_KINDS, BOSS, BRUTE, isDead, KINDS, WALKERS } from '@/game/horde/kinds';
import { composeWave, countBosses, countSides, getReward, getStrength, type WaveInput } from '@/game/horde/waves';
import { readZombieOpts, ZombieLevel, type ZombieOpts } from '@/game/horde/zombieOpts';
import { OrderType } from '@/game/order/OrderType';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';

/** Always the same numbers, evenly spread. */
function createDice(): (min: number, max: number) => number {
    let seed = 7;
    return (min, max) => { seed = seed * 16807 % 2147483647; return min + seed % (max - min + 1); };
}
const wave = (more: Partial<WaveInput> = {}): WaveInput => ({ wave: 1, level: ZombieLevel.Normal, players: 1, gloom: 0, ...more });
const priceOf = (name: string): number => KINDS.find(({ names }) => names.includes(name))?.price ?? 0;

describe('a wave', () => {
    test('is stronger the later it comes, the harder the level and the more players there are', () => {
        for (const level of [ZombieLevel.Easy, ZombieLevel.Normal, ZombieLevel.Hard]) {
            const row = Array.from({ length: 20 }, (_, i) => getStrength(wave({ wave: i + 1, level })));
            expect(row).toEqual([...row].sort((a, b) => a - b));
        }
        expect(getStrength(wave({ wave: 9, level: ZombieLevel.Hard }))).toBeGreaterThan(getStrength(wave({ wave: 9 })));
        expect(getStrength(wave({ players: 3 })) / getStrength(wave())).toBeCloseTo(2.5, 5);
        expect(getStrength(wave({ gloom: 1 }))).toBeGreaterThan(getStrength(wave()));
        expect([countSides(1, ZombieLevel.Easy), countSides(30, ZombieLevel.Hard)]).toEqual([1, 4]);
    });
    test('has only kinds that are due, and about as many as its strength buys', () => {
        for (let n = 1; n <= 25; n++) {
            const input = wave({ wave: n }), crowd = composeWave(input, createDice()), bosses = crowd.filter((name) => name === BOSS);
            expect(bosses).toHaveLength(countBosses(input));
            crowd.filter((name) => name !== BOSS).forEach((name) => expect(KINDS.find(({ names }) => names.includes(name))!.from).toBeLessThanOrEqual(n));
            const price = crowd.reduce((sum, name) => sum + priceOf(name), 0);
            expect(Math.abs(price - getStrength(input))).toBeLessThanOrEqual(1.5);
        }
        expect(composeWave(wave(), createDice()).every((name) => (WALKERS as readonly string[]).includes(name))).toBe(true);
        expect(composeWave(wave({ wave: 12 }), createDice())).toContain(BRUTE);
    });
    test('brings a boss every fifth time, and he does not come first', () => {
        expect([4, 5, 6, 10, 15].map((n) => countBosses(wave({ wave: n })))).toEqual([0, 1, 0, 1, 2]);
        expect([5, 10, 15, 20].map((n) => countBosses(wave({ wave: n, level: ZombieLevel.Easy })))).toEqual([1, 1, 1, 1]);
        const crowd = composeWave(wave({ wave: 5 }), createDice());
        expect(crowd.indexOf(BOSS)).toBeGreaterThanOrEqual(Math.floor((crowd.length - 1) / 2));
    });
});
test('options that make no sense are none', () => {
    const good: ZombieOpts = { level: 2, waves: 0, infection: false, start: 60 };
    expect(readZombieOpts({ ...good, more: 1 })).toEqual(good);
    expect(readZombieOpts({ level: 1, waves: 5, infection: true })).toEqual({ level: 1, waves: 5, infection: true, start: 0 });
    for (const bad of [undefined, null, 5, {}, { ...good, level: 3 }, { ...good, waves: -1 }, { ...good, waves: 1.5 }, { ...good, waves: 1e9 }, { ...good, infection: 1 }, { ...good, start: -5 }, { ...good, start: 1e6 }]) {
        expect(readZombieOpts(bad)).toBeUndefined();
    }
});
describe.skipIf(!hasGameFiles)('a match against the dead', () => {
    const zombies: ZombieOpts = { level: ZombieLevel.Easy, waves: 2, infection: true, start: 0 };
    const alone = (more: object = {}) => startMatch('mp03t4.map', { zombies, shortGame: true, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: -2 }], ...more } as any);
    const listen = ({ game }: HeadlessMatch): any[] => { const news: any[] = []; (game.events as any).subscribe((event: any) => event.type === EventType.Horde && news.push(event)); return news; };
    const dead = (match: HeadlessMatch): any[] => (match.game as any).hordeTrait.owner.getOwnedObjectsByType(ObjectType.Infantry);
    /** Lets the first wave come now. */
    const hurry = (match: HeadlessMatch): void => { const { hordeTrait, currentTick } = match.game as any; hordeTrait.phaseEnd = currentTick; };
    /** Burnt, or some of them would get up again. */
    const kill = (match: HeadlessMatch, objects: any[]): void => objects.forEach((object) => { object.infDeathType = InfDeathType.Fire; object.isDestroyed || match.game.destroyObject(object, undefined, true); });

    test('nobody of them is there without the option', async () => {
        const { game } = await startMatch('mp03t4.map');
        expect((game as any).hordeTrait).toBeUndefined();
        expect(ALL_KINDS.some((name) => game.rules.hasObject(name, ObjectType.Infantry))).toBe(false);
        expect(ALL_KINDS.every(isDead) && !isDead('E1')).toBe(true);
    });
    test('all kinds are in the rules, and nobody can train them', async () => {
        const { game } = await alone();
        for (const name of ALL_KINDS) {
            const rules = game.rules.getObject(name, ObjectType.Infantry) as any;
            expect([name, rules.techLevel, game.rules.hasObject(name, ObjectType.Infantry), (game.art.getObject(name, ObjectType.Infantry) as any).imageName !== name]).toEqual([name, -1, true, true]);
            const { projectile, warhead } = game.rules.getWeapon(rules.primary) as any;
            expect([!!game.rules.getProjectile(projectile), !!game.rules.getWarhead(warhead)]).toEqual([true, true]);
        }
        const available = (game.getCombatants()[0] as any).production.getAvailableObjects().map(({ name }: any) => name);
        expect(available.filter(isDead)).toEqual([]);
    });
    test('all who live are allies whatever teams they chose, and enemies of the dead', async () => {
        const { game } = await alone({ aiPlayers: [{ difficulty: AiDifficulty.Easy, countryId: 8, colorId: 1, startPos: 1, teamId: 3 }, { difficulty: AiDifficulty.Easy, countryId: 3, colorId: 2, startPos: 2, teamId: 1 }] });
        const [one, two, three, horde] = game.getCombatants() as any[], { alliances } = game as any;
        expect(horde.isHorde).toBe(true);
        expect([[one, two], [one, three], [two, three]].every(([a, b]) => alliances.areAllied(a, b))).toBe(true);
        expect([one, two, three].some((player) => alliances.areAllied(player, horde))).toBe(false);
        expect([horde.buildings.size, horde.getOwnedObjectsByType(ObjectType.Vehicle).length]).toEqual([0, 0]);
    });
    test('they come out of the ground far from the base, walk there and bring it down, and then the match is lost', async () => {
        const match = await alone(), news = listen(match), base = match.spawn('GAPOWR', 0, 60, 60);
        hurry(match);
        match.step(200);
        expect(news.map(({ news: what }) => what).filter((what) => what !== HordeNews.Risen)).toEqual([HordeNews.Near, HordeNews.Begun]);
        const { places } = news.find(({ news: what }) => what === HordeNews.Begun);
        const mcv = (match.game.getCombatants()[0] as any).getOwnedObjectsByType(ObjectType.Vehicle)[0];
        for (const { rx, ry } of places) {
            expect(Math.hypot(rx - base.tile.rx, ry - base.tile.ry)).toBeGreaterThan(18);
        }
        for (let i = 0; i < 300 && match.game.status !== GameStatus.Ended; i++) {
            match.step(60);
        }
        expect([base.isDestroyed, mcv.isDestroyed, (match.game.getPlayerByName('one') as any).defeated, match.game.status]).toEqual([true, true, true, GameStatus.Ended]);
    }, 60000);
    test('everybody hears from where they come while there is still time, and they come from there', async () => {
        const match = await alone({ zombies: { ...zombies, start: 60 } }), news = listen(match), { hordeTrait } = match.game as any, soon = hordeTrait.phaseEnd;
        match.step(soon - 100);
        expect(news.map(({ news: what }) => what)).toEqual([HordeNews.Near]);
        const { places } = news[0];
        expect([places.length > 0, hordeTrait.places, hordeTrait.isComing]).toEqual([true, places, true]);
        // About seven seconds are left, on the clock on the wall.
        expect(hordeTrait.secondsLeft).toBeCloseTo(100 / 15 / match.game.speed.value, 0);
        match.step(250);
        expect([hordeTrait.isComing, hordeTrait.places]).toEqual([false, places]);
        const risen = news.filter(({ news: what }) => what === HordeNews.Risen);
        expect(risen.length).toBeGreaterThan(5);
        risen.forEach(({ places: [{ rx, ry }] }) => expect(Math.min(...places.map((place: any) => Math.hypot(place.rx - rx, place.ry - ry)))).toBeLessThan(9));
    }, 60000);
    test('money comes with every beaten wave, and after the last one the match is won', async () => {
        const match = await alone(), news = listen(match), player = match.game.getCombatants()[0] as any, { hordeTrait } = match.game as any;
        const before = player.credits;
        hurry(match);
        match.step(200);
        expect(hordeTrait.left).toBeGreaterThan(5);
        kill(match, [...dead(match)]);
        match.step(5);
        expect(player.credits - before).toBe(getReward(1));
        expect(match.game.status).not.toBe(GameStatus.Ended);
        hurry(match);
        match.step(200);
        kill(match, [...dead(match)]);
        match.step(40);
        expect(news.map(({ news: what }) => what).filter((what) => what !== HordeNews.Risen)).toEqual([HordeNews.Near, HordeNews.Begun, HordeNews.Beaten, HordeNews.Coming, HordeNews.Near, HordeNews.Begun, HordeNews.Beaten, HordeNews.Over]);
        expect([hordeTrait.owner.defeated, player.defeated, match.game.status]).toEqual([true, false, GameStatus.Ended]);
    }, 60000);
    test('where the last ones are is told, but not before the last wave and not for sleepers', async () => {
        const match = await alone(), news = listen(match), { hordeTrait } = match.game as any, told = () => news.filter(({ news: what }) => what === HordeNews.Few), awake = () => dead(match).filter(({ id }) => !hordeTrait.mind.sleepers.has(id));
        const leaveTwo = () => { hurry(match); match.step(200); kill(match, awake().slice(2)); match.step(1); expect(awake()).toHaveLength(2); };
        leaveTwo();
        match.step(400);
        expect(told()).toEqual([]);
        kill(match, awake());
        leaveTwo();
        match.step(310);
        expect(told()).toHaveLength(2);
        const { places } = told()[1];
        expect(places).toHaveLength(2);
        awake().forEach(({ tile }) => expect(places.some(({ rx, ry }: any) => Math.hypot(rx - tile.rx, ry - tile.ry) < 12)).toBe(true));
    }, 60000);
    test('on the easy level only some of the killed get up again', async () => {
        const match = await alone({ zombies }), { hordeTrait } = match.game as any, victims = Array.from({ length: 30 }, (_, i) => match.spawn('E1', 0, 58 + i % 6, 58 + Math.floor(i / 6))), biter = dead(match)[0];
        victims.forEach((victim) => match.game.destroyObject(victim, { player: hordeTrait.owner, obj: biter } as any));
        expect(hordeTrait.infection.count).toBeGreaterThan(5);
        expect(hordeTrait.infection.count).toBeLessThan(25);
    });
    test.each([true, false])('a soldier whom they kill gets up again as one of them only with infection: %p', async (infection) => {
        const match = await alone({ zombies: { ...zombies, level: ZombieLevel.Normal, infection } }), { hordeTrait } = match.game as any, soldier = match.spawn('E1', 0, 60, 60), biter = dead(match)[0], count = dead(match).length;
        match.game.destroyObject(soldier, { player: hordeTrait.owner, obj: biter, weapon: biter.primaryWeapon });
        match.step(140);
        const risen = dead(match).find(({ name }) => name === 'ZSOLA');
        expect([dead(match).length - count, !!risen]).toEqual(infection ? [1, true] : [0, false]);
        risen && expect(Math.hypot(risen.tile.rx - 60, risen.tile.ry - 60)).toBeLessThan(3);
    }, 60000);
    test('a dog that they kill stays dead, and so does a soldier whom somebody else shot', async () => {
        const match = await alone(), { hordeTrait } = match.game as any, biter = dead(match)[0], count = dead(match).length;
        match.game.destroyObject(match.spawn('ADOG', 0, 60, 60), { player: hordeTrait.owner, obj: biter, weapon: biter.primaryWeapon });
        match.game.destroyObject(match.spawn('E1', 0, 61, 60), undefined);
        match.step(140);
        expect(dead(match).length).toBe(count);
    }, 60000);
    test('sleepers stand still until somebody comes near', async () => {
        const match = await alone(), [sleeper] = dead(match), { rx, ry } = sleeper.tile;
        match.step(300);
        expect([sleeper.tile.rx, sleeper.tile.ry]).toEqual([rx, ry]);
        const near = [[5, 0], [-5, 0], [0, 5], [0, -5]].map(([x, y]) => match.game.map.tiles.getByMapCoords(rx + x, ry + y)).find((tile) => tile && match.game.map.terrain.getPassableSpeed(tile as any, 0, true, false) > 0)!;
        const guard = match.spawn('E1', 0, near.rx, near.ry);
        match.step(400);
        expect(sleeper.isDestroyed || guard.isDestroyed || sleeper.tile.rx !== rx || sleeper.tile.ry !== ry).toBe(true);
    }, 60000);
    test('whoever has no way to anybody goes back into the ground and comes out where the others did', async () => {
        const match = await alone({ zombies: { ...zombies, waves: 1 } }), { hordeTrait } = match.game as any;
        hurry(match);
        match.step(200);
        kill(match, dead(match));
        expect(hordeTrait.phase).toBe(1);
        const cut = match.game.createUnitForPlayer(match.game.rules.getObject('ZBOSS', ObjectType.Infantry), hordeTrait.owner) as any, water = match.game.map.tiles.getAll().find((tile: any) => hordeTrait.flow.measure(tile, false) === undefined);
        match.game.spawnObject(cut, water);
        cut.healthTrait.health = 40;
        match.step(700);
        expect(cut.isSpawned).toBe(false);
        const [other] = dead(match);
        expect([other.name, other.healthTrait.health]).toEqual(['ZBOSS', 40]);
        expect(hordeTrait.flow.measure(other.tile, false)).toBeDefined();
        kill(match, dead(match));
        match.step(5);
        expect(hordeTrait.isBeaten).toBe(true);
    }, 60000);
    test('two computers that play the same match see the same', async () => {
        const run = async () => {
            const match = await alone({ zombies: { ...zombies, level: ZombieLevel.Hard }, aiPlayers: [{ difficulty: AiDifficulty.Hard, countryId: 8, colorId: 1, startPos: 1, teamId: 0 }] });
            const [mcv] = (match.game.getCombatants()[0] as any).getOwnedObjectsByType(ObjectType.Vehicle);
            match.order([mcv], OrderType.Deploy, mcv.tile, mcv);
            match.step(300);
            hurry(match);
            match.step(2500);
            return match.game.getHash();
        };
        expect(await run()).toBe(await run());
    }, 120000);
});
