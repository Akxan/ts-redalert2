import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
/** Pixels of the 3D view by which a full lane of the lens moves the picture. */
export const MOST_BEND = 24;
/** World units per pixel at zoom 1: strengths are given in pixels there, and grow less than the picture when one comes nearer. */
const USUAL_UNIT = 6.03;
const LANES = `
precision highp float;
precision highp int;
layout(location = 0) out vec4 outLanes;
${SURFACE_INPUT}
/** Right, left, up and down each have a lane, so that several hot places can be added up without negative numbers. */
void bend(vec2 pixels) {
    vec2 share = pixels * sqrt(${USUAL_UNIT} / uFrame.z) / ${MOST_BEND}.0;
    outLanes = vec4(max(share.x, 0.0), max(-share.x, 0.0), max(share.y, 0.0), max(-share.y, 0.0));
}`;
const PLACING = `
precision highp float;
precision highp int;
uniform vec4 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec3 uFrame;
/** Pixel of the 3D view that this point falls on. */
out vec2 vPixel;
void show(vec3 place) {
    vec3 way = place - uEye.xyz;
    vPixel = vec2(dot(way, uRight), dot(way, uUp)) / uFrame.z + uFrame.xy * 0.5;
    gl_Position = vec4(vPixel / uFrame.xy * 2.0 - 1.0, 0.0, 1.0);
}`;
/** World units that the thinnest front may have: two points of the lens. */
const THINNEST = "2.2 * uGrain * uFrame.z";
export const FRONT_VERTEX = `
${PLACING}
uniform float uGrain;
in vec2 corner;
/** Middle of the explosion, how far its front has come. */
in vec4 aFront;
/** Bend in pixels, thickness in world units, vapour 0..1, number of its own 0..1. */
in vec4 aForce;
flat out vec4 vFront;
flat out vec4 vForce;
out vec2 vAside;
void main() {
    vFront = aFront;
    vForce = vec4(aForce.x, max(aForce.y, ${THINNEST}), aForce.zw);
    vAside = corner * (aFront.w + vForce.y);
    show(aFront.xyz + uRight * vAside.x + uUp * vAside.y);
}`;
/** What both pictures of a front need to know: where the thing that is seen there lies, and how long ago the front went by. */
const FRONT_INPUT = `
flat in vec4 vFront;
flat in vec4 vForce;
in vec2 vAside;
in vec2 vPixel;
/** From the middle to what is seen here, and how much of the dome stands in front of it. */
vec3 way;
float before;
void look() {
    float seen = distanceAt(ivec2(vPixel));
    way = placeAt(vPixel, seen) - vFront.xyz;
    before = seen - dot(uEye.xyz - vFront.xyz, uBack);
}`;
export const FRONT_FRAGMENT = `
${LANES}
${FRONT_INPUT}
/** Pressed air right behind the front, then thinner air than before, 0 = the front is just arriving. */
float wave(float behind) {
    return smoothstep(-0.45, 0.2, behind) * (1.0 - behind) * exp(-max(behind, 0.0) * 1.1);
}
void main() {
    look();
    float far = length(way), off = length(vAside), front = vFront.w, thick = vForce.y;
    // It runs over the ground and up every wall as a ring, and above that stands the dome, of which one sees the rim.
    vec2 on = vec2(dot(way, uRight), dot(way, uUp));
    vec2 ring = on / max(length(on), 1.0) * wave((front - far) / thick);
    vec2 rim = vAside / max(off, 1.0) * wave((front - off) / (thick * 0.8)) * smoothstep(0.0, front * 0.45, before);
    // The air in between is a weak lens: what stands behind the dome seems to give way.
    float share = min(off / max(front, 1.0), 1.0);
    vec2 dome = vAside / max(front, 1.0) * share * step(off, front) * 0.1;
    bend(-(ring + rim + dome) * vForce.x);
}`;
/** White vapour behind the front in damp air: it cools down there for a moment. Drawn into the picture, not into the lens. */
export const VAPOUR_FRAGMENT = `
precision highp float;
precision highp int;
layout(location = 0) out vec4 outColor;
uniform vec3 uTone;
${SURFACE_INPUT}
${FRONT_INPUT}
float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
    vec2 cell = floor(p), f = p - cell;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x), mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
    if (vForce.z <= 0.0) {
        discard;
    }
    look();
    float front = vFront.w, off = length(vAside), thick = vForce.y * 1.5;
    if (off >= front) {
        discard;
    }
    // Height of the point of the dome that is seen here, on its side towards the viewer.
    float toward = sqrt(max(front * front - off * off, 0.0));
    vec3 skin = uRight * vAside.x + uUp * vAside.y + uBack * toward;
    float hidden = step(toward, -before);
    // One looks through more of it at the rim. It is torn, and thin on top.
    float rim = smoothstep(front - thick * 4.0, front - thick * 0.6, off) * smoothstep(front, front - thick * 0.5, off);
    float torn = noise(vec2(atan(skin.z, skin.x) * 7.0 + vForce.w * 40.0, skin.y / max(front, 1.0) * 6.0));
    float veil = (0.16 + 0.84 * rim) * smoothstep(0.22, 0.75, torn + rim * 0.35);
    float above = smoothstep(-0.05 * front, 0.12 * front, skin.y + vFront.y - (way.y + vFront.y));
    float alpha = clamp(vForce.z * veil * above * (1.0 - hidden), 0.0, 0.85);
    outColor = vec4(uTone * alpha, alpha);
}`;
/** Rows of the band that a body of hot air is drawn on: it bends with the wind. */
export const HOT_ROWS = [-1, 0, 0.2, 0.4, 0.6, 0.8, 1, 2];
export const HOT_VERTEX = `
${PLACING}
uniform float uGrain;
/** To the side -1..1, and along the way 0..1, with one row beyond each end. */
in vec2 corner;
/** Foot, half its width there. */
in vec4 aFoot;
/** From the foot to the top, half its width there. */
in vec4 aWay;
/** How far the wind carries the top to the side (x, z), strength in pixels, how far its waves have come. */
in vec4 aLean;
/** Across -1..1, along -1..2, and both in cells of its waves. */
out vec4 vAt;
/** World units from the camera, half the width, strength. */
out vec3 vDeep;
void main() {
    float up = clamp(corner.y, 0.0, 1.0), beyond = corner.y - up;
    vec3 middle = aFoot.xyz + aWay.xyz * up + vec3(aLean.x, 0.0, aLean.y) * up * up;
    vec3 along = aWay.xyz + vec3(aLean.x, 0.0, aLean.y) * (2.0 * up + 0.05);
    vec2 seen = vec2(dot(along, uRight), dot(along, uUp));
    float far = length(seen);
    vec2 on = far > 1.0 ? seen / far : vec2(0.0, 1.0);
    float wide = mix(aFoot.w, aWay.w, sqrt(up));
    // Waves smaller than the points of the lens would only be noise.
    float cell = max(clamp(aFoot.w * 0.75, 8.0, 70.0), ${THINNEST});
    vec2 aside = vec2(on.y, -on.x) * corner.x * wide + on * beyond * wide * 0.8;
    show(middle + uRight * aside.x + uUp * aside.y);
    vAt = vec4(corner.x, corner.y, corner.x * wide / cell, (corner.y * length(aWay.xyz) - aLean.w) / cell * 0.7);
    vDeep = vec3(dot(uEye.xyz - middle, uBack), wide, aLean.z);
}`;
export const HOT_FRAGMENT = `
${LANES}
in vec4 vAt;
in vec3 vDeep;
in vec2 vPixel;
/** Two numbers per cell. They repeat after 64 cells, as does the way of the waves. */
vec2 hash(vec2 p) {
    p = mod(p, 64.0);
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
}
vec2 waver(vec2 p) {
    vec2 cell = floor(p), f = p - cell;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x), mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x), f.y) * 2.0 - 1.0;
}
void main() {
    float aside = 1.0 - vAt.x * vAt.x, along = vAt.y;
    // It begins at once above what is hot, and gets lost on its way.
    float share = aside * aside * smoothstep(-1.0, 0.1, along) * (1.0 - smoothstep(0.35, 2.0, along));
    // Only what lies behind the hot air wavers.
    share *= smoothstep(-0.7, 0.5, (distanceAt(ivec2(vPixel)) - vDeep.x) / vDeep.y);
    if (share * vDeep.z < 0.02) {
        discard;
    }
    vec2 wave = waver(vAt.zw) + 0.55 * waver(vAt.zw * vec2(2.1, 1.7) + vec2(17.0, 5.0 - vAt.w * 0.6));
    bend(wave * vec2(1.0, 0.6) * share * vDeep.z);
}`;
/** Keeps the display out of it: what is drawn before this may waver, what comes later has a full alpha and stands still. */
export const FENCE_VERTEX = `
in vec2 corner;
void main() {
    gl_Position = vec4(corner, 0.0, 1.0);
}`;
export const FENCE_FRAGMENT = `
precision mediump float;
out vec4 outColor;
void main() {
    outColor = vec4(0.0, 0.0, 0.0, 254.0 / 255.0);
}`;
