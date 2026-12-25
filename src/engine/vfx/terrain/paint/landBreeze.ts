/** Samples of the gusts along the wind and across it that the shader gets. */
export const BREEZE_ALONG = 32;
export const BREEZE_ACROSS = 8;
/** World units after which the small waves repeat along the wind and across it. */
export const WAVE_LENGTH = 2048;
const WAVE_WIDTH = 5120;
/** World units ahead of a place where it looks for the front of a wave. */
const AHEAD = 60;
/** Airs of other kinds that the shader looks at, see `MeadowEddies`. */
export const MOST_EDDIES = 5;
/** Wall of the tornado as a share of its reach, and how much of its wind points to its middle, as `AirField` has them. */
export const WHIRL_WALL = 0.22;
export const WHIRL_INFLOW = 0.45;
/**
 * GLSL: how the wind of the weather runs over a meadow, for the 3D view.
 * `breezeAt(p)` sets
 *   breezeFront   0..1, how far a gust of the weather has built up right there: the fronts that shake the trees and drive the dust
 *   breezeRise    how much it grows on the next metres before the wind, positive where a gust arrives
 *   breezeWave    0..1, small waves that chase one another through the grass, a few metres apart and wider than long
 *   breezeCrest   -1..1, positive on the side of a small wave that the wind presses down
 * `whirlAt(p)` is what the tornado does to the grass there, and `eddyAt(p)` what passes low over it: behind vehicles, rockets and wings,
 * out of engines and launchers, into a fire, around in a dust devil.
 * Expects `uNoise` and `landBroad`.
 */
export const LAND_BREEZE = `
uniform vec4 uBreeze[${(BREEZE_ALONG * BREEZE_ACROSS) / 4}];
/** Main direction of the wind on the ground (x, z), and the first sample along it and across it in world units. */
uniform vec4 uBreezeWay;
/** Samples per world unit along and across, how much of the gusts arrives (0 in a light wind), and how far the small waves have run. */
uniform vec4 uBreezeForm;
/** Direction in which it blows right now, how far it presses the grass down without its gusts, 0..1, and how much further each gust does. */
uniform vec4 uBreezeForce;
/** Foot of the tornado, up to where it is felt, how strong it is. */
uniform vec4 uWhirl;
float breezeFront = 0.0;
float breezeRise = 0.0;
float breezeWave = 0.5;
float breezeCrest = 0.0;
float breezeSample(int along, int across) {
    int i = across * ${BREEZE_ALONG} + along;
    return uBreeze[i >> 2][i & 3];
}
float breezeFrontAt(vec2 at) {
    at = clamp(at, vec2(0.0), vec2(${(BREEZE_ALONG - 1.001).toFixed(3)}, ${(BREEZE_ACROSS - 1.001).toFixed(3)}));
    ivec2 i = ivec2(at);
    vec2 part = at - vec2(i);
    return mix(mix(breezeSample(i.x, i.y), breezeSample(i.x + 1, i.y), part.x), mix(breezeSample(i.x, i.y + 1), breezeSample(i.x + 1, i.y + 1), part.x), part.y);
}
void breezeAt(vec2 p) {
    float along = dot(p, uBreezeWay.xy), across = dot(p, vec2(-uBreezeWay.y, uBreezeWay.x));
    if (uBreezeForm.z > 0.0) {
        vec2 at = (vec2(along, across) - uBreezeWay.zw) * uBreezeForm.xy;
        breezeFront = uBreezeForm.z * breezeFrontAt(at);
        breezeRise = breezeFront - uBreezeForm.z * breezeFrontAt(at + vec2(300.0 * uBreezeForm.x, 0.0));
    }
    // Two sheets of waves of which one overtakes the other: they join, tear and come up again, as the wind does it with a field of corn.
    float bend = 160.0 * (landBroad.r - 0.5);
    vec2 slow = vec2((along + bend - uBreezeForm.w) / ${WAVE_LENGTH}.0, across / ${WAVE_WIDTH}.0);
    vec2 fast = vec2((along - bend - uBreezeForm.w * 2.0) / ${WAVE_LENGTH}.0 + 0.37, across / ${WAVE_WIDTH}.0 + 0.61);
    float a = textureLod(uNoise, slow, 0.0).g, b = textureLod(uNoise, fast, 0.0).r;
    float next = textureLod(uNoise, slow + vec2(${AHEAD}.0 / ${WAVE_LENGTH}.0, 0.0), 0.0).g;
    breezeWave = smoothstep(0.42, 0.88, a * 0.6 + b * 0.55);
    breezeCrest = clamp((a - next) * 2.2, -1.0, 1.0) * (0.35 + 0.65 * b);
}
/** The same for weak devices, without reading anything: waves of even length whose line is bent by the lie of the land. -1..1 */
float plainBreezeAt(vec2 p) {
    return sin((dot(p, uBreezeWay.xy) - uBreezeForm.w) * ${((Math.PI * 2 * 6) / WAVE_LENGTH).toFixed(7)} + landBroad.r * 9.0 + landFine.g * 2.5);
}
/** It lays the grass around its foot in a whirl that runs inwards. */
vec2 whirlAt(vec2 p) {
    vec2 way = p - uWhirl.xy;
    float far = length(way), share = far / uWhirl.z;
    if (share >= 1.0) {
        return vec2(0.0);
    }
    float at = share / ${WHIRL_WALL}, around = uWhirl.w * 1.4 * (1.0 - exp(-1.256 * at * at)) * (1.0 - share * share) / max(at, 0.05);
    way /= max(far, 1.0);
    vec2 wind = vec2(way.y, -way.x) * around - way * around * ${WHIRL_INFLOW} * smoothstep(0.4, 1.2, at);
    return wind * (0.95 / sqrt(dot(wind, wind) + 0.25));
}
/** Three lines for each: from where to where, speed at both ends and half the width there, half the distance of two whirls and their force at both ends. */
uniform vec4 uEddies[${MOST_EDDIES * 3}];
uniform int uEddyCount;
vec2 eddyAt(vec2 p) {
    vec2 wind = vec2(0.0);
    for (int i = 0; i < uEddyCount && i < ${MOST_EDDIES}; i++) {
        vec4 way = uEddies[i * 3], blow = uEddies[i * 3 + 1], roll = uEddies[i * 3 + 2];
        vec2 to = p - way.xy;
        if (blow.w < 0.0) {
            // Around a middle, or into it: way.z is the wall of the whirl or the edge of the fire.
            float far = length(to), share = far / way.w, at = max(far / way.z, 0.05);
            if (share < 1.0) {
                float around = blow.x * 1.4 * (1.0 - exp(-1.256 * at * at)) * (1.0 - share * share) / at;
                float inwards = abs(around) * ${WHIRL_INFLOW} * smoothstep(0.4, 1.2, at) + blow.y * min(at, 1.0 / at) * (1.0 - share);
                wind += (vec2(to.y, -to.x) * around - to * inwards) / max(far, 1.0);
            }
            continue;
        }
        vec2 axis = way.zw - way.xy;
        float reach = max(length(axis), 1.0);
        axis /= reach;
        float along = dot(to, axis) / reach, aside = dot(to, vec2(-axis.y, axis.x));
        float ends = smoothstep(-0.12, 0.04, along) * (1.0 - smoothstep(0.75, 1.08, along)), t = clamp(along, 0.0, 1.0), wide = mix(blow.z, blow.w, t);
        if (roll.x > 0.0) {
            // Two whirls that turn against each other and roll apart on the ground.
            vec2 from = vec2(aside) - vec2(1.0, -1.0) * mix(roll.x, roll.y, t), turns = 1.0 / (from * from + wide * wide);
            wind += vec2(-axis.y, axis.x) * (turns.x - turns.y) * 2.0 * wide * mix(roll.z, roll.w, t) * ends;
        }
        else {
            wind += axis * blow.x / (1.0 + t * (blow.x / blow.y - 1.0)) * exp(-aside * aside / (wide * wide)) * ends;
        }
    }
    return wind * (0.95 / sqrt(dot(wind, wind) + 810000.0));
}
/** Which way the wind presses the grass, as long as it lies flat. Expects breezeAt. */
vec2 breezePress() {
    float gust = uBreezeForm.z * (breezeFront / max(uBreezeForm.z, 0.001) - 0.2);
    return uBreezeForce.xy * clamp((uBreezeForce.z + uBreezeForce.w * gust) * (0.72 + 0.56 * breezeWave), 0.0, 0.86);
}`;
