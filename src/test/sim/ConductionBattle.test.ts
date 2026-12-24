import { describe, expect, test } from 'bun:test';
import { EventType } from '@/game/event/EventType';
import type { Tile } from '@/game/map/TileCollection';
import { OrderType } from '@/game/order/OrderType';
import { Prng } from '@/game/Prng';
import { LightningStormEffect } from '@/game/superweapon/LightningStormEffect';
import { LandType } from '@/game/type/LandType';
import { listen } from './conductionFixture';
import { hasGameFiles, startMatch } from './headlessMatch';

/** About twenty seconds of a match. A long proof: CONDUCTION_TICKS=10000 */
const TICKS = Number(process.env.CONDUCTION_TICKS ?? 600);
const ON_LAND = ['SHK', 'TTNK', 'E1', 'E2', 'MTNK', 'HTNK', 'DOG', 'FV', 'SHK', 'TTNK', 'HARV', 'DRON'];
const AT_SEA = ['DEST', 'LCRF', 'TANY', 'SAPC', 'DLPH', 'SQD', 'SUB', 'AEGIS', 'GHOST', 'HYD'];
const ARMY = 80;
const STORM_EVERY = 700;

/** Two armies on both sides of a shore with coils, soaked ground and a lightning storm now and then. */
async function createBattle(seed: string) {
    const match = await startMatch('mp03t4.map', { conduction: true }), { game } = match, { map } = game;
    const random = Prng.factory(seed, 1), pick = <T>(list: T[]): T => list[random.generateRandomInt(0, list.length - 1)];
    Object.assign(game, { weather: { wetness: 80 } });
    match.step(1);
    [0, 1].forEach(match.reveal);
    const tiles: Tile[] = map.tiles.getAll().filter((tile) => map.isWithinBounds(tile));
    const water = tiles.filter(({ landType }) => landType === LandType.Water);
    const land = tiles.filter(({ landType, rampType }) => [LandType.Clear, LandType.Rough, LandType.Beach, LandType.Road].includes(landType) && !rampType);
    const beaches = tiles.filter(({ landType }) => landType === LandType.Beach), shores = Array.from({ length: 4 }, (): Tile => pick(beaches));
    const isNear = (shore: Tile) => (tile: Tile) => Math.max(Math.abs(tile.rx - shore.rx), Math.abs(tile.ry - shore.ry)) <= 12;
    const places = shores.map((shore) => ({ shore, water: water.filter(isNear(shore)), land: land.filter(isNear(shore)) }));
    const homes = land.filter((tile) => !shores.some((shore) => isNear(shore)(tile)));
    for (let i = 0; i < 12; i++) {
        const { rx, ry } = homes[(i * 97) % homes.length];
        match.spawn('NAPOWR', i % 2, rx, ry);
    }
    places.forEach(({ land }, i) => {
        const { rx, ry } = pick(land);
        match.spawn('TESLA', i % 2, rx, ry);
    });
    let army: any[] = [], storm: LightningStormEffect | undefined;
    const reinforce = () => {
        const place = pick(places), atSea = random.generateRandomInt(0, 1) === 1;
        const tile = pick(atSea ? place.water : place.land), name = pick(atSea ? AT_SEA : ON_LAND), side = random.generateRandomInt(0, 1);
        if (!map.getObjectsOnTile(tile).some((object) => object.isBuilding() || object.isUnit() || object.isTerrain())) {
            army.push(match.spawn(name, side, tile.rx, tile.ry));
        }
    };
    const step = (tick: number) => {
        army = army.filter(({ isDestroyed }) => !isDestroyed);
        for (let i = 0; i < 4 && army.length < ARMY; i++) {
            reinforce();
        }
        if (tick % 6 === 0) {
            const unit = pick(army), distance = ({ rx, ry }: Tile) => Math.abs(rx - unit.tile.rx) + Math.abs(ry - unit.tile.ry);
            const { water, land } = places.reduce((best, place) => distance(place.shore) < distance(best.shore) ? place : best);
            match.order([unit], random.generateRandomInt(0, 2) ? OrderType.AttackMove : OrderType.Move, pick(random.generateRandomInt(0, 1) ? water : land));
        }
        if (tick % STORM_EVERY === 0) {
            storm = new LightningStormEffect(undefined, pick(game.getCombatants()), pick(pick(places).water));
            storm.onStart(game);
        }
        if (storm?.onTick(game)) {
            storm = undefined;
        }
        match.step(1);
    };
    return { game, step };
}

describe.skipIf(!hasGameFiles)('a battle in the rain at the shore', () => {
    test('two copies of it stay equal, shot by shot', async () => {
        const one = await createBattle('shore'), other = await createBattle('shore');
        const currents = [one, other].map(({ game }) => listen(game)), count = { deaths: 0, strokes: 0 };
        one.game.events.subscribe(EventType.ObjectDestroy as any, ({ target }: any) => (count.deaths += target.isUnit() ? 1 : 0));
        one.game.events.subscribe(EventType.WarheadDetonate as any, ({ isLightningStrike }: any) => (count.strokes += isLightningStrike ? 1 : 0));
        let hurt = 0, damage = 0, shots = 0;
        for (let tick = 0; tick < TICKS; tick++) {
            [one, other].forEach(({ step }) => step(tick));
            if (tick % 20 === 19 && one.game.getHash() !== other.game.getHash()) {
                throw new Error(`The copies differ at tick ${tick}`);
            }
            const [events, others] = currents.map((list) => list.splice(0).map((current) => [current.path.length, ...current.hurt.map(({ obj, damage }) => `${obj.id}:${damage}`)]));
            expect(events).toEqual(others);
            shots += events.length;
            for (const [, ...victims] of events) {
                hurt += victims.length;
                damage += victims.reduce<number>((sum, victim) => sum + Number(String(victim).split(':')[1]), 0);
            }
        }
        if (process.env.CONDUCTION_TICKS) {
            process.stdout.write(`${TICKS} ticks: ${shots} currents hurt ${hurt} times, ${damage} points, ${JSON.stringify(count)}\n`);
        }
        expect(shots).toBeGreaterThan(20);
        expect(hurt).toBeGreaterThan(20);
        expect(count.strokes).toBeGreaterThan(10);
    }, 1_200_000);
});
