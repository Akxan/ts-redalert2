import { POINTS } from "./Arm";
/** Arms that can be seen at the same time. */
export const ARMS = 64;
/** The tube around the line of points, built on the graphics card. */
export const ARM_VERTEX = `
/** Number of the point along the arm, angle around it: 0 = the side with the suckers. */
in vec2 aCorner;
/** A row for every arm: place and radius of its points, then across which way its suckers look, and how it differs from the others. */
uniform sampler2D uSpines;
out vec3 vNormal;
out vec3 vSkin;
flat out int vArm;
void main() {
    int arm = gl_InstanceID, i = int(aCorner.x + 0.5);
    vec4 here = texelFetch(uSpines, ivec2(i, arm), 0), look = texelFetch(uSpines, ivec2(${POINTS}, arm), 0);
    vec3 way = normalize(texelFetch(uSpines, ivec2(min(i + 1, ${POINTS - 1}), arm), 0).xyz - texelFetch(uSpines, ivec2(max(i - 1, 0), arm), 0).xyz);
    vec3 across = normalize(look.xyz - way * dot(look.xyz, way)), inner = cross(across, way);
    // It lies flat on what it holds.
    vec3 around = inner * cos(aCorner.y) + across * sin(aCorner.y), at = here.xyz + (inner * cos(aCorner.y) * 0.84 + across * sin(aCorner.y) * 1.1) * here.w;
    vNormal = around;
    vSkin = vec3(aCorner.x, aCorner.y, here.w);
    vArm = arm;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
export const ARM_FRAGMENT = `
in vec3 vNormal;
in vec3 vSkin;
flat in int vArm;
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
float lumps(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
void main() {
#ifndef SHADOW
    vec3 n = normalize(vNormal);
    float angle = vSkin.y, along = vSkin.x, belly = smoothstep(0.15, 0.62, cos(angle)), number = float(vArm);
    // Rough skin that is darker on the back, with spots.
    float rough = lumps(vec2(along * 1.6 + number * 7.0, angle * 2.2)), spots = smoothstep(0.6, 0.74, lumps(vec2(along * 3.4 + number * 3.0, angle * 3.6 + 9.0)));
    vec3 color = mix(vec3(0.36, 0.17, 0.17), vec3(0.6, 0.3, 0.24), rough);
    color = mix(color, vec3(0.25, 0.11, 0.14), spots * 0.75);
    color = mix(color, vec3(0.86, 0.55, 0.58), belly * 0.85);
    // Two rows of suckers, each a pale ring around a dark hole.
    vec2 cup = vec2(fract(along * 1.55 + (angle > 0.0 ? 0.5 : 0.0)) - 0.5, (abs(angle) - 0.44) * 1.25);
    float far = length(cup);
    if (vSkin.z > 4.0 && far < 0.46) {
        color = far < 0.2 ? vec3(0.44, 0.16, 0.22) : vec3(0.98, 0.8, 0.76);
        n = normalize(n + 0.25 * vec3(cup.x, 0.0, cup.y));
    }
    writeSurface(color, n, 0.62, 0.0, 200 + vArm % 48);
#endif
}`;
