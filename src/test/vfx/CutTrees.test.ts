import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Figure } from '@/engine/view3d/model/Figure';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { MaterialKind } from '@/engine/view3d/model/ModelPack';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { readCorners } from '@/engine/vfx/core/pieces/PieceShape';
import { BurningTree } from '@/engine/vfx/fire/tree/BurningTree';
import type { TreeFigure } from '@/engine/vfx/fire/tree/TreeFires';
import { TreeModels } from '@/engine/vfx/fire/tree/TreeModels';
import { FallingTrees } from '@/engine/vfx/wreck/pieces/FallingTrees';
import { findRest, LYING, tipOver, Toppling } from '@/engine/vfx/wreck/pieces/Toppling';
import { cutTree } from '@/engine/vfx/wreck/skin/cutTree';
import { boxCorners, createModel, FakeModels } from './pieceFixture';

/** A trunk of 24 x 24 units that is 400 high, with a crown of leaves around its upper part. */
function createTreeModel(name = 'TREE01', { hasLeaves = true, wood = 400, crown = { half: [120, 110, 120], at: [0, 290, 0] } } = {}): LoadedModel {
    const trunk = boxCorners({ half: [12, wood / 2, 12], at: [0, wood / 2, 0] });
    const leaves = hasLeaves ? boxCorners(crown as Parameters<typeof boxCorners>[0]) : [];
    const model = createModel(name, [...trunk, ...leaves]);
    const { aPart } = model.source.attributes;
    for (let i = 0; i < aPart.count; i++) {
        aPart.array[i * 4 + 1] = i < trunk.length / 3 ? MaterialKind.Wood : MaterialKind.None;
        aPart.array[i * 4 + 2] = i < trunk.length / 3 ? 0 : 200;
    }
    return model;
}
/** Volume within a surface. Only right if it is closed and looks outwards. */
function findVolume(corners: Float32Array): number {
    let volume = 0;
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < corners.length; i += 9) {
        volume += a.fromArray(corners, i).dot(b.fromArray(corners, i + 3).cross(c.fromArray(corners, i + 6))) / 6;
    }
    return volume;
}
const heights = (corners: Float32Array) => {
    const all = Array.from({ length: corners.length / 3 }, (_, i) => corners[i * 3 + 1]);
    return [Math.min(...all), Math.max(...all)];
};

describe('a tree that is cut', () => {
    test('has a stump, a trunk and leaves that are closed again', () => {
        const { model, breaksAt, radius, height, crown, wood } = cutTree(createTreeModel());
        expect(breaksAt).toBe(46);
        expect(height).toBe(400);
        expect(wood).toBeCloseTo(1, 1);
        expect(radius).toBeGreaterThan(12);
        expect(radius).toBeLessThan(12 * Math.SQRT2);
        expect(crown.height).toBeCloseTo(290, -1);
        expect(crown.radius).toBeGreaterThan(110);
        const [stump, trunk, leaves, whole] = ['stump', 'trunk', 'leaves', ''].map((state) => readCorners(model, state));
        // The boxes of the tests look inwards.
        expect(-findVolume(stump)).toBeCloseTo(24 * 24 * 46, -4);
        expect(-findVolume(stump) - findVolume(trunk)).toBeCloseTo(24 * 24 * 400, -4);
        expect(-findVolume(leaves)).toBeCloseTo(240 * 240 * 220, -5);
        expect(stump.length + trunk.length + leaves.length).toBe(whole.length);
        // The splinters of one side do not reach far into the other.
        expect(heights(stump)[1]).toBeLessThan(46 + 24);
        expect(heights(trunk)[0]).toBeGreaterThan(46 - 24);
        expect(heights(trunk)[1]).toBeCloseTo(400, 0);
        // The crown of one that lies on the ground is closed below as well.
        const crownless = readCorners(model, 'top').length - readCorners(model, 'crown').length;
        expect(readCorners(model, 'crown').length).toBeGreaterThan(leaves.length);
        expect(crownless).toBe(trunk.length);
        expect(readCorners(model, 'wood').length).toBe(stump.length + trunk.length);
    });

    test('is closed below unless it has skirts like a fir', () => {
        const isClosed = (name: string, half: number[], y: number) => {
            const { model } = cutTree(createTreeModel(name, { wood: 100, crown: { half, at: [0, y, 0] } }));
            return readCorners(model, 'crown').length > readCorners(model, 'leaves').length;
        };
        expect(isClosed('TREE12', [240, 150, 240], 170)).toBe(true);
        expect(isClosed('TREE03', [240, 690, 240], 720)).toBe(false);
        expect(isClosed('PALM_1', [240, 100, 240], 700)).toBe(false);
    });
    test('keeps the wind in its leaves and shows raw wood only where it broke', () => {
        const { model: { source: { attributes: { aPart }, base }, range } } = cutTree(createTreeModel());
        expect(base).toBeDefined();
        const read = (state: string, byte: number) => {
            const [first, count] = range(state, 'detail');
            return Array.from({ length: count }, (_, i) => aPart.array[(first + i) * 4 + byte]);
        };
        expect(new Set(read('leaves', 2))).toEqual(new Set([200]));
        expect(new Set(read('wood', 2))).toEqual(new Set([0]));
        const isBroken = (mark: number) => ((mark >> 5) & 3) === 1;
        expect(read('leaves', 3).some(isBroken)).toBe(false);
        expect(read('stump', 3).some(isBroken)).toBe(true);
        expect(read('', 3).every((mark) => mark >= 128)).toBe(true);
    });

    test('is made only once, and a pole gives way at its foot', () => {
        const tree = createTreeModel(), pole = createTreeModel('POLE01', { hasLeaves: false });
        expect(cutTree(tree)).toBe(cutTree(tree));
        const { model, breaksAt } = cutTree(pole);
        expect(breaksAt).toBe(0);
        expect(model.range('stump', 'detail')[1]).toBe(0);
        expect(readCorners(model, 'top').length).toBe(readCorners(pole).length);
    });
});

describe('the way a trunk tips over', () => {
    const run = (motion: Toppling) => {
        let seconds = 0, landings = 0;
        while (!motion.isAtRest && seconds < 20) {
            landings += motion.update(1 / 60) ? 1 : 0;
            seconds += 1 / 60;
        }
        return { seconds, landings };
    };

    test('takes as long as a real tree of its height', () => {
        const { seconds, landings } = run(new Toppling(400, 0.4));
        expect(landings).toBe(1);
        expect(seconds).toBeGreaterThan(1.2);
        expect(seconds).toBeLessThan(3);
        expect(run(new Toppling(100, 0.4)).seconds).toBeLessThan(seconds);
    });

    test('springs back once or twice on a crown', () => {
        const motion = new Toppling(400, 0.4, 1.3, 0.2);
        let highest = 0, isDown = false;
        for (let i = 0; i < 600 && !motion.isAtRest; i++) {
            isDown = motion.update(1 / 60) || isDown;
            if (isDown) {
                highest = Math.max(highest, 1.3 - motion.lean);
            }
        }
        expect(motion.isAtRest).toBe(true);
        expect(motion.lean).toBe(1.3);
        expect(highest).toBeGreaterThan(0.005);
        expect(highest).toBeLessThan(0.2);
    });

    test('begins where it stood and ends on the ground beside the stump', () => {
        const figure = new Figure(createTreeModel(), 1, 0), tree = cutTree(figure.model), place = new THREE.Vector3(), turn = new THREE.Quaternion();
        figure.place.set(1000, 50, 2000);
        figure.face(0.7);
        tipOver(figure, tree, 1, 1, 0, 0, place, turn);
        expect(place.distanceTo(figure.place)).toBeLessThan(0.01);
        expect(turn.angleTo(figure.turn)).toBeLessThan(0.001);
        tipOver(figure, tree, 1, 1, 0, LYING, place, turn);
        const at = (height: number) => new THREE.Vector3(0, height, 0).applyQuaternion(turn).add(place);
        // The broken end lies on the ground, the top points away along x.
        expect(at(46).y - 50).toBeGreaterThan(5);
        expect(at(46).y - 50).toBeLessThan(30);
        expect(at(46).x - 1000).toBeGreaterThan(20);
        expect(at(400).x - 1000).toBeGreaterThan(350);
        expect(at(400).z).toBeCloseTo(2000);
    });

    test('ends earlier where the ground rises and when the crown is wide', () => {
        const tree = cutTree(createTreeModel()), bare = cutTree(createTreeModel('BARE_1', { hasLeaves: false }));
        expect(findRest(tree, 0)).toBeLessThan(findRest(bare, 0));
        expect(findRest(tree, 0.3)).toBeLessThan(findRest(tree, 0));
        expect(findRest(tree, -0.3)).toBeGreaterThan(findRest(tree, 0));
    });
});

/** As much of the effects as trees need. */
function createWoods() {
    const models = { TREE01: createTreeModel(), TREE02: createTreeModel('TREE02', { wood: 100 }), PC_FIR_BURNT1: createTreeModel('PC_FIR_BURNT1', { hasLeaves: false }), PC_FIR_BURNT2: createTreeModel('PC_FIR_BURNT2', { hasLeaves: false }) };
    const source = new FakeModels(models);
    const places = { version: 1, isShown: true, get: (name: string) => source.get(name), show: (model: LoadedModel) => (places.isShown ? source.show(model) : undefined), find: () => places.standing, remove: (figure: Figure) => source.remove(figure), expose: (most?: number) => source.expose(most), standing: undefined as Figure | undefined };
    const marks: any[] = [];
    const ctx = { models: places, random: new VfxRandom(3), decals: { add: (options: any) => marks.push(options) }, ground: { floorY: () => 0 }, light: { tintAt: () => 0 } } as any;
    const stand = (name: keyof typeof models) => {
        const figure = source.show(models[name]);
        figure.place.set(500, 0, 600);
        figure.scale = 1.1;
        return figure;
    };
    return { ctx, source, places, marks, stand };
}
const ART = { image: { w: [40], h: [60] }, centerX: 0, centerY: -30, height: 60, breaksAt: 9, width: 40, foliage: 'green' } as any;

describe('trees that fall in the 3D view', () => {
    test('crash down as a model and hand it on to the marks on the ground', () => {
        const { ctx, source, marks, stand } = createWoods(), trees = new FallingTrees(ctx), figure = stand('TREE01'), landings: number[][] = [];
        figure.snow = 0.7;
        trees.fell({ art: ART, row: 0, figure, x: 500, y: 0, z: 600, dirX: 0, dirZ: 1, push: 0.4, onLanded: (...at) => landings.push(at) });
        trees.update(1 / 60);
        const shown = [...source.figures].find((each) => each !== figure)!;
        expect(shown).toMatchObject({ state: 'top', scale: 1.1 });
        expect(shown.snow).toBeCloseTo(0.7);
        expect(shown.place.distanceTo(figure.place)).toBeLessThan(6);
        for (let i = 0; i < 600 && trees.count; i++) {
            trees.update(1 / 60);
        }
        expect(landings).toHaveLength(1);
        expect(landings[0][2]).toBeGreaterThan(850);
        expect(marks).toHaveLength(1);
        expect(marks[0]).toMatchObject({ isSunk: true, seconds: 80 });
        expect(marks[0].piece).toBeDefined();
        expect(marks[0].z).toBeGreaterThan(750);
        // The figure lives on in the hands of the marks.
        expect(source.figures.has(shown)).toBe(true);
    });

    test('are pictures in the classic view', () => {
        const { ctx, source, places, marks, stand } = createWoods(), trees = new FallingTrees(ctx), figure = stand('TREE01');
        places.isShown = false;
        trees.fell({ art: ART, row: 0, figure, x: 500, y: 0, z: 600, dirX: 0, dirZ: 1, push: 0.4, onLanded: () => { } });
        for (let i = 0; i < 600 && trees.count; i++) {
            trees.update(1 / 60);
        }
        expect(source.figures.size).toBe(1);
        expect(marks[0].piece).toBeUndefined();
    });
});

describe('trees that burn in the 3D view', () => {
    const burn = (name: 'TREE01' | 'TREE02') => {
        const woods = createWoods(), { ctx, places, stand } = woods, standing = stand(name), models = new TreeModels(ctx);
        const tree = new BurningTree(1, 2, 500, 0, 600, 60), figure = { object: {}, tree, phase: 0.2, isElsewhere: false, standing, version: 1 } as unknown as TreeFigure;
        places.standing = standing;
        const run = (seconds: number, isSeen = true) => {
            for (let i = 0; i < seconds * 30; i++) {
                tree.update(1 / 30);
                models.update([figure], 1 / 30, () => isSeen);
            }
        };
        const own = () => [...woods.source.figures].filter((each) => each !== standing);
        const find = (state: string) => own().find((each) => each.state === state);
        return { ...woods, models, standing, tree, figure, run, own, find };
    };

    test('lose their leaves to the fire and keep black wood', () => {
        const { tree, standing, run, find } = burn('TREE01');
        tree.burnTo(0.3);
        run(3);
        expect(standing.isReplaced).toBe(true);
        expect(find('leaves')!.eaten).toBeGreaterThan(0.2);
        expect(find('leaves')!.soot).toBeGreaterThan(0.5);
        expect(find('wood')!.eaten).toBe(0);
        expect(find('wood')!.heat).toBeGreaterThan(0.1);
        tree.burnTo(1);
        run(4);
        expect(find('leaves')).toBeUndefined();
        expect(find('wood')!.soot).toBeGreaterThan(0.9);
    });

    test('of the kind that has little wood of its own leave another skeleton of the same height', () => {
        const { tree, run, find, own } = burn('TREE02');
        tree.burnTo(0.3);
        run(3);
        expect(find('wood')!.model.name).toBe('TREE02');
        tree.burnTo(0.9);
        run(4);
        expect(find('wood')!.model.name).toMatch(/PC_FIR_BURNT/);
        expect(find('wood')!.scale * 400).toBeGreaterThan(0.85 * 1.1 * 400);
        expect(own().every(({ model }) => model.name !== 'TREE02')).toBe(true);
    });

    test('fall over their stump, crumble and are gone', () => {
        const { tree, run, find, own, models, figure, standing } = burn('TREE01');
        tree.burnTo(1);
        run(4);
        tree.topple(1, 0, 0.4);
        const stump = models.findStump(figure)!;
        expect(stump.look).toMatchObject({ state: 'stump', size: 1.1 });
        expect(stump.look.soot).toBeGreaterThan(0.8);
        run(3);
        expect(find('trunk')!.place.x).toBeGreaterThan(standing.place.x - 60);
        expect(new THREE.Vector3(0, 1, 0).applyQuaternion(find('trunk')!.turn).x).toBeGreaterThan(0.95);
        run(11);
        expect(find('trunk')!.eaten).toBeGreaterThan(0.1);
        run(5);
        expect(tree.isStump).toBe(true);
        expect(own()).toHaveLength(0);
    });

    test('stay hidden below the shroud and leave nothing behind after a change of the view', () => {
        const { tree, run, own, places, models, figure, standing } = burn('TREE01');
        tree.burnTo(0.3);
        run(1, false);
        expect(own()).toHaveLength(0);
        run(1);
        expect(own()).toHaveLength(2);
        places.isShown = false;
        places.version++;
        run(0.1);
        expect(models.has(figure)).toBe(false);
        places.isShown = true;
        places.version++;
        standing.isReplaced = false;
        run(0.1);
        expect(models.has(figure)).toBe(true);
        expect(standing.isReplaced).toBe(true);
        models.clear();
        expect(models.has(figure)).toBe(false);
        expect(standing.isReplaced).toBe(false);
    });
});
