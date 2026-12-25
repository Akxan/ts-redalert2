import { afterEach, describe, expect, test } from 'bun:test';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { ModelPlaces } from '@/engine/vfx/core/ModelPlaces';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { Blast } from '@/engine/vfx/core/VfxSignals';
import { Signal } from '@/engine/vfx/core/Signal';
import { MapPictures } from '@/engine/vfx/fire/match/MapPictures';
import { diesInFlames, isAlight } from '@/engine/vfx/fire/match/matchFires';
import { drawSkeleton } from '@/engine/vfx/fire/tree/branches';
import { encodeBurn } from '@/engine/vfx/fire/tree/burnPainter';
import { BurningTree } from '@/engine/vfx/fire/tree/BurningTree';
import { CLIMB_END, createCharMap, getMoment } from '@/engine/vfx/fire/tree/charMap';
import { type TreeFigure, TreeFires } from '@/engine/vfx/fire/tree/TreeFires';
import { TreePush } from '@/engine/vfx/wreck/match/TreePush';
import { bush, conifer, createTree, draw, leafyTree } from './fireFixture';
import { createObject, expectNoErrors, TILE } from './wreckFixture';

afterEach(expectNoErrors);

describe('the way a picture of a tree burns', () => {
    const readMap = (picture: ReturnType<typeof draw>, footX = picture.width / 2) => {
        const { canvas, spots } = createCharMap(picture, footX, picture.height, new VfxRandom(7));
        const at = (x: number, y: number) => ({ step: (canvas.get(x, y) & 63) - 1, wood: canvas.get(x, y) >> 6 });
        return { canvas, spots, at };
    };
    const averageStep = ({ at }: ReturnType<typeof readMap>, picture: ReturnType<typeof draw>, from: number, to: number) => {
        let sum = 0;
        let count = 0;
        for (let y = from; y < to; y++) {
            for (let x = 0; x < picture.width; x++) {
                if (picture.get(x, y)) {
                    sum += at(x, y).step;
                    count++;
                }
            }
        }
        return sum / count;
    };

    test('climbs from the foot to the top and reaches every pixel', () => {
        const picture = leafyTree();
        const map = readMap(picture);
        expect(averageStep(map, picture, 52, 60)).toBeLessThan(10);
        expect(averageStep(map, picture, 20, 25)).toBeGreaterThan(20);
        expect(averageStep(map, picture, 0, 5)).toBeGreaterThan(45);
        for (let y = 0; y < picture.height; y++) {
            for (let x = 0; x < picture.width; x++) {
                expect(map.canvas.get(x, y) > 0).toBe(picture.get(x, y) > 0 || map.at(x, y).wood > 0);
            }
        }
        expect(getMoment(62)).toBeCloseTo(CLIMB_END);
    });

    test('puts flames on the tree in the order in which they catch', () => {
        for (const picture of [leafyTree(), conifer(), bush()]) {
            const { spots } = readMap(picture);
            expect(spots.length).toBeGreaterThanOrEqual(5);
            expect(spots.length).toBeLessThanOrEqual(30);
            expect(spots.map(({ from }) => from)).toEqual(spots.map(({ from }) => from).sort((a, b) => a - b));
            expect(spots[0].from).toBeLessThan(0.08);
            for (const { x, y } of spots) {
                expect(picture.get(x + picture.width / 2, picture.height - y)).toBeGreaterThan(0);
            }
        }
    });

    test('leaves trunk and branches, but no leaves', () => {
        const picture = leafyTree();
        const { wood, crownEnd } = drawSkeleton({ ...picture, width: 40, height: 60, isFilled: (x, y) => picture.get(x, y) > 0 }, 20, new VfxRandom(3));
        expect(crownEnd).toBeGreaterThan(34);
        expect([18, 19, 20, 21].map((x) => wood.get(x, 50) > 0)).toEqual([true, true, true, true]);
        let share = 0;
        for (let i = 0; i < 40 * crownEnd; i++) {
            share += wood.get(i % 40, Math.floor(i / 40)) ? 1 / (40 * crownEnd) : 0;
        }
        expect(share).toBeGreaterThan(0.05);
        expect(share).toBeLessThan(0.35);
    });

    test('gives a conifer one trunk with branches on both sides and a bush none', () => {
        const skeleton = (picture: ReturnType<typeof draw>) =>
            drawSkeleton({ width: picture.width, height: picture.height, isFilled: (x, y) => picture.get(x, y) > 0 }, picture.width / 2, new VfxRandom(3));
        const { wood } = skeleton(conifer());
        const middle = Array.from({ length: 40 }, (_, y) => [13, 14, 15, 16].some((x) => wood.get(x, y + 12)));
        expect(middle.every(Boolean)).toBe(true);
        const sides = [0, 0];
        for (let y = 10; y < 52; y++) {
            for (let x = 0; x < 30; x++) {
                if (wood.get(x, y) && Math.abs(x - 14.5) > 4) {
                    sides[x < 14 ? 0 : 1]++;
                }
            }
        }
        expect(Math.min(...sides)).toBeGreaterThan(10);
        expect(skeleton(bush()).crownEnd).toBe(18);
    });

    test('gets along with pictures of any size', () => {
        for (const picture of [draw(1, 1, () => true), draw(3, 90, () => true), draw(90, 3, () => true)]) {
            expect(readMap(picture).spots).toHaveLength(5);
        }
        for (const picture of [draw(0, 0, () => false), draw(1, 1, () => false), draw(20, 60, () => false)]) {
            expect(readMap(picture).spots).toEqual([]);
        }
    });

    test('is passed to the painter in one number', () => {
        expect(encodeBurn(0, 0)).toBe(0);
        expect(encodeBurn(1, 0)).toBeCloseTo(0.8);
        expect(encodeBurn(2, 0)).toBeCloseTo(0.8);
        expect(encodeBurn(1, 1)).toBeCloseTo(1);
    });
});

describe('BurningTree', () => {
    const create = () => new BurningTree(3, 4, 0, 0, 0, 50);
    const run = (tree: BurningTree, seconds: number) => {
        let landings = 0;
        for (let i = 0; i < seconds * 60; i++) {
            landings += tree.update(1 / 60) ? 1 : 0;
        }
        return landings;
    };

    test('follows the fire of the match without jumps', () => {
        const tree = create();
        expect(tree).toMatchObject({ rx: 3, ry: 4, burning: 0, charred: 0, fall: 0, glow: 0, isStump: false });
        tree.burnTo(0.5);
        expect(tree.burnt).toBe(0);
        tree.update(1 / 60);
        expect(tree.burnt).toBeLessThan(0.05);
        run(tree, 3);
        expect(tree.burnt).toBeCloseTo(0.5, 2);
        expect(tree.burning).toBe(1);
        expect(tree.isBare).toBe(false);
        // An older step that arrives late changes nothing.
        tree.burnTo(0.1);
        run(tree, 3);
        expect(tree.burnt).toBeCloseTo(0.5, 2);
        tree.burnTo(0.95);
        run(tree, 3);
        expect(tree.isBare).toBe(true);
        expect(tree.burning).toBeLessThan(0.5);
        expect(tree.charred).toBe(1);
    });

    test('goes out in the rain, stays black and can catch fire again', () => {
        const tree = create();
        tree.burnTo(0.5);
        run(tree, 3);
        tree.douse();
        run(tree, 1);
        expect(tree.burning).toBeWithin(0.3, 0.8);
        expect(tree.quenched).toBeWithin(0.2, 0.7);
        run(tree, 2);
        expect(tree.burning).toBe(0);
        expect(tree.burnt).toBeCloseTo(0.5, 2);
        tree.burnTo(0.6);
        run(tree, 3);
        expect(tree.burning).toBe(1);
        // A shell fells it afterwards, no flames are left on the ground.
        tree.douse();
        run(tree, 3);
        tree.topple(1, 0, 1);
        run(tree, 6);
        expect(tree.burning).toBe(0);
        expect(tree.glow).toBe(0);
    });

    test('falls faster and faster, lands once, glows and goes to dust', () => {
        const tree = create();
        tree.burnTo(1);
        run(tree, 4);
        tree.topple(0.6, 0.8, 0.5);
        tree.topple(1, 0, 0.5);
        expect(tree).toMatchObject({ fallX: 0.6, fallZ: 0.8, isFalling: true });
        run(tree, 0.2);
        const early = tree.lean;
        run(tree, 0.2);
        expect(tree.lean - early).toBeGreaterThan(early - 0.04);
        expect(run(tree, 3)).toBe(1);
        expect(tree).toMatchObject({ fall: 1, isFalling: false, hasLanded: true, isStump: false });
        expect(tree.glow).toBeGreaterThan(0.7);
        run(tree, 14);
        expect(tree.isStump).toBe(true);
        run(tree, 15);
        expect(tree.glow).toBe(0);
        expect(tree.isGone).toBe(false);
        run(tree, 220);
        expect(tree.isGone).toBe(true);
    });

    test('burns to its end on the ground when it falls too early', () => {
        const tree = create();
        tree.flareUp(0.3);
        tree.topple(1, 0, 1.2);
        run(tree, 2.5);
        expect(tree.hasLanded).toBe(true);
        expect(tree.burning).toBeGreaterThan(0.9);
        run(tree, 4);
        expect(tree.burnt).toBe(1);
        expect(tree.burning).toBe(0);
    });

    test('lies there green for a long time after a shell', () => {
        const tree = create();
        tree.topple(1, 0, 1.2);
        run(tree, 60);
        expect(tree).toMatchObject({ burning: 0, charred: 0, glow: 0, fall: 1, isStump: false });
        run(tree, 30);
        expect(tree.isStump).toBe(true);
    });
});

describe('TreeFires', () => {
    const createFires = () => {
        const log: string[] = [];
        const note = (what: string) => ({ object }: TreeFigure) => log.push(`${what} ${object.name}`);
        const fires = new TreeFires({ random: new VfxRandom(5), models: new ModelPlaces() } as any, { caughtFire: note('fire'), broke: note('broke'), landed: note('landed') });
        const run = (seconds: number) => {
            for (let i = 0; i < seconds * 30; i++) {
                fires.update(1 / 30);
            }
        };
        return { fires, log, run };
    };

    test('knows every tree by its cell and tells what happens to it once', () => {
        const { fires, log, run } = createFires();
        const tree = createTree(5, 6, 'A');
        expect(fires.at(5, 6)).toBeUndefined();
        fires.burn(tree, 0);
        fires.burn(tree, 0.5);
        run(2);
        expect(log).toEqual(['fire A']);
        expect(fires.count).toBe(1);
        expect(fires.at(5, 6)!.tree).toMatchObject({ rx: 5, ry: 6, x: 5.5 * TILE, z: 6.5 * TILE });
        fires.fell(tree, { dirX: 1, dirZ: 0, isHot: true });
        fires.fell(tree, { dirX: 0, dirZ: 1, isHot: true });
        run(4);
        expect(log).toEqual(['fire A', 'broke A', 'broke A', 'landed A']);
        expect(fires.at(5, 6)!.tree.fallX).toBe(1);
    });

    test('is as black as it should be when somebody looks at it late', () => {
        const { fires } = createFires();
        const tree = createTree(5, 6);
        fires.burn(tree, 0.8);
        expect(fires.at(5, 6)!.tree.burnt).toBe(0.8);
    });

    test('keeps the state of trees that others draw, without events', () => {
        const { fires, log, run } = createFires();
        fires.fell(createTree(5, 6, 'A'), { dirX: 0, dirZ: 1, isElsewhere: true });
        run(3);
        expect(log).toEqual([]);
        expect(fires.at(5, 6)).toMatchObject({ isElsewhere: true, picture: undefined });
        expect(fires.at(5, 6)!.tree).toMatchObject({ fallZ: 1, fall: 1, burning: 0 });
        // A tree that burnt stays with the fire, whatever kills it.
        fires.burn(createTree(7, 7, 'B'), 0.4);
        fires.fell(createTree(7, 7, 'B'), { dirX: 0, dirZ: 1, isElsewhere: true });
        expect(log).toEqual(['fire B', 'broke B']);
    });

    test('forgets a stump first when there are too many', () => {
        const { fires, run } = createFires();
        fires.burn(createTree(1, 1), 0.1);
        fires.fell(createTree(2, 1), { dirX: 1, dirZ: 0, isElsewhere: true });
        run(100);
        expect(fires.at(2, 1)!.tree.isStump).toBe(true);
        for (let i = 0; i < 159; i++) {
            fires.burn(createTree(i % 20, 5 + Math.floor(i / 20)), 0.1);
        }
        expect(fires.count).toBe(160);
        expect(fires.at(1, 1)).toBeDefined();
        expect(fires.at(2, 1)).toBeUndefined();
        fires.burn(createTree(1, 20), 0.1);
        expect(fires.count).toBe(160);
        expect(fires.at(1, 1)).toBeUndefined();
        run(1);
        fires.clear();
        expect(fires.count).toBe(0);
    });

    test('lets go of a stump after some minutes', () => {
        const { fires, run } = createFires();
        fires.fell(createTree(2, 1), { dirX: 1, dirZ: 0, isHot: true });
        run(200);
        expect(fires.count).toBe(1);
        run(70);
        expect(fires.count).toBe(0);
    });
});

describe('the way a tree falls', () => {
    const tree = createTree(10, 10);
    const [x, z] = [10.5 * TILE, 10.5 * TILE];
    const createPush = () => {
        const signal = new Signal<Blast>();
        const push = new TreePush(signal);
        const blast = (extra: Partial<Blast>) => signal.emit({ x, y: 0, z, power: 1, kind: 'shell', ...extra } as Blast);
        return { push, blast };
    };

    test('is away from the explosion, not from the gun', () => {
        const { push, blast } = createPush();
        const attacker = { obj: createObject('Vehicle', 10.5, 20) };
        expect(push.find(tree, attacker)).toEqual({ dirX: 0, dirZ: -1 });
        blast({ x: x - 200 });
        expect(push.find(tree, attacker)).toEqual({ dirX: 1, dirZ: 0 });
        // The stronger one wins.
        blast({ z: z + 200, power: 3 });
        expect(push.find(tree, attacker)).toEqual({ dirX: 0, dirZ: -1 });
        push.clear();
        expect(push.find(tree, attacker)).toEqual({ dirX: 0, dirZ: -1 });
    });

    test('is not decided by explosions far away or in the trunk itself', () => {
        const { push, blast } = createPush();
        const attacker = { obj: createObject('Vehicle', 10.5, 20) };
        blast({ x: x - 900 });
        blast({ x: x - 20 });
        expect(push.find(tree, attacker)).toEqual({ dirX: 0, dirZ: -1 });
        blast({ x: x - 900, power: 9 });
        expect(push.find(tree, attacker)).toEqual({ dirX: 1, dirZ: 0 });
    });

    test('is the same for everyone who asks when nothing pushes', () => {
        const [one, other] = [createPush().push, createPush().push];
        const { dirX, dirZ } = one.find(tree, undefined);
        expect(Math.hypot(dirX, dirZ)).toBeCloseTo(1);
        expect(other.find(tree, undefined)).toEqual({ dirX, dirZ });
        expect(one.find(createTree(11, 10), undefined)).not.toEqual({ dirX, dirZ });
    });

    test('knows lightning, but only close to the tree', () => {
        const { push, blast } = createPush();
        blast({ x: x - 100 });
        blast({ x: x - 800, kind: 'electric' });
        expect(push.isStruck(tree)).toBe(false);
        blast({ x: x - 512, kind: 'electric' });
        expect(push.isStruck(tree)).toBe(true);
        push.clear();
        expect(push.isStruck(tree)).toBe(false);
    });

    test('remembers only so many explosions', () => {
        const { push, blast } = createPush();
        for (let i = 0; i < 16; i++) {
            blast({ x: x - 300 });
        }
        blast({ z: z - 100, power: 9 });
        expect(push.find(tree, undefined)).toEqual({ dirX: 1, dirZ: 0 });
    });
});

describe('fires of the match', () => {
    const tree = createTree(3, 3);
    const attack = (infDeath: InfDeathType) => ({ weapon: { warhead: { rules: { infDeath } } } });
    const flames = attack(InfDeathType.Fire);
    const alight = { treeFireTrait: { fires: [{ tree, steps: 20, stepsLeft: 3 }] } };

    test('tell which trees are alight', () => {
        expect(isAlight(tree, alight)).toBe(true);
        expect(isAlight(createTree(3, 4), alight)).toBe(false);
        expect(isAlight(tree, {})).toBe(false);
    });

    test('decide who shows the end of a tree', () => {
        expect(diesInFlames(tree, undefined, alight)).toBe(true);
        expect(diesInFlames(tree, undefined, {})).toBe(false);
        expect(diesInFlames(tree, flames, {})).toBe(true);
        expect(diesInFlames(tree, attack(InfDeathType.Nuke), {})).toBe(true);
        expect(diesInFlames(tree, attack(InfDeathType.Electro), {})).toBe(true);
        expect(diesInFlames(tree, attack(InfDeathType.Explode), {})).toBe(false);
        expect(diesInFlames(tree, { obj: tree }, {})).toBe(false);
        // Fire melts neither rocks nor signs.
        for (const name of ['SIGN01', 'TIBTRE01', undefined]) {
            expect(diesInFlames({ ...tree, name }, flames, {})).toBe(false);
        }
    });

    test('take the pictures of the map away and bring them back', () => {
        const log: string[] = [];
        const [oak, fir] = [createTree(1, 1, 'OAK'), createTree(2, 1, 'FIR')];
        const pictures = new MapPictures({ setPartVisible: (object, part, visible) => log.push(`${(object as typeof oak).name} ${part} ${visible}`) });
        pictures.hide(oak, 'main');
        pictures.hide(oak, 'main');
        pictures.hide(oak, 'shadow');
        pictures.hide(fir, 'main');
        pictures.forget(fir);
        expect(log.splice(0)).toEqual(['OAK main false', 'OAK shadow false', 'FIR main false']);
        pictures.restore();
        pictures.restore();
        expect(log).toEqual(['OAK main true', 'OAK shadow true']);
        expect(() => new MapPictures(undefined).hide(oak, 'main')).not.toThrow();
    });
});
