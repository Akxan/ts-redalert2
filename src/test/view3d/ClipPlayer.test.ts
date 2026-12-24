import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Figure } from '@/engine/view3d/model/Figure';
import { ClipPlayer } from '@/engine/view3d/things/ClipPlayer';
import { getModel, hasPeople } from '../vfx/dollFixture';

const createSoldier = () => {
    const figure = new Figure(getModel('GI'), 1, 0), player = new ClipPlayer(0);
    const apply = () => {
        figure.pose.reset();
        player.apply(figure);
        figure.pose.compute();
    };
    const getHead = () => figure.locate('head', new THREE.Vector3())!.y;
    apply();
    return { figure, player, apply, getHead };
};
const STANDING_HEAD = hasPeople ? (() => {
    const { figure, player, apply, getHead } = createSoldier();
    player.play(figure, 'Ready');
    apply();
    return getHead();
})() : 0;

describe.skipIf(!hasPeople)('a movement that somebody else drives', () => {
    test('stands where it is told to, forwards and backwards', () => {
        const { figure, player, apply, getHead } = createSoldier();
        const heights = [0, 0.2, 0.6, 1, 0.6, 0.2, 0].map((share) => {
            player.drive(figure, 'Down', share);
            player.step(0.5, 0);
            apply();
            return getHead();
        });
        expect(heights.slice(4)).toEqual(heights.slice(0, 3).reverse());
        expect(heights[0]).toBeGreaterThan(STANDING_HEAD * 0.9);
        expect(heights[3]).toBeLessThan(STANDING_HEAD * 0.4);
    });

    test('goes on by itself when nobody drives it any more', () => {
        const { figure, player } = createSoldier(), { way = 0 } = figure.model.clip('Walk')!;
        player.drive(figure, 'Walk', 0.5);
        player.step(0.1, 1000);
        expect(player.stride).toBeCloseTo(0.5);
        player.play(figure, 'Walk');
        player.step(0.1, way / 4);
        expect(player.stride).toBeCloseTo(0.75);
    });

    test('flows into the next one without a jump', () => {
        const { figure, player, apply, getHead } = createSoldier();
        player.drive(figure, 'Down', 1);
        player.step(1, 0);
        apply();
        let last = getHead();
        const lying = last;
        for (let i = 0; i < 20; i++) {
            player.play(figure, 'Ready');
            player.step(1 / 60, 0);
            apply();
            expect(getHead() - last).toBeWithin(-1, STANDING_HEAD * 0.25);
            last = getHead();
        }
        expect(lying).toBeLessThan(STANDING_HEAD * 0.4);
        expect(last).toBeCloseTo(STANDING_HEAD, 0);
    });
});

test.skipIf(!hasPeople)('a pose can be mixed into what the body does', () => {
    const { figure, getHead } = createSoldier(), { pose, model } = figure, { frames } = model.clip('Down')!;
    const heights = [0, 0.25, 0.5, 1].map((weight) => {
        pose.reset();
        pose.playClip(model.clip('Ready')!, 0);
        pose.mix(frames.at(-1)!, weight);
        pose.compute();
        return getHead();
    });
    expect(heights[0]).toBeCloseTo(STANDING_HEAD);
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(heights[3]).toBeLessThan(STANDING_HEAD * 0.4);
});

test.skipIf(!hasPeople)('a part is gone together with the one that carries it', () => {
    const { pose, model: { def: { parts } } } = createSoldier().figure;
    const hand = parts.findIndex(({ parent }) => parent >= 0 && parts[parent].parent >= 0), arm = parts[hand].parent;
    expect(pose.isShown(hand)).toBe(true);
    pose.show(arm, false);
    expect(pose.isShown(hand)).toBe(true);
    pose.compute();
    expect([pose.isShown(hand), pose.isShown(arm), pose.isShown(parts[arm].parent)]).toEqual([false, false, true]);
});
