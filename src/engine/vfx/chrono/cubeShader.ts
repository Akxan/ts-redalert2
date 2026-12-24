import { CUBE_ORDER, TIME_COLORS } from "@/engine/view3d/phase/phase.glsl";
/** Things that can fall apart at the same time. */
export const BODIES = 24;
/** Numbers per body, see `uBodies`. */
export const BODY_ROWS = 6;
/** Way that a cube makes, in shares of the whole course. */
export const FLIGHT = 0.42;
export const CUBE_VERTEX = `
in vec3 aCorner;
in vec3 aSide;
/** Number of the cube on all three axes of its body, and of that body. */
in vec4 aCube;
in vec4 aInk;
/**
 * place, size; turn; course (0 = whole .. 1 + FLIGHT = all of it is gone), edge of a cube, seed, how bright they get;
 * middle of the model; half its size; the point into which they are drawn, and how far they turn around it.
 */
uniform vec4 uBodies[${BODIES * BODY_ROWS}];
out vec3 vInk;
out vec3 vCorner;
flat out vec3 vNormal;
flat out float vGlow;
${CUBE_ORDER}
vec3 turned(vec4 q, vec3 v) {
    return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
vec4 around(vec3 axis, float angle) {
    return vec4(axis * sin(angle * 0.5), cos(angle * 0.5));
}
void main() {
    int row = int(aCube.w + 0.5) * ${BODY_ROWS};
    vec4 place = uBodies[row], turn = uBodies[row + 1], course = uBodies[row + 2], goal = uBodies[row + 5];
    vec3 core = uBodies[row + 3].xyz, span = uBodies[row + 4].xyz;
    float t = (course.x - stayOf(aCube.xyz, course.y, span, course.z)) / ${FLIGHT.toFixed(2)};
    if (t <= 0.0 || t >= 1.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float a = cubeHash(aCube.xyz + 1.7), b = cubeHash(aCube.zxy + 4.1), size = course.y * place.w;
    vec3 middle = turned(turn, core * place.w) + place.xyz, home = turned(turn, (core + (aCube.xyz + 0.5) * course.y) * place.w) + place.xyz;
    vec3 aside = home - middle + vec3(a - 0.5, 0.35, b - 0.5) * size * 2.0;
    aside /= max(length(aside), 0.001);
    // It comes loose, hangs in the air for a moment, and is drawn away faster and faster.
    float loose = 1.0 - pow(1.0 - min(t * 2.2, 1.0), 3.0), drawn = pow(smoothstep(0.22, 1.0, t), 1.6);
    vec3 at = home + aside * loose * size * (0.7 + 2.6 * a * a) + vec3(0.0, loose * size * 1.1 * b, 0.0);
    vec3 way = at - goal.xyz;
    float angle = goal.w * drawn * (0.75 + 0.5 * b), s = sin(angle), c = cos(angle);
    way.xz = mat2(c, s, -s, c) * way.xz;
    // The way to the middle is not straight: it dips down to it from above.
    at = goal.xyz + way * (1.0 - drawn) + vec3(0.0, sin(drawn * 3.1416) * length(way) * 0.16, 0.0);
    vec3 axis = normalize(vec3(a - 0.5, 0.35 + b, 0.5 - fract(a * 7.0)));
    vec4 spin = around(axis, t * t * (3.0 + 9.0 * a));
    float half3 = size * 0.5 * mix(0.98, 0.42, smoothstep(0.1, 0.95, t)) * (1.0 - smoothstep(0.9, 1.0, t));
    vNormal = turned(turn, turned(spin, aSide));
    vCorner = aCorner;
    vInk = aInk.rgb;
    vGlow = (0.2 * smoothstep(0.0, 0.1, t) + 0.8 * smoothstep(0.3, 0.95, t)) * course.w * (0.7 + 0.6 * a);
    gl_Position = projectionMatrix * viewMatrix * vec4(at + turned(turn, turned(spin, aCorner * half3)), 1.0);
}`;
export const CUBE_FRAGMENT = `
in vec3 vInk;
in vec3 vCorner;
flat in vec3 vNormal;
flat in float vGlow;
#ifndef SHADOW
${TIME_COLORS}
#endif
void main() {
#ifndef SHADOW
    // Light comes in along the edges first and takes hold of the whole cube.
    vec3 far = abs(vCorner);
    float rim = max(max(min(far.x, far.y), min(far.y, far.z)), min(far.x, far.z)), light = clamp(vGlow * (0.4 + 1.5 * smoothstep(0.7, 0.92, rim)), 0.0, 1.0);
    vec3 cold = mix(vInk, vInk * vec3(0.72, 0.9, 1.1) + vec3(0.02, 0.04, 0.07), clamp(vGlow * 1.5, 0.0, 1.0));
    float shine = smoothstep(0.18, 0.5, light);
    writeSurface(mix(cold, timeTone(0.3 + light * 0.62 + 0.08 * vNormal.y), shine), normalize(vNormal), 0.3 * (1.0 - shine), shine > 0.04 ? shine * 0.94 : 0.0, 0);
#endif
}`;
