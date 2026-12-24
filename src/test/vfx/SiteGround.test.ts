import { describe, expect, test } from 'bun:test';
import { SiteGround, type Groundworks, type Plot } from '@/engine/view3d/ground/SiteGround';

/** Somebody who works at the places that are in the list. */
class Works implements Groundworks {
    plots: Plot[] = [];
    gone: Plot[] = [];
    floor = 0;
    dug = 0;
    forEachPlot(visit: (plot: Plot, floor: number, dug: number, isGone: boolean) => void): void {
        this.plots.forEach((plot) => visit(plot, this.floor, this.dug, false));
        this.gone.splice(0).forEach((plot) => visit(plot, 0, 1, true));
    }
}
const plotAt = (rx: number, size = 3): Plot => ({ rx, ry: 20, width: size, height: size });
function create() {
    const ground = new SiteGround(), works = new Works(), { uSites, uSitePlaces, uSiteWorks } = ground.uniforms;
    ground.works = works;
    const four = (list: Float32Array, i: number) => [...list.subarray(i * 4, i * 4 + 4)];
    /** First cells of all places, and what is known of one of them. */
    const seen = () => Array.from({ length: uSites.value }, (_, i) => four(uSitePlaces.value, i)[0] - 0.5).sort((a, b) => a - b);
    const workOf = (rx: number) => four(uSiteWorks.value, Array.from({ length: uSites.value }, (_, i) => four(uSitePlaces.value, i)[0]).indexOf(rx + 0.5));
    return { ground, works, uSites, uSitePlaces, seen, workOf, four };
}

describe('ground of building sites', () => {
    test('the land knows how far the digging and the floor have come', () => {
        const { ground, works, uSites, uSitePlaces, workOf, four } = create();
        ground.update(0.05);
        expect(uSites.value).toBe(0);
        works.plots = [plotAt(4), plotAt(30, 1)];
        [works.floor, works.dug] = [0.25, 0.75];
        ground.update(0.05);
        expect(uSites.value).toBe(2);
        expect(four(uSitePlaces.value, 0)).toEqual([4.5, 20.5, 6.5, 22.5]);
        expect(workOf(4)).toEqual([0.25, 0.75, 1, 1]);
        // One cell: its first and its last middle are the same.
        expect(four(uSitePlaces.value, 1)).toEqual([30.5, 20.5, 30.5, 20.5]);
    });

    test('grass closes slowly over the earth when the work is over, sooner around small things', () => {
        const { ground, works, seen, workOf } = create();
        works.plots = [plotAt(30, 1), plotAt(4)];
        works.floor = works.dug = 1;
        ground.update(0.05);
        works.plots = [];
        ground.update(0.05);
        expect(workOf(4).slice(0, 3)).toEqual([1, 1, 0]);
        let before = 1;
        for (let time = 0; time < 40; time += 0.5) {
            ground.update(0.5);
            const fresh = workOf(4)[3];
            expect(before - fresh).toBeWithin(0, 0.02);
            before = fresh;
        }
        expect(before).toBeCloseTo(0.5, 1);
        expect(seen()).toEqual([4]);
        for (let time = 0; time < 45; time++) {
            ground.update(1);
        }
        expect(seen()).toEqual([]);
    });

    test('a building that is gone leaves open earth', () => {
        const { ground, works, seen, workOf } = create();
        works.gone = [plotAt(4)];
        ground.update(0.05);
        expect(workOf(4)[1]).toBe(1);
        expect(workOf(4)[2]).toBe(0);
        ground.update(20);
        expect(workOf(4)[3]).toBeCloseTo(0.75, 1);
        expect(seen()).toEqual([4]);
    });

    test('whoever works goes before what is long over, and there are never too many', () => {
        const { ground, works, uSites, seen } = create();
        works.plots = Array.from({ length: 40 }, (_, i) => plotAt(200 + i * 4));
        for (let i = 0; i < 4; i++) {
            ground.update(0.05);
            expect(seen()).toEqual(Array.from({ length: 24 }, (_, k) => 200 + k * 4));
        }
        works.plots = [];
        ground.update(0.05);
        works.plots = [plotAt(100), plotAt(104)];
        ground.update(0.05);
        expect(uSites.value).toBe(24);
        expect(seen().slice(0, 2)).toEqual([100, 104]);
    });

    test('when it gets crowded the oldest close within seconds, but none vanishes at once', () => {
        const { ground, works, seen, workOf } = create(), fresh = new Map<number, number>();
        for (let i = 0; i < 60; i++) {
            // One wall after the other, half a second each, beside the earth of houses.
            works.plots = [i < 8 ? plotAt(i * 4) : plotAt(i * 4, 1)];
            for (let k = 0; k < 10; k++) {
                ground.update(0.05);
                fresh.forEach((before, rx) => expect(before - (seen().includes(rx) ? workOf(rx)[3] : 0)).toBeLessThan(0.05));
                fresh.clear();
                seen().forEach((rx) => fresh.set(rx, workOf(rx)[3]));
            }
            expect(fresh.size).toBeLessThan(24);
        }
        // The rest takes its time again.
        works.plots = [];
        ground.update(5);
        expect(seen().length).toBeWithin(8, 15);
    });
});
