import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import { WIND_WRAP } from "./LandWind";
import { GROUND_MAP } from "./landKinds";
import { nameRamps } from "./landTones";
/**
 * GLSL shared by the painters of all kinds of ground: uniforms, random numbers, and what they all
 * want to know about a place.
 */
export const LAND_COMMON = `
uniform highp sampler2D uNoise;
${GROUND_MAP}
uniform highp sampler2D uLandTones;
/** Seconds, wraps at 2048. */
uniform float uTime;
/** Direction on the ground (x, z), strength and gust 0..1. */
uniform vec4 uWind;
/** Way of the air so far, world units. */
uniform vec2 uWindWay;
/** World units per art pixel: along the screen, into the depth of the ground. */
uniform vec2 uPixel3;
/** Unit vector on the ground away from the camera. */
uniform vec2 uView;
/** Way over the ground that is hidden behind one unit of height. */
uniform float uReach;
/** World units per pixel of the painting. A view from far away leaves out some of its pixels, a sharp one paints finer. */
#ifndef LAND_BRUSH
#define LAND_BRUSH ${PIXEL_IN_WORLD.toFixed(4)}
#endif
const float BRUSH = LAND_BRUSH;
/** On the ground towards the sun of the 3D view. */
const vec2 SUN_WAY = vec2(-0.4068, 0.9135);
struct Ground {
    vec3 color;
    vec3 normal;
    float gloss;
    float lift;
};
/**
 * Set by the caller where it knows better: slope of the ground along uView, light on the relief in
 * steps of tone (for views without lighting of their own), dried mud, ground frozen hard, rain that
 * falls, how close the ground breaks off behind p (0..1, the grass is longer there), a tile among
 * tiles of its kind.
 */
float landRise = 0.0;
float landShade = 0.0;
float landCrust = 0.0;
float landFrost = 0.0;
float landRain = 0.0;
float landVerge = 0.0;
/** Fallen snow, 0..1, and whether it melts. Only needed with GRADUAL. */
float landSnow = 0.0;
float landThaw = 0.0;
/** Sheaths of ice on everything that grows, drought, hail that has beaten the grass down, 0..1. Only known to the 3D view. */
float landIced = 0.0;
float landParched = 0.0;
float landBeaten = 0.0;
/** Killed by radiation, what grows there again after a long time, and what is ill around it, 0..1. */
float landKilled = 0.0;
float landHealing = 0.0;
float landSick = 0.0;
/** Sun on drops that hang in the grass, 0..1. */
float landDrops = 0.0;
/**
 * What is missing of the turf here, what is left of a fire and how much dead grass stands, 0..1, see TurfMap. Whether any of
 * that is so close by, and whether a hit has dug here.
 */
float landBare = 0.0;
float landAsh = 0.0;
/** On ground where it is always winter only dry tufts come up. */
bool landWintry = false;
/** Weeds in a hole that a hit has torn into a road: the share of the ground on which they have come up. */
float landWeeds = 0.0;
float landWithered = 0.0;
bool landHurt = false;
bool landDug = false;
/** Rain on the blades of the 3D view, 0..1. */
float landWet = 0.0;
bool landPlain = false;
/** Filled by survey(): one look at the ground serves all painters. */
vec2 landRight;
/** World units on the ground behind one pixel of height. */
float landDepth;
vec4 landBroad;
vec4 landFine;
/** Distance to water in the second part, lushness in the last one. */
vec4 landFacts;
/** Random number of this pixel. */
float landGrain;
${nameRamps()}
uint scramble(ivec2 c) {
    uint n = uint(c.x) * 73856093u ^ uint(c.y) * 19349663u;
    n = (n ^ (n >> 15u)) * 2246822519u;
    n = (n ^ (n >> 13u)) * 3266489917u;
    return n ^ (n >> 16u);
}
/** Four independent numbers from 0 to 1 for a cell. */
vec4 dice(ivec2 c) {
    uint n = scramble(c);
    return vec4(n & 255u, (n >> 8u) & 255u, (n >> 16u) & 255u, n >> 24u) / 255.0;
}
vec4 noiseAt(vec2 p, float size) {
    return textureLod(uNoise, p / size, 0.0);
}
/** Noise that travels with the wind, count repetitions in the distance after which its way wraps. */
vec4 airAt(vec2 p, float count, float haste) {
    return textureLod(uNoise, p * (count / ${WIND_WRAP}.0) - uWindWay * (count * haste / ${WIND_WRAP}.0), 0.0);
}
/** Place in pixels of the painting: along the screen, up the screen on the ground. */
vec2 toPixels(vec2 way) {
    return vec2(dot(way, landRight) / BRUSH, dot(way, uView) / landDepth);
}
/** Place on the map in pixels of level ground as the classic view shows it: the grain lies still, wherever the camera looks from. */
vec2 mapPixels(vec2 p) {
    return vec2(p.x - p.y, -0.5 * (p.x + p.y)) * (0.70710678 / BRUSH);
}
int tone8(float tone) {
    return int(clamp(tone, 0.0, 7.0));
}
/** Colour of a ramp: a step of it, or the step at a tone from 0 to 7. */
vec3 ink(int ramp, int at) {
    return texelFetch(uLandTones, ivec2(at, ramp), 0).rgb;
}
/** The same without steps between the tones: the graphics card mixes those beside each other in a single reading, and so it does with rows. */
vec3 blend(float ramp, float tone) {
    return textureLod(uLandTones, (vec2(clamp(tone, 0.0, 7.0), ramp) + 0.5) / vec2(textureSize(uLandTones, 0)), 0.0).rgb;
}
vec3 blend(int ramp, float tone) {
    return blend(float(ramp), tone);
}
vec3 ink(int ramp, float tone) {
#ifdef GRADUAL
    // Fields of one tone with soft borders, as bright on the whole as the steps are.
    float at = max(0.0, tone - 0.5);
    return blend(ramp, floor(at) + smoothstep(0.12, 0.88, fract(at)));
#else
    return ink(ramp, tone8(tone));
#endif
}
void survey(vec2 p) {
    landRight = vec2(-uView.y, uView.x);
    landDepth = BRUSH * uPixel3.y / uPixel3.x / max(0.3, 1.0 + uReach * landRise);
    landBroad = noiseAt(p, 11300.0);
    landFine = noiseAt(p + 911.0, 3100.0);
    landFacts = textureLod(uGroundMap, p / 256.0 / vec2(textureSize(uGroundMap, 0)), 0.0);
#ifdef GRADUAL
    // Soft grains instead of pixels, as evenly spread as those are.
    landGrain = smoothstep(0.12, 0.88, textureLod(uNoise, (p + p.yx * vec2(0.31, -0.31)) / 640.0, 0.0).a);
#else
    landGrain = dice(ivec2(floor(mapPixels(p)))).x;
#endif
}`;
