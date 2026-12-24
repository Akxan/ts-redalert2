import { TheaterType } from '@/engine/TheaterType';
import { AirField, type Flow } from '@/engine/vfx/air/AirField';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import { Surface } from '@/engine/vfx/core/GroundModel';

export const METER = 256 / 5;
export const STEP = 1 / 60;

/** A flat piece of land without wind, with houses where a test wants them. */
export function createAir(roofY: (x: number, z: number) => number = () => -1e6) {
    const wind = { x: 0, z: 0 };
    const weather: any = { kind: WeatherKind.Clear, intensity: 0, gale: 0 };
    const ground: any = { version: 0, width: 128, height: 128, mapY: () => 0, groundY: () => 0, floorY: () => 0, roofY, hasRoof: (x: number, z: number) => roofY(x, z) > 0,
        surfaceAt: () => Surface.Grass };
    const ctx = { wind, weather, ground, source: { theater: TheaterType.Temperate }, view: { centerX: 0, centerY: 0, halfWidth: 640, halfHeight: 360 } } as unknown as VfxContext;
    const air = new AirField();
    const flow: Flow = { x: 0, y: 0, z: 0 };
    return {
        air, ctx, wind, weather, ground,
        /** Moves the air on, and lets whoever makes wind speak in every frame. */
        run(seconds: number, tell?: (time: number) => void): void {
            for (let time = 0; time < seconds - 1e-9; time += STEP) {
                tell?.(time);
                air.update(STEP, ctx);
            }
        },
        /** What the sources do at a place, a new object. */
        blow(x: number, y: number, z: number): Flow & { isFelt: boolean; speed: number } {
            flow.x = flow.y = flow.z = 0;
            const isFelt = air.sourcesAt(x, y, z, flow);
            return { ...flow, isFelt, speed: Math.hypot(flow.x, flow.y, flow.z) };
        },
    };
}
