import { describe, expect, it } from 'bun:test';
import * as THREE from 'three';
import { ViewRig } from '@/engine/view3d/camera/ViewRig';
import { Sun } from '@/engine/view3d/light/Sun';

const HALF_WIDTH = 3000, HALF_HEIGHT = 1700, INTERVAL = 45;

function start() {
    const sun = new Sun(), rig = new ViewRig(), focus = new THREE.Vector3(5000, 0, 5000);
    sun.setSize(512);
    const isDrawn = (now: number, wide = HALF_WIDTH) => sun.fit(rig, focus, wide, HALF_HEIGHT * wide / HALF_WIDTH, now, INTERVAL);
    return { sun, rig, focus, isDrawn };
}

describe('the shadow map of the weak levels', () => {
    it('lasts for a few frames and stays where it was drawn', () => {
        const { sun, focus, isDrawn } = start();
        expect(isDrawn(1000)).toBe(true);
        const matrix = sun.matrix.clone();
        focus.x += 3;
        expect(isDrawn(1016)).toBe(false);
        expect(isDrawn(1033)).toBe(false);
        expect(sun.matrix.equals(matrix)).toBe(true);
        expect(isDrawn(1050)).toBe(true);
    });
    it('is drawn in every frame where no interval is given', () => {
        const { sun, rig, focus } = start();
        for (const now of [1000, 1001, 1002]) {
            expect(sun.fit(rig, focus, HALF_WIDTH, HALF_HEIGHT, now)).toBe(true);
        }
    });
    it('never leaves a part of the picture without shadows', () => {
        const { focus, rig, isDrawn } = start();
        isDrawn(1000);
        expect(isDrawn(1001, HALF_WIDTH * 1.5)).toBe(true);
        focus.x += 4000;
        expect(isDrawn(1002, HALF_WIDTH * 1.5)).toBe(true);
        rig.look(0.3);
        expect(isDrawn(1003, HALF_WIDTH * 1.5)).toBe(true);
    });
    it('is drawn anew after a new size and after the card was lost', () => {
        const { sun, isDrawn } = start();
        isDrawn(1000);
        sun.setSize(1024);
        expect(isDrawn(1001)).toBe(true);
        sun.forget();
        expect(isDrawn(1002)).toBe(true);
    });
});
