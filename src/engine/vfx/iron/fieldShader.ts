import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { FIELD, LINES } from "./dustShader";
import { FLOOR } from "./FloorPicture";
export const PRELUDE = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uPlace;
/** Seconds since it began, seconds until it slams, how strong it is 0..1. */
uniform vec4 uField;
uniform float uTime;
`;
/** Light in clear steps. */
export const STEPS = `
float stepped(float value, float steps) {
    return floor(value * steps + 0.5) / steps;
}
`;
/** The light of the day on something that is no solid thing. */
export const DAYLIGHT = `
uniform vec3 uSunLight;
uniform vec3 uShade;
uniform vec3 uTint;
vec3 daylight(float share) {
    return mix(uShade, uSunLight, share) * uTint;
}
`;
/** Clouds of dust: smooth noise that closes after `around` steps. */
export const CLOUDS = `${DAYLIGHT}
float cell(vec2 p, float around) {
    return fract(sin(dot(vec2(mod(p.x, around), p.y), vec2(12.9898, 78.233))) * 43758.5453);
}
float cloudy(vec2 p, float around) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cell(i, around), cell(i + vec2(1.0, 0.0), around), f.x), mix(cell(i + vec2(0.0, 1.0), around), cell(i + vec2(1.0, 1.0), around), f.x), f.y);
}
`;
/**
 * One line of the field as a thin ribbon that always shows its broad side. `uKind`: 0 = strike, 1 = coils. The first ring of a
 * strike hangs from the eye of the storm down to the target, everything else comes out of the ground around it.
 */
export const LINE_VERTEX = `${PRELUDE}
in vec2 aStrip;
in vec3 aLine;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec2 uPixel3;
uniform vec4 uStorm;
uniform int uKind;
out float vShare;
out float vShown;
flat out float vSeed;
${FLOOR}
${FIELD}
/** Between the two poles, wide in the middle. */
vec3 onSpindle(float line, float share, float azimuth) {
    float wide = (95.0 + 85.0 * mod(line, 2.0) + 50.0 * fract(line * 0.38)) * pow(max(sin(3.1415927 * min(share, 1.0)), 0.0), 1.15), turn = azimuth + 0.9 * share;
    return vec3(cos(turn) * wide, mix(uStorm.y, 70.0, share), sin(turn) * wide);
}
void main() {
    vec2 line = uKind == 0 ? strikeLine(aLine.x, aLine.y, uField.x, uField.y) : vec2((aLine.x + 0.5 * mod(aLine.y, 2.0)) / ${LINES}.0 * TURN, 500.0 + 120.0 * aLine.y);
    bool hangs = uKind == 0 && aLine.y < 0.5;
    float steep = uKind == 0 ? 1.7 : 2.2, share = aStrip.x * (hangs ? 1.0 : 0.93);
    vec3 p = hangs ? onSpindle(aLine.x, share, line.x) : onLine(line.y, share, line.x, steep);
    vec3 way = (hangs ? onSpindle(aLine.x, share + 0.02, line.x) : onLine(line.y, share + 0.02, line.x, steep)) - p;
    float ground = hangs ? uPlace.y : floorAt(uPlace.xz + vec2(cos(line.x), sin(line.x)) * line.y).x;
    vec2 across = normalize(vec2(-dot(way, uUp), dot(way, uRight)) + 1e-4);
    vec3 place = uPlace + p + vec3(0.0, (ground - uPlace.y) * (1.0 - share) * (1.0 - share), 0.0) + uBack * 8.0;
    place += (uRight * across.x + uUp * across.y) * aStrip.y * max(uPixel3.x * 0.62, 2.6);
    vShare = aStrip.x;
    // Those out of the ground fade before they meet at the magnet, or it would look like a fountain.
    vShown = hangs ? smoothstep(0.0, 0.12, vShare) * (1.0 - smoothstep(0.86, 1.0, vShare)) : smoothstep(0.0, 0.1, vShare) * (1.0 - smoothstep(0.62, 0.95, vShare));
    vSeed = aLine.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
export const LINE_FRAGMENT = `${PRELUDE}
in float vShare;
in float vShown;
flat in float vSeed;
out vec4 outColor;
${STEPS}
void main() {
    float run = fract(vShare * 1.6 - uTime * 1.9 + vSeed), light = stepped(smoothstep(0.45, 1.0, run), 4.0);
    float shown = uField.z * vShown * (0.55 + 0.45 * light);
    // It has to hide what is behind it, red light alone would be yellow on grass.
    outColor = vec4(mix(vec3(0.44, 0.026, 0.022), vec3(1.0, 0.24, 0.15), light * light) * shown, shown * 0.86);
}`;
/**
 * A pillar of red light above the coils, with threads of black dust that wind up around it. `uTube`: radius below and above, height of
 * its foot above the place, its height. `uWhirl`: how strong it is, turns per second, share of its height up to which it reaches.
 */
export const TUBE_VERTEX = `${PRELUDE}
in vec2 aTube;
uniform vec4 uTube;
uniform vec3 uBack;
out vec2 vTube;
/** 1 = turned to the viewer, 0 = seen from its edge. */
out float vFacing;
void main() {
    // It begins where the viewer stands, so that its strips can be drawn from the far side to the near one.
    float up = aTube.y, turn = aTube.x * 6.2831853 + atan(uBack.z, uBack.x), high = up * uTube.w, seconds = uField.x;
    // It is no pipe: it swells, twists and sways, the higher the more.
    float radius = mix(uTube.x, uTube.y, up) * (1.0 + 0.16 * sin(high * 0.013 - seconds * 21.0 + turn * 2.0) + 0.10 * sin(high * 0.031 - seconds * 34.0 - turn));
    vec2 sway = vec2(cos(high * 0.0052 - seconds * 9.0), sin(high * 0.0061 - seconds * 8.0)) * 46.0 * smoothstep(0.0, 0.5, up);
    vTube = vec2(turn / 6.2831853, up);
    vFacing = abs(cos(aTube.x * 6.2831853));
    gl_Position = projectionMatrix * viewMatrix * vec4(uPlace + vec3(cos(turn) * radius + sway.x, uTube.z + high, sin(turn) * radius + sway.y), 1.0);
}`;
export const TUBE_FRAGMENT = `${PRELUDE}
in vec2 vTube;
in float vFacing;
uniform vec4 uWhirl;
uniform vec4 uTube;
out vec4 outColor;
${STEPS}
${CLOUDS}
void main() {
    float up = vTube.y, seconds = uField.x, high = up * uTube.w;
    // Threads that wind up around it: large ones and fine ones.
    float around = vTube.x - seconds * uWhirl.y - high / 780.0, rise = high / 330.0 - seconds * 6.5;
    float heap = 0.50 * cloudy(vec2(around * 5.0, rise), 5.0) + 0.32 * cloudy(vec2(around * 13.0, rise * 2.1 + 7.0), 13.0) + 0.18 * cloudy(vec2(around * 34.0, rise * 4.6 + 3.0), 34.0);
    float ends = smoothstep(0.0, 0.05, up) * (1.0 - smoothstep(uWhirl.z - 0.5, uWhirl.z, up)), whole = ends * uWhirl.x;
    // One looks through more of it in the middle: its outline is torn, and it goes in shreds.
    float body = whole * smoothstep(0.0, 0.75, vFacing);
    float dust = smoothstep(0.0, 0.34, heap - mix(0.96, 0.36, body)) * 0.88;
    // The fire is a thin core that shines between the threads, by day it must not fill the whole pillar.
    float light = ends * uWhirl.x * uWhirl.x * vFacing * vFacing * vFacing * mix(1.2, 0.75, up) * (0.04 + 1.05 * smoothstep(0.54, 0.32, heap));
    light = stepped(clamp(light, 0.0, 1.0), 8.0);
    vec3 color = mix(vec3(0.014, 0.005, 0.008), vec3(0.150, 0.036, 0.032), smoothstep(0.44, 0.80, heap)) * daylight(0.5);
    color = mix(color, mix(vec3(0.150, 0.007, 0.008), vec3(0.720, 0.090, 0.040), light * light * light), smoothstep(0.0, 0.5, light));
    float cover = max(dust, light * 0.85);
    if (cover < 0.02) {
        discard;
    }
    outColor = vec4(color * cover, cover);
}`;
/**
 * What the field does to the light on the ground and on everything that stands there: a dark whirl, and a ring of dust that
 * runs outwards. `uGround`: reach, how dark it is 0..1, radius of the ring, how strong that is 0..1. `uEarth`: colour of the dust.
 */
export const GROUND_VERTEX = `${PRELUDE}
in vec2 aStrip;
uniform vec4 uGround;
uniform vec3 uRight;
uniform vec3 uUp;
void main() {
    gl_Position = projectionMatrix * viewMatrix * vec4(uPlace + uRight * (aStrip.x * 2.0 - 1.0) * uGround.x + uUp * aStrip.y * (uGround.x + 200.0), 1.0);
}`;
export const GROUND_FRAGMENT = `${PRELUDE}
uniform vec4 uGround;
uniform vec3 uEarth;
out vec4 outColor;
${SURFACE_INPUT}
${STEPS}
${CLOUDS}
void main() {
    vec3 p = placeAt(gl_FragCoord.xy, distanceAt(ivec2(gl_FragCoord.xy)));
    vec2 way = p.xz - uPlace.xz;
    float far = length(way), share = far / uGround.x;
    if (share > 1.0) {
        discard;
    }
    // Three arms of wisps that dissolve towards the edge: even steps of a round shade would be rings on snow.
    float turn = atan(way.y, way.x) / 6.2831853 + far * 0.0009 + uTime * 0.371, arms = 0.5 + 0.5 * sin(turn * 18.849556);
    float wisps = 0.6 * cloudy(vec2(turn * 9.0, far / 130.0), 9.0) + 0.4 * cloudy(vec2(turn * 31.0, far / 52.0 + 5.0), 31.0);
    float shade = stepped(uGround.y * (0.45 + 0.55 * arms) * smoothstep(1.0, 1.65, wisps + 1.1 * (1.0 - smoothstep(0.15, 1.0, share))), 9.0);
    outColor = vec4(vec3(0.150, 0.014, 0.012) * shade, shade * 0.72);
    if (uGround.w > 0.0) {
        // The front throws up what lies on the ground, and leaves ragged clouds of it behind.
        float grain = 0.62 * cloudy(p.xz / 40.0, 4096.0) + 0.38 * cloudy(p.xz / 15.0 + 31.0, 4096.0);
        float behind = (uGround.z - far) / (40.0 + 0.16 * uGround.z) + (grain - 0.5) * 1.3, low = 1.0 - smoothstep(50.0, 170.0, p.y - uPlace.y);
        float veil = stepped(smoothstep(0.20, 0.62, smoothstep(0.0, 0.5, behind) * (1.0 - smoothstep(0.6, 2.8, behind)) * (0.45 + 0.9 * grain) * uGround.w * low), 3.0) * 0.66;
        float front = stepped(smoothstep(-0.2, 0.05, behind) * (1.0 - smoothstep(0.05, 0.5, behind)) * uGround.w * low, 3.0) * 0.6;
        outColor = outColor * (1.0 - veil) + vec4(uEarth * daylight(0.25 + 0.7 * grain), 1.0) * veil;
        outColor = outColor * (1.0 - front) + vec4(mix(uEarth * daylight(1.0), vec3(0.86, 0.27, 0.12), 0.55 * uGround.w), 1.0) * front;
    }
}`;
