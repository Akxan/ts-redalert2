import { describe, expect, test } from 'bun:test';
import { findLiquid, hasPuddle } from '@/game/conduction/findLiquid';
import { findPath } from '@/game/conduction/findPath';
import { type ConductionStep, Liquid } from '@/game/event/ConductionEvent';
import { getPuddleRank } from '@/game/weather/hollows';
import { createLand, drawPath } from './conductionFixture';

function run(rows: string[], [rx, ry]: [number, number], wetness = 0): ConductionStep[] {
    const land = createLand(rows);
    return findPath(land.tiles.getByMapCoords(rx, ry)!, land, wetness);
}
const show = (rows: string[], from: [number, number], wetness = 0) => drawPath(run(rows, from, wetness), rows[0].length, rows.length);
const fill = (letter: string, width: number, height = width) => Array.from({ length: height }, () => letter.repeat(width));

describe('the way of the current through water', () => {
    test('it runs four steps in every direction and gets weaker', () => {
        expect(show(fill('~', 11), [5, 5])).toEqual([
            ' .  .  .  .  .  .  .  .  .  .  .',
            ' .  6  6  6  6  6  6  6  6  6  .',
            ' .  6 12 12 12 12 12 12 12  6  .',
            ' .  6 12 25 25 25 25 25 12  6  .',
            ' .  6 12 25 45 45 45 25 12  6  .',
            ' .  6 12 25 45 60 45 25 12  6  .',
            ' .  6 12 25 45 45 45 25 12  6  .',
            ' .  6 12 25 25 25 25 25 12  6  .',
            ' .  6 12 12 12 12 12 12 12  6  .',
            ' .  6  6  6  6  6  6  6  6  6  .',
            ' .  .  .  .  .  .  .  .  .  .  .',
        ]);
    });

    test('an island parts it, and it closes again behind', () => {
        expect(show([
            '^^^^^^^^^',
            '^~~~~~~~^',
            '^~...~~~^',
            '^~...~~~^',
            '^~...~~~^',
            '^~~~~~~~^',
            '^^^^^^^^^',
        ], [1, 3])).toEqual([
            ' .  .  .  .  .  .  .  .  .',
            ' . 25 25 12  6  .  .  .  .',
            ' . 45  .  .  .  .  .  .  .',
            ' . 60  .  .  .  .  .  .  .',
            ' . 45  .  .  .  .  .  .  .',
            ' . 25 25 12  6  .  .  .  .',
            ' .  .  .  .  .  .  .  .  .',
        ]);
    });

    test('it follows a river of one cell and jumps over the corner of two cells', () => {
        expect(show([
            '~.......',
            '.~......',
            '..~~~...',
            '.....~..',
            '....~...',
        ], [2, 2])).toEqual([
            '25  .  .  .  .  .  .  .',
            ' . 45  .  .  .  .  .  .',
            ' .  . 60 45 25  .  .  .',
            ' .  .  .  .  . 12  .  .',
            ' .  .  .  .  6  .  .  .',
        ]);
    });

    test('it ends at the edge of the map and does not come in again at the other side', () => {
        expect(show(fill('~', 9, 4), [0, 0])).toEqual([
            '60 45 25 12  6  .  .  .  .',
            '45 45 25 12  6  .  .  .  .',
            '25 25 25 12  6  .  .  .  .',
            '12 12 12 12  6  .  .  .  .',
        ]);
        expect(show(fill('~', 9, 4), [8, 3])).toEqual([
            ' .  .  .  .  6 12 12 12 12',
            ' .  .  .  .  6 12 25 25 25',
            ' .  .  .  .  6 12 25 45 45',
            ' .  .  .  .  6 12 25 45 60',
        ]);
    });

    test('it runs down rapids but not down a fall', () => {
        expect(show(['W~ss~~W'], [1, 0])).toEqual([' . 60 45 25 12  6  .']);
        expect(show(['~~W'], [2, 0])).toEqual([' .  . 60']);
    });

    test('it runs below bridges and docks', () => {
        expect(show(['~uy~~'], [0, 0])).toEqual(['60 45 25 12  6']);
    });

    test('every step names where it came from, the hit comes first', () => {
        const path = run(fill('~', 9), [4, 4]);
        expect(path).toHaveLength(81);
        expect(path[0]).toMatchObject({ from: -1, steps: 0, share: 0.6, liquid: Liquid.Water, tile: { rx: 4, ry: 4 } });
        path.slice(1).forEach((step, i) => {
            const source = path[step.from];
            expect(step.from).toBeLessThanOrEqual(i);
            expect(step.steps).toBe(source.steps + 1);
            expect(step.share).toBeLessThanOrEqual(source.share);
            expect(Math.max(Math.abs(step.tile.rx - source.tile.rx), Math.abs(step.tile.ry - source.tile.ry))).toBe(1);
        });
        expect(new Set(path.map(({ tile }) => tile)).size).toBe(81);
    });

    test('dry land costs one look at one cell', () => {
        const land = createLand(fill('.', 9)), looks: string[] = [], { getByMapCoords } = land.tiles;
        land.tiles.getByMapCoords = (rx: number, ry: number) => {
            looks.push(`${rx} ${ry}`);
            return getByMapCoords(rx, ry);
        };
        expect(findPath(getByMapCoords(4, 4)!, land, 0)).toEqual([]);
        expect(looks).toEqual([]);
    });
});

describe('the way of the current over wet ground', () => {
    test('the shore is always wet, the beach behind it and everything else is dry', () => {
        const rows = [
            '~~~~~~',
            '~~~~~~',
            'bbb^bb',
            'bbbbbb',
            '......',
        ];
        // Into the shore: a weaker start, and in the water it goes on with what is left.
        expect(show(rows, [1, 2])).toEqual([
            '25 25 25 25 12  6',
            '40 40 40 25 12  6',
            '22 40 22  .  .  .',
            ' .  .  .  .  .  .',
            ' .  .  .  .  .  .',
        ]);
        // Into the water: the shore takes less of it.
        expect(show(rows, [1, 1])).toEqual([
            '45 45 45 25 12  6',
            '45 60 45 25 12  6',
            '22 22 22  .  .  .',
            ' .  .  .  .  .  .',
            ' .  .  .  .  .  .',
        ]);
    });

    test('soaked open ground carries it two steps, whatever sheds the water does not', () => {
        // Rank 0 to 74 has a puddle on soaked ground: all others are covered with rock here to see the shape.
        const rows = fill('.', 24).map((row, ry) => [...row].map((_, rx) => getPuddleRank(rx, ry) < 75 ? '.' : '^').join(''));
        const path = run(rows, findPuddle(100), 100);
        expect(Math.max(...path.map(({ steps }) => steps))).toBe(2);
        expect(path.length).toBeLessThanOrEqual(25);
        expect(path.every(({ steps, share, liquid }) => liquid === Liquid.Wet && share === [0.4, 0.22, 0.1][steps])).toBe(true);
        const [rx, ry] = findPuddle(100);
        for (const letter of ['^', '/', '#', 'h', 'n']) {
            expect(run(fill('.', 24).map((row, y) => y === ry ? row.slice(0, rx) + letter + row.slice(rx + 1) : row), [rx, ry], 100)).toEqual([]);
        }
        for (const letter of ['=', '$', 'b']) {
            expect(run(fill('.', 24).map((row, y) => y === ry ? row.slice(0, rx) + letter + row.slice(rx + 1) : row), [rx, ry], 100)[0].share).toBe(0.4);
        }
    });

    test('from a puddle into water and back it goes on with what is left', () => {
        const [rx, ry] = findPuddle(100);
        const rows = fill('^', 24);
        const put = (x: number, y: number, letter: string) => { rows[y] = rows[y].slice(0, x) + letter + rows[y].slice(x + 1); };
        put(rx, ry, '.');
        [1, 2, 3, 4, 5].forEach((step) => put(rx + step, ry, '~'));
        expect(run(rows, [rx, ry], 100).map(({ share, liquid }) => [share, liquid])).toEqual([
            [0.4, Liquid.Wet], [0.4, Liquid.Water], [0.25, Liquid.Water], [0.12, Liquid.Water], [0.06, Liquid.Water],
        ]);
        expect(run(rows, [rx + 1, ry], 100).find(({ liquid }) => liquid === Liquid.Wet)?.share).toBe(0.22);
        expect(run(rows, [rx + 2, ry], 100).find(({ liquid }) => liquid === Liquid.Wet)?.share).toBe(0.1);
        expect(run(rows, [rx + 3, ry], 100).find(({ liquid }) => liquid === Liquid.Wet)).toBeUndefined();
    });

    test('of two ways with as many steps it takes the stronger one', () => {
        // The last water is two steps from the hit, over the shore and over water. Whoever is asked first must not matter.
        const shoreFirst = ['^~^', '~b~', '^^^'], waterFirst = ['^b^', '~~~', '^^^'];
        expect(show(shoreFirst, [0, 1])).toEqual([' . 45  .', '60 22 25', ' .  .  .']);
        expect(show(waterFirst, [0, 1])).toEqual([' . 22  .', '60 45 25', ' .  .  .']);
        for (const rows of [shoreFirst, waterFirst]) {
            const path = run(rows, [0, 1]), last = path.find(({ tile }) => tile.rx === 2)!;
            expect(path[last.from]).toMatchObject({ share: 0.45, liquid: Liquid.Water });
        }
    });

    test('puddles stand in the hollows of the ground, more of them the wetter it is', () => {
        const count = (wetness: number) => {
            let puddles = 0;
            for (let ry = 0; ry < 100; ry++) {
                for (let rx = 0; rx < 100; rx++) {
                    puddles += hasPuddle({ rx, ry }, wetness) ? 1 : 0;
                }
            }
            return puddles / 100;
        };
        expect([0, 20, 39].map(count)).toEqual([0, 0, 0]);
        expect(count(40)).toBeWithin(27, 33);
        expect(count(60)).toBeWithin(42, 48);
        expect(count(80)).toBeWithin(57, 63);
        expect(count(100)).toBeWithin(72, 78);
        // A puddle that is there stays there while it gets wetter.
        for (let rx = 0; rx < 200; rx++) {
            for (let wetness = 40; wetness < 100; wetness++) {
                expect(hasPuddle({ rx, ry: 7 }, wetness) && !hasPuddle({ rx, ry: 7 }, wetness + 1)).toBe(false);
            }
        }
        // The same numbers in every version, or old recordings would go another way.
        expect([[0, 0], [1, 0], [0, 1], [63, 57], [255, 255], [400, 13]].map(([rx, ry]) => getPuddleRank(rx, ry))).toEqual(RANKS);
    });

    test('no puddle below 40, below a bridge, in a house', () => {
        const [rx, ry] = findPuddle(40);
        const liquidOn = (letter: string, wetness: number) => {
            const land = createLand(fill(letter, rx + 1, ry + 1));
            return findLiquid(land.tiles.getByMapCoords(rx, ry)!, land, wetness);
        };
        expect([39, 40, 100].map((wetness) => liquidOn('.', wetness))).toEqual([undefined, Liquid.Wet, Liquid.Wet]);
        expect(['h', 'n', '^', '/', '#'].map((letter) => liquidOn(letter, 100))).toEqual(Array(5).fill(undefined));
        expect(['=', '$'].map((letter) => liquidOn(letter, 40))).toEqual([Liquid.Wet, Liquid.Wet]);
        expect(['~', 'u', 'y'].map((letter) => liquidOn(letter, 0))).toEqual(Array(3).fill(Liquid.Water));
    });
});
const RANKS = [34, 47, 16, 79, 35, 63];
/** A cell with a puddle at this wetness, with room around it. */
function findPuddle(wetness: number): [number, number] {
    for (let ry = 6; ry < 100; ry++) {
        for (let rx = 6; rx < 14; rx++) {
            if (hasPuddle({ rx, ry }, wetness)) {
                return [rx, ry];
            }
        }
    }
    throw new Error(`No puddle at ${wetness}`);
}
