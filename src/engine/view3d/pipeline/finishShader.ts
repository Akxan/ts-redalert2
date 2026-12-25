import { SURFACE_INPUT } from '../material/surface.glsl';
/**
 * Lays the land, which was drawn in larger pixels, below the things that stand on it.
 * uGrid = where the pixel (0, 0) lies in the picture of the land, counted in fine pixels, and how many of them one of its pixels covers.
 * Every fine pixel gets a depth of its own on the slope of the land: what lies flat on the ground would sink into steps otherwise.
 */
export const LAY_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uLandColor;
uniform sampler2D uLandShape;
uniform sampler2D uLandDepth;
uniform vec3 uGrid;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outShape;
float depthAt(ivec2 at) {
    return texelFetch(uLandDepth, clamp(at, ivec2(0), textureSize(uLandDepth, 0) - 1), 0).r;
}
/** Slope between three pixels in a row. An edge is no slope: the calmer side counts. */
float slope(float before, float here, float after) {
    float a = here - before, b = after - here;
    return a * b <= 0.0 ? 0.0 : abs(a) < abs(b) ? a : b;
}
void main() {
    vec2 place = (gl_FragCoord.xy + uGrid.xy) / uGrid.z;
    ivec2 at = ivec2(place);
    outColor = texelFetch(uLandColor, at, 0);
    outShape = texelFetch(uLandShape, at, 0);
    float here = depthAt(at);
    vec2 slopes = vec2(
        slope(depthAt(at - ivec2(1, 0)), here, depthAt(at + ivec2(1, 0))),
        slope(depthAt(at - ivec2(0, 1)), here, depthAt(at + ivec2(0, 1))));
    gl_FragDepth = here + dot(place - vec2(at) - 0.5, slopes);
}`;
/** Keeps what is brighter than the paper: fire, lamps, plasma. */
export const BRIGHT_SHADER = `
precision highp float;
uniform sampler2D uPicture;
uniform sampler2D uColor;
layout(location = 0) out vec4 outGlow;
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy) * 4;
    ivec2 last = textureSize(uPicture, 0) - 1;
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 4; i++) {
        ivec2 p = min(at + ivec2(i & 1, i >> 1) * 2, last);
        vec3 c = texelFetch(uPicture, p, 0).rgb;
        float own = texelFetch(uColor, p, 0).a;
        float peak = max(c.r, max(c.g, c.b));
        float low = min(c.r, min(c.g, c.b));
        // White walls in the sun are bright too, but they have no colour of their own.
        float hot = smoothstep(0.72, 1.0, peak) * smoothstep(0.25, 0.6, peak - low);
        sum += c * max(own * 0.9, hot);
    }
    outGlow = vec4(sum * 0.25, 1.0);
}`;
export const BLUR_SHADER = `
precision highp float;
uniform sampler2D uPicture;
uniform vec2 uStep;
layout(location = 0) out vec4 outGlow;
void main() {
    vec2 size = vec2(textureSize(uPicture, 0));
    vec2 at = gl_FragCoord.xy / size;
    vec3 sum = texture(uPicture, at).rgb * 0.227;
    sum += (texture(uPicture, at + uStep * 1.385 / size).rgb + texture(uPicture, at - uStep * 1.385 / size).rgb) * 0.316;
    sum += (texture(uPicture, at + uStep * 3.231 / size).rgb + texture(uPicture, at - uStep * 3.231 / size).rgb) * 0.0703;
    outGlow = vec4(sum, 1.0);
}`;
/**
 * Takes the steps out of the edges of things and of the lines around them: looks along an edge for its ends, and moves the pixels
 * beside it by as much as the true edge is away from the grid there. Whatever has no edge beside it stays as it is, and so do
 * grass and sprites: only where the light has left an alpha below 1 there is a thing or the line around one.
 */
const SMOOTH_EDGES = `
const vec3 BRIGHTNESS = vec3(0.299, 0.587, 0.114);
/** Differences below this, and below this share of the brightest, are no edges. */
const float LEAST = 0.035, LEAST_SHARE = 0.09;
/** Pixels by which the search goes on. */
const float WAYS[8] = float[](1.0, 1.0, 1.0, 1.5, 2.0, 2.0, 4.0, 6.0);
float brightnessAt(vec2 at) {
    return dot(textureLod(uPicture, at, 0.0).rgb, BRIGHTNESS);
}
vec3 smoothEdges(ivec2 p, vec3 color, vec2 size) {
    // Two samples between the pixels tell about the alpha of all four neighbours.
    if (textureLod(uPicture, vec2(p) / size, 0.0).a + textureLod(uPicture, vec2(p + 1) / size, 0.0).a > 1.98) {
        return color;
    }
    ivec2 last = ivec2(size) - 1;
    vec3 up = texelFetch(uPicture, min(p + ivec2(0, 1), last), 0).rgb, down = texelFetch(uPicture, max(p - ivec2(0, 1), 0), 0).rgb;
    vec3 right = texelFetch(uPicture, min(p + ivec2(1, 0), last), 0).rgb, left = texelFetch(uPicture, max(p - ivec2(1, 0), 0), 0).rgb;
    float m = dot(color, BRIGHTNESS), n = dot(up, BRIGHTNESS), s = dot(down, BRIGHTNESS), e = dot(right, BRIGHTNESS), w = dot(left, BRIGHTNESS);
    float most = max(m, max(max(n, s), max(e, w))), range = most - min(m, min(min(n, s), min(e, w)));
    if (range < max(LEAST, most * LEAST_SHARE)) {
        return color;
    }
    vec2 pixel = 1.0 / size, at = (vec2(p) + 0.5) * pixel;
    float ne = brightnessAt(at + pixel), sw = brightnessAt(at - pixel), se = brightnessAt(at + vec2(pixel.x, -pixel.y)), nw = brightnessAt(at + vec2(-pixel.x, pixel.y));
    float level = abs(n + s - 2.0 * m) * 2.0 + abs(ne + se - 2.0 * e) + abs(nw + sw - 2.0 * w);
    float upright = abs(e + w - 2.0 * m) * 2.0 + abs(ne + nw - 2.0 * n) + abs(se + sw - 2.0 * s);
    bool isLevel = level >= upright;
    // The edge runs between this pixel and the one that differs most across it.
    float before = isLevel ? s : w, behind = isLevel ? n : e, jumpBefore = abs(before - m), jumpBehind = abs(behind - m);
    bool isBefore = jumpBefore >= jumpBehind;
    vec2 across = (isLevel ? vec2(0.0, pixel.y) : vec2(pixel.x, 0.0)) * (isBefore ? -1.0 : 1.0), along = isLevel ? vec2(pixel.x, 0.0) : vec2(0.0, pixel.y);
    float middle = 0.5 * ((isBefore ? before : behind) + m), limit = 0.25 * max(jumpBefore, jumpBehind);
    vec2 edge = at + across * 0.5;
    vec2 way = vec2(0.0), ends = vec2(0.0);
    bvec2 isDone = bvec2(false);
    for (int i = 0; i < 8 && !all(isDone); i++) {
        if (!isDone.x) {
            way.x += WAYS[i];
            ends.x = brightnessAt(edge - along * way.x) - middle;
            isDone.x = abs(ends.x) >= limit;
        }
        if (!isDone.y) {
            way.y += WAYS[i];
            ends.y = brightnessAt(edge + along * way.y) - middle;
            isDone.y = abs(ends.y) >= limit;
        }
    }
    // At the nearer end the edge jumps to the next row: there it is half a pixel away, and nothing at the middle of its length.
    bool isLeft = way.x < way.y;
    float own = m - middle, end = isLeft ? ends.x : ends.y;
    float shift = (end < 0.0) != (own < 0.0) ? 0.5 - min(way.x, way.y) / (way.x + way.y) : 0.0;
    return textureLod(uPicture, at + across * shift, 0.0).rgb;
}
`;
/** What is seen through hot or pressed air. Only the display has a full alpha, and it never moves. */
const BENT_AIR = `
uniform sampler2D uLens;
/** Pixels by which a full lane moves the picture, 0 = the air is clear everywhere. */
uniform float uBend;
const float DISPLAY = 0.998;
vec2 bendAt(vec2 at) {
    vec4 lanes = textureLod(uLens, at, 0.0);
    return (lanes.xz - lanes.yw) * uBend;
}
/** @returns By how many pixels the picture is moved here, with the colour that is seen then */
vec2 seeThrough(ivec2 p, vec2 size, inout vec3 color) {
    vec2 at = vec2(p) + 0.5, bend = bendAt(at / size);
    if (abs(bend.x) + abs(bend.y) < 0.08 || texelFetch(uPicture, p, 0).a > DISPLAY) {
        return vec2(0.0);
    }
    vec4 seen = textureLod(uPicture, clamp(at + bend, vec2(0.5), size - 0.5) / size, 0.0);
    if (seen.a > DISPLAY) {
        return vec2(0.0);
    }
    // Where the light is pressed together it gets brighter, and darker beside it: that is how one sees pressed air on plain ground.
    float press = bendAt((at + vec2(3.0, 0.0)) / size).x - bendAt((at - vec2(3.0, 0.0)) / size).x + bendAt((at + vec2(0.0, 3.0)) / size).y - bendAt((at - vec2(0.0, 3.0)) / size).y;
    color = seen.rgb * (1.0 + clamp(press * 0.075, -0.16, 0.2));
    return bend;
}
`;
/**
 * Brings the picture to the canvas: every art pixel becomes a hard square. uShift = by how many of them the view is off
 * their grid. What nobody has seen yet stays in the dark, with everything that flies in front of it.
 */
export const PRESENT_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
uniform sampler2D uPicture;
uniform sampler2D uGlow;
uniform vec4 uArea;
uniform float uPixel;
uniform float uBloom;
uniform vec2 uShift;
uniform sampler2D uShroud;
uniform vec2 uShroudSize;
layout(location = 0) out vec4 outCanvas;
#ifdef SMOOTH
${SMOOTH_EDGES}
#endif
${BENT_AIR}
#ifdef SHROUD
const vec3 DARK = vec3(6.0, 7.0, 12.0) / 255.0;
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
/** 0 = never seen .. 1 = open. */
float revealed(ivec2 p) {
    float depth = texelFetch(uDepth, p, 0).r;
    vec2 place = placeAt(vec2(p) + 0.5, depth * uEye.w).xz;
    vec2 wave = vec2(hash(floor(place / 24.0)), hash(floor(place.yx / 24.0) + 9.0)) - 0.5;
    float open = texture(uShroud, (place / 256.0 + wave * 0.35) / uShroudSize).r;
    return depth >= 1.0 ? 0.0 : floor(smoothstep(0.25, 0.75, open) * 5.0 + 0.5) / 5.0;
}
#endif
void main() {
    vec2 size = vec2(textureSize(uPicture, 0));
    vec2 at = (gl_FragCoord.xy - uArea.xy - uArea.zw * 0.5) / uPixel + uShift + size * 0.5;
    ivec2 p = clamp(ivec2(floor(at)), ivec2(0), ivec2(size) - 1);
    vec3 color = texelFetch(uPicture, p, 0).rgb;
#ifdef SMOOTH
    // One and a half pixels of the canvas cannot be squares of one size.
    color = fract(uPixel) > 0.01 ? textureLod(uPicture, at / size, 0.0).rgb : smoothEdges(p, color, size);
#endif
    vec2 bend = uBend > 0.0 ? seeThrough(p, size, color) : vec2(0.0);
    if (uBloom > 0.0) {
        vec3 glow = texture(uGlow, (vec2(p) + 0.5 + bend) / size).rgb * uBloom;
        color = 1.0 - (1.0 - min(color, 1.0)) * (1.0 - min(glow, 1.0));
    }
#ifdef SHROUD
    color = mix(DARK, color, revealed(p));
#endif
    outCanvas = vec4(color, 1.0);
}`;
