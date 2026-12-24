import { CORDS } from "./Cloth";
/** Canopies that can be seen at the same time, in the air and on the ground. */
export const CANOPIES = 24;
/** Numbers per canopy in `uCloths`. */
export const CLOTH_ROWS = 2;
/** Every so many gores one has the colour of the owner. */
const OWNED = CORDS / 4;
export const CLOTH_VERTEX = `
in vec3 aPlace;
in vec3 aNormal;
/** Gore, counted from cord to cord, way from the vent to the hem, number of the canopy. */
in vec3 aCell;
out vec3 vNormal;
out vec2 vCell;
flat out int vNumber;
void main() {
    vNormal = aNormal;
    vCell = aCell.xy;
    vNumber = int(aCell.z + 0.5);
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace, 1.0);
}`;
export const CLOTH_FRAGMENT = `
in vec3 vNormal;
in vec2 vCell;
flat in int vNumber;
/** Colour of the owner, share that is still there; colour of the cloth, snow on it. */
uniform vec4 uCloths[${CANOPIES * CLOTH_ROWS}];
uniform vec3 uSun;
/** How bright the sun shines, 0..1. */
uniform float uDay;
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
/** Soft lumps, 0..1. */
float lumps(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
void main() {
    vec4 owner = uCloths[vNumber * ${CLOTH_ROWS}], cloth = uCloths[vNumber * ${CLOTH_ROWS} + 1];
    // At last it falls to pieces, in lumps and along its threads.
    if (owner.a < 1.0 && lumps(vCell * vec2(2.0, 9.0)) * 0.75 + hash(floor(vCell * vec2(10.0, 44.0))) * 0.25 > owner.a * 1.05) {
        discard;
    }
#ifndef SHADOW
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    float gore = floor(vCell.x), across = abs(fract(vCell.x) - 0.5) * 2.0;
    // A gore is sewn from slanting panels, no two of which are quite alike.
    float slant = (fract(vCell.x) - 0.5) * (mod(gore, 2.0) < 0.5 ? 1.2 : -1.2), row = vCell.y * 6.0 + slant, panel = floor(row), edge = abs(fract(row) - 0.5) * 2.0;
    vec3 color = mod(gore, ${OWNED.toFixed(1)}) < 0.5 ? owner.rgb : cloth.rgb;
    color *= 0.94 + 0.1 * hash(vec2(gore, panel + 3.0));
    // Seams, and tape round the vent and along the hem.
    color *= 1.0 - 0.3 * smoothstep(0.86, 0.95, across) - 0.1 * smoothstep(0.9, 0.97, edge);
    color *= vCell.y > 0.965 || vCell.y < 0.03 ? 0.72 : 1.0;
    float white = cloth.a * smoothstep(0.25, 0.75, n.y + 0.35 * lumps(vCell * vec2(3.0, 12.0)) - 0.2);
    color = mix(color, vec3(0.86, 0.9, 0.97), white);
    // Thin cloth: the sun on one side of it shines through to the other one.
    float through = max(0.0, -dot(n, uSun)) * uDay * (1.0 - white);
    writeSurface(color * (1.0 + 0.25 * through), n, 0.04, 0.05 + 0.5 * through, 176 + vNumber);
#endif
}`;
export const CORD_VERTEX = `
/** Share of the way along the cord, side. */
in vec2 aCorner;
/** Begin, width; end, how far it hangs through; tone, height of the ground below it. */
in vec4 aFrom;
in vec4 aTo;
in vec2 aLook;
uniform vec2 uPixel3;
flat out float vTone;
void main() {
    float t = aCorner.x;
    vec3 at = mix(aFrom.xyz, aTo.xyz, t), way = aTo.xyz - aFrom.xyz;
    at.y = max(at.y - aTo.w * 4.0 * t * (1.0 - t), aLook.y + 1.5);
    way.y -= aTo.w * 4.0 * (1.0 - 2.0 * t);
    vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), side = cross(way, back);
    side *= aCorner.y * max(aFrom.w, uPixel3.x * 0.62) * 0.5 / max(length(side), 0.001);
    vTone = aLook.x;
    gl_Position = projectionMatrix * viewMatrix * vec4(at + side, 1.0);
}`;
export const CORD_FRAGMENT = `
flat in float vTone;
void main() {
#ifndef SHADOW
    writeSurface(vec3(0.74, 0.7, 0.58) * vTone, vec3(0.0, 1.0, 0.0), 0.0, 0.0, 0);
#endif
}`;
