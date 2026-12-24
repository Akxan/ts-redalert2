import { describe, expect, test } from 'bun:test';
import { CanvasMetrics } from '@/gui/CanvasMetrics';

function createMetrics(scale: number, left: number = 0, top: number = 0): CanvasMetrics {
    const canvas = {
        width: 1024,
        height: 600,
        clientWidth: 1024,
        clientHeight: 600,
        getBoundingClientRect: () => ({ left, top, width: 1024 * scale, height: 600 * scale }),
    };
    const metrics = new CanvasMetrics(canvas as unknown as HTMLCanvasElement, { scrollX: 0, scrollY: 0 } as Window);
    metrics.notifyViewportChange();
    return metrics;
}

describe('CanvasMetrics', () => {
    test('maps the corner and the centre of the canvas', () => {
        const metrics = createMetrics(1, 128, 16);
        expect(metrics.toCanvasPosition(128, 16)).toEqual({ x: 0, y: 0 });
        expect(metrics.toCanvasPosition(128 + 512, 16 + 300)).toEqual({ x: 512, y: 300 });
        expect(metrics.toCanvasOffset(512, 300)).toEqual({ x: 512, y: 300 });
    });

    test('page position and event offset lead to the same place on a page that is scaled down', () => {
        const scale = 0.5;
        const metrics = createMetrics(scale, 256, 0);
        // A mouse over the point 400, 200 of the canvas: browsers report the offset without the scale.
        expect(metrics.toCanvasPosition(256 + 400 * scale, 200 * scale)).toEqual({ x: 400, y: 200 });
        expect(metrics.toCanvasOffset(400, 200)).toEqual({ x: 400, y: 200 });
    });
});
