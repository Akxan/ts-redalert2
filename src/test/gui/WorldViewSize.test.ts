import { expect, test } from 'bun:test';
import { WorldView } from '@/gui/screen/game/WorldView';

test('when a map opens more land, the view keeps the size that the window has now', () => {
    const game = { map: { mapBounds: { getLocalSize: () => ({ x: 0, y: 0, width: 200, height: 200 }) } } };
    const view = new WorldView({ width: 168, height: 32 }, game, {}, {}, {}, { forceRerender() { } }, {}, {}, {}, {}) as any, sizes: number[][] = [];
    view.worldScene = { updateViewport: ({ width, height }: any) => sizes.push([width, height]) };
    view.updateStartZoom = view.updateZoomLimits = view.updatePanLimits = () => { };
    view.handleViewportChange({ x: 0, y: 0, width: 1168, height: 832 });
    view.onBoundsResize();
    expect(sizes).toEqual([[1000, 800], [1000, 800]]);
});
