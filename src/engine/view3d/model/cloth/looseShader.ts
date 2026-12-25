import { FLAG_STEP, Loose, MAST_STEP } from './findLoose';
/** Numbers of 0..1 that share one number of the graphics card with another. */
export const FINE = 4095;
export const packTwo = (first: number, second: number): number => Math.round(first * FINE) * (FINE + 1) + Math.round(second * FINE);
/** Where the waves are is less than this, whole numbers of it tell how badly the flags are torn. */
const TORN_STEP = 128;
const TORN_STEPS = 15;
/** @param torn 0 = whole, 1 = a rag */
export const packWaves = (phase: number, torn: number): number => phase + Math.round(torn * TORN_STEPS) * TORN_STEP;
/**
 * GLSL for flags, aerials, cables, awnings and what grows around houses: `moveLoose`, see `Streamers` for who works it out.
 * aSway  direction of the wind that its flags have taken up and how far they hang down, where their waves are and how torn they are, how far
 *        its aerials and cables lean, and -1 minus how hard all of that flutters. The last one is above 0 for plants, see there.
 */
export const LOOSE_SHADER = `
/** Which way a flag looks where the wind has moved it. */
vec3 flagNormal = vec3(0.0);
vec2 bothOf(float pair) {
    float first = floor(pair / ${FINE + 1}.0);
    return vec2(first, pair - first * ${FINE + 1}.0) / ${FINE}.0;
}
/**
 * @param local Place in the model, @param along The first axis of its part there: flags are built to fly along it
 * @param sway How loose it is here, of a flag its way from the pole as a share of its length
 * @return Place in the world
 */
vec3 moveLoose(vec3 local, vec3 along, float sway) {
    vec3 place = turned(aTurn, local * aPlace.w) + aPlace.xyz;
    uint kind = aPart.w >> 6;
    float force = -1.0 - aSway.w, torn = floor(aSway.y / ${TORN_STEP}.0), phase = aSway.y - torn * ${TORN_STEP}.0, size = float(aPart.w & 63u);
    vec2 hang = bothOf(aSway.x) * vec2(6.28318531, 1.57079633);
    vec3 way = vec3(cos(hang.x), 0.0, sin(hang.x));
    if (kind == ${Loose.Flag}u) {
        float span = size * ${FLAG_STEP}.0, far = sway * span, fall = sin(hang.y);
        if (torn > 0.0) {
            // The end is gone, each strip of the cloth has torn at another place.
            float strip = floor(local.y * 0.14);
            sway = min(sway, 1.0 - torn * (0.3 + 0.62 * fract(sin(strip * 12.9898 + aPlace.x) * 43758.5453)) / ${TORN_STEPS}.0);
        }
        vec3 pole = turned(aTurn, (local - along * far) * aPlace.w) + aPlace.xyz, side = vec3(-way.z, 0.0, way.x), run = vec3(way.x, 0.0, way.z) * cos(hang.y) - vec3(0.0, fall, 0.0);
        // Waves run out to its end and grow on the way. Where no wind carries it, it lies in folds.
        float first = sway * 6.6 - phase + local.y * 0.018, second = sway * 14.0 - phase * 1.7 + local.y * 0.05, fold = sway * 10.0 + local.y * 0.11 + phase * 0.25;
        float high = force * span * 0.085, deep = fall * fall * min(9.0, span * 0.07);
        float aside = high * sway * (sin(first) + 0.4 * sin(second)) + deep * min(1.0, sway * 4.0) * sin(fold);
        float slope = (high * (sin(first) + 0.4 * sin(second) + sway * (6.6 * cos(first) + 5.6 * cos(second))) + deep * 10.0 * cos(fold)) / span;
        flagNormal = normalize(side - run * slope) * (aNormal.z < 0.0 ? -1.0 : 1.0);
        return pole + (run * sway * span * (1.0 - 0.08 * force) + side * aside) * aPlace.w;
    }
    vec2 lean = bothOf(aSway.z) * 2.0 - 1.0;
    float span = size * ${MAST_STEP}.0 * aPlace.w;
    if (kind == ${Loose.Mast}u) {
        return place + vec3(lean.x, -0.5 * dot(lean, lean), lean.y) * span * pow(min(1.0, sway * 1.99), 1.25);
    }
    if (kind == ${Loose.Cable}u) {
        return place + vec3(lean.x, 0.5 * dot(lean, lean), lean.y) * span * min(1.0, sway * 2.5);
    }
    float wave = 0.55 + 0.6 * sin(phase * 0.4 - dot(place.xz, way.xz) * 0.012) + 0.25 * sin(phase + place.x * 0.05 + place.z * 0.04);
    return place + (way * wave * (2.0 + 38.0 * force) + vec3(0.0, sin(phase * 1.3 + place.x * 0.05) * 3.0 * force, 0.0)) * sway;
}`;
