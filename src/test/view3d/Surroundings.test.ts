import { describe, expect, test } from 'bun:test';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { VfxSignals } from '@/engine/vfx/core/VfxSignals';
import { Surroundings } from '@/engine/view3d/things/Surroundings';

const SPOT = { rx: 2, ry: 2, width: 1, height: 1 };
function setup() {
    const signals = new VfxSignals(), place = { ground: { width: 8, height: 8, surfaceAt: () => Surface.Soil }, terrain: { mudAt: () => 0 }, signals };
    const blast = () => signals.blast.emit({ x: 640, y: 0, z: 640, power: 1, kind: 'shell' } as never);
    return { blast, signals, create: () => new Surroundings(place) };
}

describe('what comes down around the things of the 3D view', () => {
    test('is gathered only as long as the view is there: the effects outlast it when the player changes to another one', () => {
        const { blast, signals, create } = setup(), first = create();
        blast();
        const soot = first.sootOn(SPOT), earth = first.earthOn(SPOT);
        expect([soot > 0, earth > 0]).toEqual([true, true]);
        first.dispose();
        const second = create();
        blast();
        signals.fire.emit({ x: 640, y: 0, z: 640, size: 1 } as never);
        expect([first.sootOn(SPOT), first.earthOn(SPOT)]).toEqual([soot, earth]);
        expect(second.sootOn(SPOT)).toBeGreaterThan(soot);
        // Nobody keeps it alive any more.
        second.dispose();
        expect(Object.values(signals).map((signal) => (signal as unknown as { listeners: unknown[] }).listeners?.length ?? 0).every((count) => count === 0)).toBe(true);
    });
});
