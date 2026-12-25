import { expect, test } from 'bun:test';
import { EventType } from '@/game/event/EventType';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { ZombieLevel, type ZombieOpts } from '@/game/horde/zombieOpts';
import { hasGameFiles, startMatch } from './headlessMatch';

const zombies: ZombieOpts = { level: ZombieLevel.Easy, waves: 9, infection: true, start: 900 };
const distance = (a: any, b: any): number => Math.hypot(a.rx - b.rx, a.ry - b.ry);

test.skipIf(!hasGameFiles)('computer friends hold out against the dead, help a friend, go home again and leave him alone', async () => {
    const { log, info, debug, warn, error } = console, errors: unknown[] = [];
    Object.assign(console, { log: () => { }, info: () => { }, debug: () => { }, warn: () => { }, error: (...what: unknown[]) => errors.push(what) });
    try {
        const { game, step, spawn } = await startMatch('mp03t4.map', {
            zombies, credits: 10000, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }],
            aiPlayers: [{ difficulty: AiDifficulty.Regular, countryId: 8, colorId: 1, startPos: 1, teamId: 1 }],
        } as any), players = game.getCombatants() as any[], [person, friend] = players, horde = (game as any).hordeTrait, dead = players.indexOf(horde.owner);
        const [ours, theirs] = [person, friend].map(({ startLocation }) => ({ rx: game.map.startingLocations[startLocation].x, ry: game.map.startingLocations[startLocation].y }));
        const hits = new Set<string>(), nameOf = (player: any): string => player === person ? 'person' : player === friend ? 'friend' : player === horde.owner ? 'dead' : '-';
        (game.events as any).subscribe((event: any) => event.type === EventType.InflictDamage && hits.add(`${nameOf(event.attacker?.player)} > ${nameOf(event.target.owner)}`));
        // The dog looks around, that is its work.
        const army = (): any[] => friend.getOwnedObjects().filter((object: any) => object.isUnit() && object.rules.isSelectableCombatant && !/DOG$/.test(object.name));
        // Others sleep elsewhere on the map.
        const walkers = (): any[] => horde.owner.getOwnedObjects().filter(({ tile }: any) => distance(tile, ours) < 16);
        // It builds and trains, although there is nobody whom it could go for.
        step(4 * 900);
        const houses = friend.buildings.size;
        expect(houses).toBeGreaterThan(4);
        expect(army().length).toBeGreaterThan(4);
        for (let i = 0; i < 4; i++) {
            spawn('HTNK', players.indexOf(friend), theirs.rx + 7 + i % 2 * 2, theirs.ry + 7 + (i >> 1) * 2);
        }
        step(60);
        expect(army().every(({ tile }) => distance(tile, theirs) < 34)).toBe(true);
        // Some of them stand before the houses of the person, who has nobody.
        spawn('GAPILE', players.indexOf(person), ours.rx + 5, ours.ry + 1);
        for (let i = 0; i < 6; i++) {
            spawn('ZCIVA', dead, ours.rx + 8 + i % 3, ours.ry - 2 + (i >> 1));
        }
        let came = Infinity;
        for (let tick = 0; tick < 2400 && walkers().length; tick += 30) {
            step(30);
            came = Math.min(came, ...army().map(({ tile }) => distance(tile, ours)));
        }
        expect([walkers().length, came < 20, hits.has('friend > dead'), hits.has('dead > person')]).toEqual([0, true, true, true]);
        step(1500);
        expect(army().filter(({ tile }) => distance(tile, theirs) < 34).length).toBeGreaterThan(army().length * 0.8);
        // One of them far away bites a derrick that belongs to it. Nobody else would ever fetch him, and the last wave would never end.
        const derrick = spawn('CAOILD', players.indexOf(friend), theirs.rx - 16, theirs.ry + 14), lonely = spawn('ZCIVA', dead, theirs.rx - 17, theirs.ry + 14);
        step(2400);
        expect([lonely.isDestroyed, derrick.isDestroyed]).toEqual([true, false]);
        // And then a wave comes for everybody.
        horde.phaseEnd = game.currentTick;
        step(3 * 900);
        expect(friend.getUnitsKilled()).toBeGreaterThan(6);
        expect(friend.buildings.size).toBeGreaterThanOrEqual(houses);
        expect(errors).toEqual([]);
        expect(['friend > person', 'person > friend'].filter((hit) => hits.has(hit))).toEqual([]);
    }
    finally {
        Object.assign(console, { log, info, debug, warn, error });
    }
}, 180000);
