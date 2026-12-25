import type { Vector4 } from "three";
import { WIND_WRAP } from "./LandWind";
/** Every direction whose steps are whole numbers: only along these does a stretched pattern go on when the way of the wind starts again. */
const LENGTH = 25;
const WAYS: readonly (readonly [x: number, z: number])[] = [[25, 0], [24, 7], [20, 15], [15, 20], [7, 24]].flatMap(([x, z]) => [[x, z], [-z, x], [-x, -z], [z, -x]] as const)
    .sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
const ANGLES = WAYS.map(([x, z]) => Math.atan2(z, x));
const NEAR = 1e-3;
/**
 * The two of these directions between which the wind blows, for `uSnakeWays`, both as long as their share, so that one goes over into the other while
 * the wind turns.
 */
export function aimSnakes(ways: Vector4, windX: number, windZ: number): void {
    const angle = Math.atan2(windZ, windX), count = WAYS.length;
    let next = ANGLES.findIndex((other) => other > angle);
    next = next < 0 ? 0 : next;
    const last = (next + count - 1) % count, turn = Math.PI * 2, wide = (ANGLES[next] - ANGLES[last] + turn) % turn, share = Math.min(1, Math.max(0, ((angle - ANGLES[last] + turn) % turn) / wide));
    // A share is hidden behind the point of whole numbers.
    ways.set(WAYS[last][0], WAYS[last][1], WAYS[next][0], WAYS[next][1]);
    ways.x += Math.min(1 - NEAR, share) * 0.5;
}
/** Repetitions of the noise along the streamers and across them, in the distance after which the way of the wind starts again, divided by `LENGTH`; how fast they run compared with that way. All products are whole numbers. */
const LONG = [2, 22, 0.5] as const;
const FINE = [4, 60, 0.5] as const;
const float = (value: number): string => value.toFixed(7);
const layer = ([along, across, haste]: readonly [number, number, number]): string =>
    `textureLod(uNoise, vec2(dot(run, p - way * ${float(haste)}) * ${float(along / WIND_WRAP)}, dot(vec2(-run.y, run.x), p - way * ${float(haste)}) * ${float(across / WIND_WRAP)}) + bend * vec2(0.0, ${float(across * LENGTH / WIND_WRAP)}), 0.0).r`;
/**
 * GLSL: drift snow, `snakesAt(p, wind, way)`. Long thin streamers run over the ground with the wind, a hand high: they wind about like snakes, part and
 * meet again, and come thick and thin with the gusts. x: how white it is there, 0..1, y: how much of the light they take from the ground beside them.
 * Expects `uNoise` and `uSnakeWays`. wind = direction, strength and gust 0..1, way = how far the air has come, see `LandWind`.
 */
export const LAND_SNAKES = `
uniform vec4 uSnakeWays;
float streamAt(vec2 p, vec2 way, vec2 run, float bend) {
    return 0.62 * ${layer(LONG)}
        + 0.38 * ${layer(FINE)};
}
vec2 snakesAt(vec2 p, vec4 wind, vec2 way) {
    // Fresh snow begins to run in a wind of five metres per second.
    float force = smoothstep(0.7, 0.97, wind.z);
    if (force <= 0.0) {
        return vec2(0.0);
    }
    vec4 broad = textureLod(uNoise, (p - way) * ${float(25 / WIND_WRAP)}, 0.0);
    float gathered = smoothstep(0.62 - 0.45 * force, 1.0 - 0.35 * force, broad.g * 0.8 + 0.3 * wind.w * force);
    if (gathered <= 0.0) {
        return vec2(0.0);
    }
    // They run faster than what bends them, so every one of them wriggles.
    vec4 slow = textureLod(uNoise, p * ${float(76 / WIND_WRAP)} - way * ${float(19 / WIND_WRAP)}, 0.0), quick = textureLod(uNoise, p * ${float(200 / WIND_WRAP)} - way * ${float(80 / WIND_WRAP)}, 0.0);
    float bend = (slow.r - 0.5) * 120.0 + (quick.r - 0.5) * 26.0, share = fract(uSnakeWays.x) * 2.0;
    vec2 first = vec2(floor(uSnakeWays.x), uSnakeWays.y);
    // Between two of the directions both are seen, one above the other.
    vec2 stream = vec2(share < 0.98 ? streamAt(p, way, first, bend) : 0.0, share > 0.02 ? streamAt(p, way, uSnakeWays.zw, bend) : 0.0);
    // In the middle of each runs the thick of it, with a thin veil around.
    vec2 white = (0.45 * smoothstep(0.44, 0.68, stream) + 0.55 * smoothstep(0.56, 0.76, stream)) * smoothstep(vec2(0.0), vec2(0.5), vec2(1.0 - share, share));
    float all = max(white.x, white.y);
    return vec2(all, smoothstep(0.38, 0.52, max(stream.x, stream.y)) * (1.0 - all)) * gathered * (0.4 + 0.6 * force);
}`;
