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
 * A pillar of red light above the coils, with black dust that winds up around it. `uTube`: radius below and above, height of its foot above
 * the place, its height. `uWhirl`: how strong it is, turns per second, share of its height up to which it reaches.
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
    float up = aTube.y, turn = aTube.x * 6.2831853 + atan(uBack.z, uBack.x), radius = mix(uTube.x, uTube.y, up);
    vTube = vec2(turn / 6.2831853, up);
    vFacing = abs(cos(aTube.x * 6.2831853));
    gl_Position = projectionMatrix * viewMatrix * vec4(uPlace + vec3(cos(turn) * radius, uTube.z + uTube.w * up, sin(turn) * radius), 1.0);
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
    float up = vTube.y, seconds = uField.x, around = vTube.x - seconds * uWhirl.y + 0.9 * up, rise = up * uTube.w / 210.0 - seconds * 7.0;
    float dust = 0.62 * cloudy(vec2(around * 12.0, rise), 12.0) + 0.38 * cloudy(vec2(around * 31.0, rise * 2.3 + 7.0), 31.0);
    // It frays towards its ends, and all over while it comes and goes.
    float whole = smoothstep(0.0, 0.03, up) * (1.0 - smoothstep(uWhirl.z - 0.45, uWhirl.z, up)) * uWhirl.x;
    float cover = stepped(smoothstep(0.0, 0.20, dust - mix(0.80, 0.47, whole)), 4.0) * 0.90 * smoothstep(0.0, 0.45, vFacing);
    vec3 color = mix(vec3(0.30, 0.065, 0.050), vec3(0.070, 0.040, 0.050), smoothstep(0.50, 0.66, dust)) * daylight(0.4);
    // Between the wisps one looks into the light: brightest in the middle and near the coils.
    float light = whole * vFacing * sqrt(vFacing) * mix(1.1, 0.5, up) * (0.55 + 0.6 * cloudy(vec2(around * 7.0, rise * 0.55), 7.0));
    float hidden = stepped(smoothstep(0.0, 0.55, light), 6.0) * 0.9, bright = min(1.0, stepped(light, 6.0));
    outColor = vec4(mix(vec3(0.25, 0.016, 0.014), vec3(1.0, 0.30, 0.17), bright * bright) * hidden, hidden);
    outColor = outColor * (1.0 - cover) + vec4(color, 1.0) * cover;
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
    float arms = 0.5 + 0.5 * sin(atan(way.y, way.x) * 3.0 + far * 0.017 + uTime * 7.0);
    float shade = stepped(uGround.y * (1.0 - smoothstep(0.30, 1.0, share)) * (0.60 + 0.40 * arms), 7.0);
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
