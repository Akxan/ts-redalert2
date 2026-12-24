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
        for (let i = 0; i < 16; i++) {
            works.plots = [plotAt(i * 4)];
            ground.update(0.4);
        }
        works.plots = [plotAt(100), plotAt(104)];
        ground.update(0.05);
        expect(uSites.value).toBe(16);
        expect(seen()).toEqual([...Array.from({ length: 14 }, (_, i) => (i + 2) * 4), 100, 104]);
        works.plots = Array.from({ length: 24 }, (_, i) => plotAt(200 + i * 4));
        ground.update(0.05);
        for (let i = 0; i < 4; i++) {
            ground.update(0.05);
            expect(seen()).toEqual(Array.from({ length: 16 }, (_, k) => 200 + k * 4));
        }
    });

    test('hurries when the list gets full', () => {
        const { ground, works, uSites } = create();
        works.plots = Array.from({ length: 14 }, (_, i) => plotAt(i * 4));
        ground.update(0.05);
        works.plots = [];
        for (let time = 0; time < 15; time++) {
            ground.update(1);
        }
        expect(uSites.value).toBe(0);
    });
});
