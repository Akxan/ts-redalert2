import { describe, expect, test } from 'bun:test';
import { DIRECTIONS, findWall } from '@/game/breach/findCut';
import { Islands } from '@/game/map/Islands';
import { Terrain } from '@/game/map/Terrain';
import { Prng } from '@/game/Prng';
import { SpeedType } from '@/game/type/SpeedType';
import { type Graph, Graph as WayGraph, type GraphNode } from '@/util/Graph';
import { at, bomb, hasWay } from './breachKit';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';
import type { Landscape } from './landscape';

const breakable = { breakableTerrain: true };
const KINDS = Object.values(SpeedType).filter((speed): speed is SpeedType => typeof speed !== 'string' && speed !== SpeedType.Winged).flatMap((speed) => [[speed, false], [speed, true]] as const);
/** Hills, a valley, a coast with water and boulders in a gap. */
const LAND: Landscape = {
    size: 40, isWater: (x) => x < 26, level: (x, y) => x < 26 ? 0 : 4 * Number(x > 44 && x < 52 && Math.abs(y - 40) > 1) + 4 * Number(Math.max(Math.abs(x - 34), Math.abs(y - 34)) < 5),
    overlays: [{ name: 'TROCK01', rx: 47, ry: 39 }, { name: 'TROCK04', rx: 47, ry: 40 }, { name: 'TROCK02', rx: 47, ry: 41 }], terrain: [{ name: 'BOXES01', rx: 40, ry: 45 }, { name: 'TREE01', rx: 40, ry: 47 }],
};
const NEIGHBOURS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
/** Which cells hang together, by a plain search over the ways of the graph. */
function countPieces(graph: Graph<any>): Map<string, number> {
    const pieces = new Map<string, number>();
    let next = 0;
    graph.forEachNode((start) => {
        if (pieces.has(start.id)) {
            return;
        }
        const open = [start];
        pieces.set(start.id, next);
        for (let node = open.pop(); node; node = open.pop()) {
            for (const neighbor of node.neighbors) {
                if (!pieces.has(neighbor.id)) {
                    pieces.set(neighbor.id, next);
                    open.push(neighbor);
                }
            }
        }
        next++;
    });
    return pieces;
}
/** Two ways of numbering say the same when every number of the one stands for one number of the other. */
function isSamePartition(graph: Graph<any>, find: (node: GraphNode<any>) => number | undefined): boolean {
    const pieces = countPieces(graph), numbers = new Map<number, number>(), others = new Map<number, number>();
    let isSame = true;
    graph.forEachNode((node) => {
        const piece = pieces.get(node.id)!, number = find(node);
        if (number === undefined) {
            isSame = false;
            return;
        }
        isSame &&= (numbers.get(piece) ?? number) === number && (others.get(number) ?? piece) === piece;
        numbers.set(piece, number);
        others.set(number, piece);
    });
    return isSame;
}
/** The way finding must know exactly what it would know if it looked at the whole map again. */
function expectSameAsNew({ game }: HeadlessMatch): void {
    const { tiles, theaterType, mapBounds, tileOccupation, rules, islands } = game.map.terrain as any;
    const fresh = new Terrain(tiles, theaterType, mapBounds, tileOccupation, rules);
    for (const [speed, isInfantry] of KINDS) {
        const graph = game.map.terrain.computePassabilityGraph(speed, isInfantry), other = fresh.computePassabilityGraph(speed, isInfantry), differences: string[] = [];
        const name = `${SpeedType[speed]} ${isInfantry}`;
        expect([name, graph.getNodeCount()]).toEqual([name, other.getNodeCount()]);
        other.forEachNode((node) => {
            const links = [...graph.getNode(node.id)?.neighbors ?? []].map(({ id }) => id).sort().join(' ');
            if (links !== [...node.neighbors].map(({ id }) => id).sort().join(' ')) {
                differences.push(node.id);
            }
        });
        expect([name, differences]).toEqual([name, []]);
        expect([name, isSamePartition(graph, (node) => islands.get(graph).find(node.data.islandId))]).toEqual([name, true]);
    }
    fresh.dispose();
}
/** Hits a wall, a slope or a boulder anywhere on the map. */
function bombAnywhere(match: HeadlessMatch, random: Prng): void {
    const { plan } = (match.game.breachTrait as any).excavation, tiles = match.game.map.tiles.getAll() as any[];
    for (let i = 0; i < 500; i++) {
        const { rx, ry } = tiles[random.generateRandomInt(0, tiles.length - 1)];
        if (plan.changed.get(plan.indexOf(rx, ry))?.loose || match.game.breachTrait!.describe(match.game.map.tiles.getByMapCoords(rx, ry) as any) || DIRECTIONS.some((direction) => findWall(plan, rx, ry, direction))) {
            bomb(match, at(rx, ry), random.generateRandomInt(1, 4) * 500, random.generateRandomInt(0, 2));
            return;
        }
    }
}

describe('islands of the way finding', () => {
    /** Opens and closes cells of a grid and compares the pieces with a plain count each time. */
    const change = (size: number, isOpenFirst: (x: number, y: number) => boolean, pick: (random: Prng, round: number) => (readonly [x: number, y: number, isOpen: boolean])[]) => {
        const random = Prng.factory('islands', 1), graph = new WayGraph<{ islandId?: number }>(), islands = new Islands(1), id = (x: number, y: number) => `${x}_${y}`;
        const isOpen = Array.from({ length: size * size }, () => false), at = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && isOpen[x + y * size];
        const cells = Array.from({ length: size * size }, (_, i) => [i % size, Math.floor(i / size), isOpenFirst(i % size, Math.floor(i / size))] as const);
        let most = 0;
        for (let round = 0; round < 400; round++) {
            const changed = (round ? pick(random, round) : [...cells]).map((cell) => ({ cell, place: random.generateRandomInt(0, 1e6) })).sort((a, b) => a.place - b.place).map(({ cell }) => cell);
            const lost = changed.flatMap(([x, y]) => [...graph.getNode(id(x, y))?.neighbors ?? []]), touched = new Set<GraphNode<{ islandId?: number }>>();
            changed.forEach(([x, y, isOpenNow]) => {
                graph.removeNode(id(x, y));
                isOpen[x + y * size] = isOpenNow;
            });
            changed.filter(([x, y]) => at(x, y)).forEach(([x, y]) => {
                const node = graph.getNode(id(x, y)) ?? graph.addNode(id(x, y), {});
                touched.add(node);
                NEIGHBOURS.filter(([dx, dy]) => at(x + dx, y + dy)).forEach(([dx, dy]) => {
                    const other = graph.getNode(id(x + dx, y + dy)) ?? graph.addNode(id(x + dx, y + dy), {});
                    node.addLink(other);
                    touched.add(other);
                });
            });
            // The old ones first, as the way finding does it: they lead away from the change.
            islands.repair(new Set([...lost.filter((node) => graph.getNode(node.id) === node), ...touched]));
            expect([round, isSamePartition(graph, (node) => islands.find(node.data.islandId))]).toEqual([round, true]);
            most = Math.max(most, new Set(countPieces(graph).values()).size);
        }
        return most;
    };
    test('are the same as counted anew after any number of changes', () => {
        // Now more and now less of it is open, so that pieces grow together and fall apart.
        const SIZE = 24, most = change(SIZE, () => false, (random, round) => Array.from({ length: random.generateRandomInt(1, 30) }, () =>
            [random.generateRandomInt(0, SIZE - 1), random.generateRandomInt(0, SIZE - 1), random.generateRandomInt(0, 99) < (round % 40 < 20 ? 75 : 45)] as const));
        expect(most).toBeGreaterThan(5);
    });
    test('grow together when a way opens between two wide lands, and fall apart when the last one closes', () => {
        const SIZE = 40, isLand = (x: number) => x < 19 || x > 20, most = change(SIZE, isLand, (random) => {
            const top = random.generateRandomInt(0, SIZE - 9), width = random.generateRandomInt(1, 9), left = random.generateRandomInt(14, 19), isOpenNow = random.generateRandomInt(0, 9) < 3;
            // A good part of the land beside it is worked out anew as well, as under a fallen cliff.
            return Array.from({ length: width * 8 }, (_, i) => [left + i % 8, top + Math.floor(i / 8), isOpenNow || isLand(left + i % 8)] as const);
        });
        expect(most).toBeGreaterThanOrEqual(2);
    });
    test.skipIf(!hasGameFiles)('low and high ground are one land right after the first piece of a long cliff has fallen', async () => {
        const match = await startMatch('mp03t4.map', breakable, {}, { size: 48, level: (x) => Number(x >= 48) * 4 });
        match.step(1);
        match.game.map.terrain.computeAllPassabilityGraphs();
        bomb(match, at(48, 48));
        match.step(1);
        expectSameAsNew(match);
        expect(hasWay(match, at(42, 48), at(56, 48), SpeedType.Track)).toBe(true);
    }, 60000);
    test.skipIf(!hasGameFiles)('the ways do not depend on when somebody asks for them, or two computers would go on with different matches', async () => {
        const [asked, quiet] = await Promise.all([0, 1].map(async () => {
            const match = await startMatch('mp03t4.map', breakable, {}, LAND);
            match.step(1);
            match.game.map.terrain.computeAllPassabilityGraphs();
            return { match, random: Prng.factory('asked', 1) };
        }));
        for (let round = 0; round < 8; round++) {
            for (let i = 0; i < 6; i++) {
                [asked, quiet].forEach(({ match, random }) => {
                    bombAnywhere(match, random);
                    match.step(1);
                });
                asked.match.game.map.terrain.computeAllPassabilityGraphs();
            }
            // The search looks at the neighbours of a cell in the order in which they are kept.
            const [ways, others] = [asked, quiet].map(({ match }) => KINDS.map(([speed, isInfantry]) => {
                const lines: string[] = [];
                match.game.map.terrain.computePassabilityGraph(speed, isInfantry).forEachNode((node) => lines.push(`${node.id}: ${[...node.neighbors].map(({ id }) => id).join(' ')}`));
                return lines.sort();
            }));
            KINDS.forEach(([speed, isInfantry], kind) => expect([round, SpeedType[speed], isInfantry, ways[kind].filter((line, i) => line !== others[kind][i])]).toEqual([round, SpeedType[speed], isInfantry, []]));
        }
        expect(asked.match.game.breachTrait!.cuts.length).toBeGreaterThan(5);
        expect(asked.match.game.getHash()).toBe(quiet.match.game.getHash());
    }, 240000);
    test.skipIf(!hasGameFiles)('ways and islands stay right while the whole land breaks down', async () => {
        for (const [seed, map, land] of [['a', 'mp03t4.map', LAND], ['b', 'mp03t4.map', undefined], ['c', 'mp15s4.map', undefined]] as const) {
            const match = await startMatch(map, breakable, {}, land), random = Prng.factory(seed, 1);
            match.step(1);
            match.game.map.terrain.computeAllPassabilityGraphs();
            for (let i = 0; i < 90; i++) {
                bombAnywhere(match, random);
                match.step(1);
                // Now and then a unit asks, now and then only after several collapses.
                match.game.map.terrain.computePassabilityGraph(...KINDS[random.generateRandomInt(0, KINDS.length - 1)]);
                if (i % 30 === 29) {
                    expectSameAsNew(match);
                }
            }
            expect(match.game.breachTrait!.cuts.length).toBeGreaterThan(10);
        }
    }, 240000);
});
