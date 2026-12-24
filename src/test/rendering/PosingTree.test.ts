import { describe, expect, mock, test } from 'bun:test';
import { VehicleDisguisePlugin } from '@/engine/renderable/entity/plugin/VehicleDisguisePlugin';
import { ObjectType } from '@/engine/type/ObjectType';
import * as THREE from 'three';

const RULES = { name: 'TREE01', type: ObjectType.Terrain }, ART = { lightingType: 0, imageName: 'TREE01' };

/** A tank of an enemy, and the layer that draws the trees of the map. `picture` is what the plugin draws itself. */
function createPoser(knowsTree = true) {
    const trees = new Set<any>();
    const layer = {
        shouldBeBatched: ({ rules }: any) => knowsTree && rules === RULES,
        addObject: mock((tree: any) => void trees.add(tree)), removeObject: (tree: any) => void trees.delete(tree),
    };
    const state = { isDisguised: true };
    const tank = {
        isDestroyed: false, warpedOutTrait: { isActive: () => false }, owner: 'enemy', tile: { rx: 3, ry: 4 }, tileElevation: 0,
        position: { worldPosition: new THREE.Vector3(3.5 * 256, 0, 4.5 * 256) },
    };
    const trait = { isDisguised: () => state.isDisguised, getDisguise: () => (state.isDisguised ? { rules: RULES } : undefined) };
    const renderable = { mainObj: { visible: true }, posObj: { visible: true }, get3DObject: () => new THREE.Object3D() };
    const lighting = { compute: () => new THREE.Vector3(1, 1, 1) };
    const plugin: any = new VehicleDisguisePlugin(tank, trait, { value: 'me' }, { haveSharedIntel: () => false }, renderable, { getObject: () => ART }, undefined, undefined,
        undefined, lighting, undefined, true, layer as any);
    const picture = { setOpacity: mock((_: number) => { }), setShadowVisible: mock((_: boolean) => { }), setExtraLight: () => { }, dispose: () => { } };
    plugin.createDisguiseObj = () => {
        plugin.disguiseRenderable = picture;
        return new THREE.Object3D();
    };
    let now = 1000;
    const run = (seconds: number) => {
        for (let i = 0; i < seconds * 50; i++) {
            plugin.update((now += 20));
        }
    };
    return { plugin, picture, trees, tank, layer, state, run };
}

describe('A vehicle that poses as a tree', () => {
    test('is drawn like the real trees as soon as it is all there', () => {
        const { run, trees, tank, picture, layer } = createPoser();
        run(0.3);
        expect(trees.size).toBe(0);
        run(0.3);
        const [tree] = trees;
        expect(tree).toMatchObject({ rules: RULES, art: ART, tile: tank.tile });
        // Where the match puts a real tree of this tile.
        expect(tree.position.worldPosition).toEqual(new THREE.Vector3(3 * 256, 0, 4 * 256));
        expect(picture.setOpacity).toHaveBeenLastCalledWith(0);
        expect(picture.setShadowVisible).toHaveBeenLastCalledWith(false);
        run(1);
        expect(layer.addObject).toHaveBeenCalledTimes(1);
    });
    test('leaves the layer when it reveals itself or is destroyed', () => {
        const { run, trees, state, plugin, picture } = createPoser();
        run(1);
        state.isDisguised = false;
        run(0.1);
        expect(trees.size).toBe(0);
        expect(picture.setShadowVisible).toHaveBeenLastCalledWith(true);
        state.isDisguised = true;
        run(1);
        expect(trees.size).toBe(1);
        plugin.onRemove();
        expect(trees.size).toBe(0);
    });
    test('keeps its own picture for a tree that the map cannot draw', () => {
        const { run, trees, picture } = createPoser(false);
        run(1);
        expect(trees.size).toBe(0);
        expect(picture.setOpacity).toHaveBeenLastCalledWith(1);
        expect(picture.setShadowVisible).toHaveBeenLastCalledWith(true);
    });
});
