// bun scripts/recordings/record.ts NAME : plays the small match of src/test/replay/smallMatch.ts and writes src/test/replay/recordings/NAME.rpl
// Every rule that is changed on purpose gets a new recording. The old ones stay: they prove that recordings of players still play as they were.
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ObjectType } from '@/engine/type/ObjectType';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionQueue } from '@/game/action/ActionQueue';
import { ActionType } from '@/game/action/ActionType';
import { ActionsApi } from '@/game/api/ActionsApi';
import { GameApi } from '@/game/api/GameApi';
import { ProductionApi } from '@/game/api/ProductionApi';
import { OrderType } from '@/game/order/OrderType';
import { QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
import { WeatherMode } from '@/game/weather/WeatherMode';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { BOULDER, BRIDGE, CLIFF, FOE, HOME, OPTIONS, SHORE, startSmallMatch, TREE, WOOD } from '../../src/test/replay/smallMatch';

const [name = ''] = process.argv.slice(2), file = path.join(import.meta.dir, `../../src/test/replay/recordings/${name}.rpl`);
if (!/^[a-z0-9-]+$/.test(name) || existsSync(file)) {
    console.error(name ? `"${name}" cannot be used: small letters, numbers and dashes, and a name that no recording has yet` : 'bun scripts/recordings/record.ts NAME');
    process.exit(1);
}
/** Six minutes at the basic speed: the computer player comes after five and wins. The last tick has a checkpoint. */
const TICKS = 5400;
const HOUSES = ['GAPOWR', 'GAREFN', 'GAPILE', 'GAWEAP', 'GAPOWR', 'GAREFN'], GUNS = ['GAPILL', 'TESLA', 'TESLA'], PEOPLE = ['E1', 'SHK', 'E1', 'ENGINEER'], CARS = ['MTNK', 'V3', 'MTNK', 'HARV'];

const say = console.info;
console.log = console.info = () => { };
const replay = Object.assign(new Replay(), { gameId: 'small', gameTimestamp: 1798200000, engineVersion: '0.85.0', modHash: '1', gameOpts: structuredClone(OPTIONS) });
const game = startSmallMatch(replay.gameId, replay.gameTimestamp, replay.gameOpts), me: any = game.getPlayerByName('one'), queue = new ActionQueue(), factory = new ActionFactory();
new ActionFactoryReg().register(factory, game, undefined);
const turns = new SoloPlayTurnManager(game, me, queue, undefined, new ReplayRecorder(game, replay));
const look = new GameApi(game, false), orders = new ActionsApi(game, factory, queue, { name: me.name, getDebugMode: () => false } as any), works = new ProductionApi(me.production);
const mine = (...names: string[]): any[] => me.getOwnedObjects().filter((object: any) => names.includes(object.name) && !object.isDestroyed);
const send = (units: any[], type: OrderType, { x, y }: { x: number; y: number }) => units.length && orders.orderUnits(units.map(({ id }) => id), type, x, y);
/** The nearest place to the base. A lane of one cell stays free around every house. */
function place(house: string): void {
    const { foundation: { width, height } } = look.getBuildingPlacementData(house), places: { x: number; y: number; far: number }[] = [];
    for (let y = HOME.y - 14; y <= HOME.y + 14; y++) {
        for (let x = HOME.x - 14; x <= HOME.x + 9; x++) {
            places.push({ x, y, far: Math.hypot(x - HOME.x, y - HOME.y) });
        }
    }
    const isFree = (x: number, y: number) => { const tile = game.map.tiles.getByMapCoords(x, y); return !!tile && !game.map.getObjectsOnTile(tile).some((object: any) => object.isBuilding()); };
    const isRoomy = (left: number, top: number) => Array.from({ length: (width + 2) * (height + 2) }, (_, i) => isFree(left - 1 + i % (width + 2), top - 1 + Math.floor(i / (width + 2)))).every(Boolean);
    const found = places.sort((a, b) => a.far - b.far || a.x - b.x || a.y - b.y).find(({ x, y }) => isRoomy(x, y) && look.canPlaceBuilding(me.name, house, game.map.tiles.getByMapCoords(x, y)));
    found && orders.placeBuilding(house, found.x, found.y);
}
/** The first of the list that is missing, so that lost houses are built again. */
const findMissing = (list: string[]) => list.find((house, i) => mine(house).length < list.slice(0, i + 1).filter((name) => name === house).length);
/** Units are trained in turn, over and over. */
const trained = new Map<QueueType, number>(), findNext = (type: QueueType, list: string[]) => list[(trained.get(type) ?? 0) % list.length];
function keepBusy(type: QueueType, kind: ObjectType, next: string | undefined): void {
    const { status, items } = works.getQueueData(type);
    if (kind === ObjectType.Building && status === QueueStatus.Ready && items[0]) {
        place(items[0].rules.name);
    }
    else if (status === QueueStatus.Idle && !items.length && next && works.isAvailableForProduction(game.rules.getObject(next, kind))) {
        orders.queueForProduction(type, next, kind, 1);
        kind === ObjectType.Building || trained.set(type, (trained.get(type) ?? 0) + 1);
    }
}
const news = new Map<string, number>();
game.events.subscribe((event: any) => { const kind = event.constructor.name.replace('Event', '') + (event.target?.name && /Destroy/.test(event.constructor.name) ? ' ' + event.target.name : ''); news.set(kind, (news.get(kind) ?? 0) + 1); });
turns.init();
while (game.currentTick <= TICKS) {
    const tick = game.currentTick;
    if (tick === 5) {
        orders.orderUnits(mine('AMCV').map(({ id }) => id), OrderType.DeploySelected);
        send(mine('MTNK'), OrderType.ForceAttack, TREE);
        send(mine('V3'), OrderType.Move, { x: CLIFF.x, y: CLIFF.y + 5 });
    }
    if (tick === 300 || tick === 1200) {
        send(mine('V3'), OrderType.ForceAttack, CLIFF);
    }
    if (tick > 30 && tick % 15 === 0) {
        keepBusy(QueueType.Structures, ObjectType.Building, findMissing(HOUSES));
        keepBusy(QueueType.Armory, ObjectType.Building, findMissing(GUNS));
        keepBusy(QueueType.Infantry, ObjectType.Infantry, findNext(QueueType.Infantry, PEOPLE));
        keepBusy(QueueType.Vehicles, ObjectType.Vehicle, findNext(QueueType.Vehicles, CARS));
    }
    if (tick === 240) {
        send(mine('MTNK'), OrderType.ForceAttack, BOULDER);
    }
    // A damaged power station gives less power, and electricity runs along the wet shore to whoever stands there.
    if (tick === 1300) {
        mine('E1').slice(0, 4).forEach((unit, i) => send([unit], OrderType.Move, { x: SHORE.x, y: SHORE.y - 1 + 2 * (i % 2) }));
    }
    if (tick === 1500) {
        const [station] = mine('GAPOWR');
        station && send(mine('MTNK').slice(0, 1), OrderType.ForceAttack, { x: station.tile.rx, y: station.tile.ry });
        send(mine('V3'), OrderType.ForceAttack, WOOD);
        send(mine('SHK'), OrderType.ForceAttack, SHORE);
    }
    // In dry weather the wood burns well.
    if (tick === 2400) {
        const pick = factory.create(ActionType.PickWeather) as any;
        pick.mode = WeatherMode.Off;
        queue.push(pick);
    }
    if (tick === 3000 || tick === 4200) {
        send(mine('V3'), OrderType.ForceAttack, WOOD);
    }
    if (tick === 1800) {
        send(mine('MTNK', 'E1'), OrderType.AttackMove, FOE);
    }
    if (tick === 2400 || tick === 3600) {
        send(mine('V3'), OrderType.ForceAttack, BRIDGE);
    }
    // Later the player only guards his base, so that the computer player comes to him.
    if (tick === 3000) {
        send(mine('MTNK', 'E1', 'SHK'), OrderType.AttackMove, FOE);
    }
    if (tick >= 3600 && tick % 600 === 0) {
        send(mine('MTNK', 'E1', 'SHK'), OrderType.GuardArea, { x: HOME.x + 5, y: HOME.y });
    }
    turns.doGameTurn(0);
}
replay.finish(game.currentTick - 1);
const text = replay.serialize();
writeFileSync(file, text);
say(`${name}: ${text.length} letters, ${replay.actionRecords.length} orders, ${replay.hashCheckpoints.length} checkpoints, last hash ${game.getHash()}`);
say(game.getCombatants().map((player: any) => `${player.name} has ${player.getOwnedObjects().map((object: any) => object.name).sort().join(' ')} and lost ${player.getUnitsLost()}`).join('\n'));
say([...news].map(([kind, count]) => `${count} ${kind}`).join(', '));
