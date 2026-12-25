import { afterEach, expect, spyOn, test } from 'bun:test';
import { getFlightRecorder } from '@/engine/gfx/recovery/FlightRecorder';
import { airField } from '@/engine/vfx/air/AirField';
import { senses } from '@/engine/vfx/exposure/air/Senses';
import { WeatherKind } from '@/game/weather/WeatherKind';
import { createPerson, startExposure } from './exposureFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => errors.mockClear());

/** What all matches of a page share, and what it holds of the last one. */
const known = (): boolean[] => [(airField as any).steady.gustAt, (airField as any).ctx, (senses as any).elements].map(Boolean);

test('nothing that outlives a match holds on to it, and its wind does not blow into the next one', () => {
    const { system, ctx, run } = startExposure([createPerson()]) as any;
    Object.assign(ctx.weather, { kind: WeatherKind.Storm, intensity: 1, gustAt: () => 1 });
    Object.assign(ctx.wind, { x: 400, z: 0 });
    run(0.2);
    expect(known()).toEqual([true, true, true]);
    expect(airField.openAt(0, 0)).toBeGreaterThan(100);
    expect(JSON.parse(getFlightRecorder().report('lost')).facts.effects).toBeDefined();
    system.dispose();
    expect(known()).toEqual([false, false, false]);
    expect(airField.openAt(0, 0)).toBe(0);
    expect(JSON.parse(getFlightRecorder().report('lost')).facts.effects).toBeUndefined();
    expect(errors).not.toHaveBeenCalled();
});
