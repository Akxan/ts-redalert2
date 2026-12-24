import { PIXEL_RISE } from "../../../core/SpriteBatch";
import { VOXEL } from "../../art/WreckArt";
/** World units below the water in which a hull can still be seen. */
const CLEAR_DEPTH = 190;
const PARS_VERTEX = `
uniform mat4 uToShip;
out vec3 vHull;
out float vHeight;`;
const VERTEX = `
    vHull = (uToShip * vec4(transformed, 1.0)).xyz;
    vHeight = (modelMatrix * vec4(transformed, 1.0)).y;`;
const SHARED_FRAGMENT = `
/** Height of the water. */
uniform float uLevel;
/** Where the ship breaks, and which side is left: 1 = in front of it, -1 = behind it, 0 = all of it. */
uniform vec2 uCut;
/** A hole: its middle in the space of the ship, and its radius. */
uniform vec4 uHole;
in vec3 vHull;
in float vHeight;
const float VOXEL = ${VOXEL.toFixed(4)};
float hullHash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.103, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
}
/** The block of the model that a place belongs to. */
vec3 hullCell() {
    vec3 outside = normalize(cross(dFdx(vHull), dFdy(vHull)));
    return floor((vHull - outside * (gl_FrontFacing ? 2.0 : -2.0)) / VOXEL);
}
/** World units to the ragged edge of a break or a hole, negative = nothing is left here. */
float hullLeft(vec3 cell) {
    vec3 at = (cell + 0.5) * VOXEL;
    float left = 1000.0;
    if (uCut.y != 0.0) {
        float ragged = hullHash(vec3(cell.yz, 3.0)) * 3.0 + hullHash(vec3(floor(cell.yz / 3.0), 5.0)) * 6.0 - 4.5;
        left = (at.x - uCut.x) * uCut.y - ragged * VOXEL;
    }
    if (uHole.w > 0.0) {
        left = min(left, length(at - uHole.xyz) - uHole.w * (0.75 + 0.5 * hullHash(floor(cell / 2.0) + 7.0)));
    }
    return left;
}`;
const PARS_FRAGMENT = `${SHARED_FRAGMENT}
/** The hull is red below this height. */
uniform float uPaint;
uniform vec3 uBottom;
uniform float uSoot;
/** Glow of the torn edges, 0 to 1. */
uniform float uHeat;
/** Light of the map. */
uniform vec3 uTint;`;
const CLIP = `
    if (vHeight < uLevel) {
        discard;
    }
    vec3 cell = hullCell();
    float left = hullLeft(cell);
    if (left < 0.0) {
        discard;
    }`;
const PAINT = `
    float dirt = hullHash(floor(cell / vec3(4.0, 1.0, 2.0)));
    float height = (cell.y + 0.5) * VOXEL;
    if (height < uPaint) {
        // Paint against weed, with some weed and rust all the same. Colours are linear here.
        float level = abs(normalize(cross(dFdx(vHull), dFdy(vHull))).y);
        bool isSeam = mod(cell.x, 11.0) < 1.0 || mod(cell.z + 40.0 + floor(cell.x / 11.0) * 3.0, 7.0) < 1.0;
        diffuseColor.rgb = uBottom * (level > 0.86 ? 1.55 : level > 0.45 ? 1.0 : 0.5) * (isSeam ? 0.6 : 1.0);
        diffuseColor.rgb = dirt > 0.88 ? vec3(0.026, 0.034, 0.012) : dirt < 0.1 ? vec3(0.055, 0.016, 0.006) : diffuseColor.rgb;
    }
    else if (height < uPaint + VOXEL) {
        diffuseColor.rgb = vec3(0.004);
    }
    float burnt = max(uSoot * step(hullHash(floor(cell / 2.0) + 11.0), 0.25 + uSoot * 0.7), 1.0 - left / (5.0 * VOXEL));
    diffuseColor.rgb *= 1.0 - 0.8 * clamp(burnt, 0.0, 1.0);`;
const FINISH = `
    if (!gl_FrontFacing) {
        // Decks and frames inside of the open hull.
        float deck = step(mod(cell.y, 4.0), 0.5);
        float frame = step(mod(cell.x, 6.0), 0.5);
        gl_FragColor.rgb = mix(vec3(0.055, 0.045, 0.045), vec3(0.2, 0.15, 0.12), max(deck, frame * 0.6)) * uTint;
        gl_FragColor.rgb += vec3(0.85, 0.3, 0.04) * uHeat * step(0.45, hullHash(cell + 21.0)) * step(left, 14.0 * VOXEL) * 0.6;
    }
    float glow = uHeat * (1.0 - left / (3.0 * VOXEL));
    if (glow > 0.12) {
        gl_FragColor.rgb = glow > 0.62 ? vec3(1.0, 0.82, 0.35) : glow > 0.34 ? vec3(0.95, 0.42, 0.07) : vec3(0.5, 0.12, 0.03);
    }
    float freeboard = vHeight - uLevel;
    if (freeboard < ${(PIXEL_RISE * 1.1).toFixed(2)}) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb * 0.6, vec3(0.72, 0.86, 0.88) * uTint, step(0.45, hullHash(vec3(cell.xz, 2.0))) * 0.8);
    }
    gl_FragColor.a = 1.0;`;
/** Adds the break, the red bottom, soot and the water to a shader of three.js for models. */
export function wreckVertexShader(shader: string): string {
    return shader.replace("#include <common>", "#include <common>\n" + PARS_VERTEX)
        .replace("#include <project_vertex>", "#include <project_vertex>\n" + VERTEX);
}
export function wreckFragmentShader(shader: string): string {
    return shader.replace("#include <common>", "#include <common>\n" + PARS_FRAGMENT)
        .replace("#include <clipping_planes_fragment>", CLIP)
        .replace("#include <specularmap_fragment>", PAINT + "\n#include <specularmap_fragment>")
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n" + FINISH);
}
export const DEEP_VERTEX_SHADER = `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
${PARS_VERTEX}
void main() {
    vec3 transformed = position;
    ${VERTEX}
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    // Always in front of the picture of the water.
    gl_Position.z = -0.99 * gl_Position.w;
}`;
/** What is below the water: the darker of it and the water is shown, so it does not matter which side is drawn first. */
export const DEEP_FRAGMENT_SHADER = `
precision highp float;
uniform float uPaint;
/** Device pixels per art pixel. */
uniform float uPixel;
out vec4 fragColor;
${SHARED_FRAGMENT}
void main() {
    float depth = (uLevel - vHeight) / ${CLEAR_DEPTH.toFixed(1)};
    vec3 cell = hullCell();
    if (depth < 0.0 || depth > 1.0 || hullLeft(cell) < 0.0) {
        discard;
    }
    vec2 pixel = floor(gl_FragCoord.xy / uPixel);
    float grain = fract(dot(mod(pixel, 4.0), vec2(0.25, 0.4375)) + 0.1) * 0.22;
    float seen = 1.0 - floor((depth + grain - 0.11) * 5.0) / 5.0;
    vec3 dark = (cell.y + 0.5) * VOXEL < uPaint ? vec3(0.17, 0.09, 0.12) : vec3(0.05, 0.13, 0.18);
    fragColor = vec4(mix(vec3(1.0), dark, step(0.05, seen) * (0.25 + 0.75 * seen)), 1.0);
}`;
