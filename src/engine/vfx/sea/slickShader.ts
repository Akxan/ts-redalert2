import { PIXEL_IN_WORLD, PIXEL_RISE } from "../core/SpriteBatch";
import { SHORE_CELLS } from "./Coastline";
/** Masks of coast tiles along one side of their texture. */
export const MASK_SLOTS = 32;
/** The densities of a cloud are stored as a share of this. */
const MOST_DENSITY = 2;
/** Moves the film a little towards the viewer, so that the picture of the water does not cover it. */
const NEARER = PIXEL_IN_WORLD * Math.sqrt(3);
/** Adds up all patches: one texel per art pixel, red for blood, green for oil, blue for ink. */
export const PATCH_VERTEX_SHADER = `
precision highp float;
uniform vec4 uWindow;
in vec2 corner;
in vec4 aPlace;
in vec4 aAxes;
in vec4 aInk;
out vec2 vCorner;
out vec4 vInk;
void main() {
    vec2 at = aPlace.xy + aAxes.xy * corner.x + aAxes.zw * corner.y;
    gl_Position = vec4((at - uWindow.xy) / uWindow.zw * 2.0 - 1.0, 0.0, 1.0);
    vCorner = corner;
    vInk = aInk * aPlace.z;
}`;
export const PATCH_FRAGMENT_SHADER = `
precision highp float;
in vec2 vCorner;
in vec4 vInk;
out vec4 fragColor;
void main() {
    float rest = max(0.0, 1.0 - dot(vCorner, vCorner));
    fragColor = vInk * (rest * rest / ${MOST_DENSITY.toFixed(1)});
}`;
export const FILM_VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec2 corner;
in vec4 aTile;
in vec4 aTint;
out vec2 vPlace;
flat out vec4 vTile;
flat out vec3 vTint;
void main() {
    vPlace = aTile.xy + corner;
    vec4 view = modelViewMatrix * vec4((aTile.x + corner.x) * 256.0, aTile.z, (aTile.y + corner.y) * 256.0, 1.0);
    view.z += ${NEARER.toFixed(4)};
    gl_Position = projectionMatrix * view;
    vTile = vec4(aTile.xy, floor(aTile.z / ${PIXEL_RISE.toFixed(5)} + 0.5), aTile.w);
    vTint = aTint.rgb * (255.0 / 128.0);
}`;
export const FILM_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uDensity;
uniform sampler2D uNoise;
uniform sampler2D uShore;
/** First art pixel of the densities and their number. */
uniform vec4 uWindow;
/** Origin of the map in device pixels: exact, then rounded. */
uniform vec4 uOrigin;
uniform float uPixel;
uniform float uTime;
uniform float uCold;
uniform float uSolid;
/** Direction of the streaks. */
uniform vec2 uStreak;
in vec2 vPlace;
flat in vec4 vTile;
flat in vec3 vTint;
out vec4 fragColor;
vec4 noiseAt(vec2 at) {
    return texture(uNoise, (uSolid > 0.5 ? at : floor(at) + 0.5) / 256.0);
}
/** Lays a colour over what is there already. */
void cover(inout vec4 below, vec3 color, float alpha) {
    below = vec4(color * alpha, alpha) + below * (1.0 - alpha);
}
void main() {
    vec2 cell = floor((gl_FragCoord.xy - uOrigin.zw) / uPixel);
    cell = vec2(cell.x, vTile.z - 1.0 - cell.y);
    // The 3D view sees it from any side: there the place on the water counts, in the pixels of the classic view.
    bool isSolid = uSolid > 0.5;
    if (isSolid) {
        cell = vec2(vPlace.x - vPlace.y, (vPlace.x + vPlace.y) * 0.5) * 30.0;
    }
    if (vTile.w > 0.5) {
        vec2 flat2 = (cell + 0.5) * vec2(1.0, 2.0) * ${(256 / 60).toFixed(6)};
        vec2 local = (isSolid ? vPlace - vTile.xy : vec2(flat2.y + flat2.x, flat2.y - flat2.x) / 256.0 - vTile.xy) * ${SHORE_CELLS}.0;
        vec2 slot = vec2(mod(vTile.w, ${MASK_SLOTS}.0), floor(vTile.w / ${MASK_SLOTS}.0)) * ${SHORE_CELLS}.0;
        vec2 at = slot + clamp(local, 0.5, ${SHORE_CELLS - 1}.5);
        if (texture(uShore, at / ${MASK_SLOTS * SHORE_CELLS}.0).r < 0.5) {
            discard;
        }
    }
    // Two layers of slow noise that slide over each other: the shape never stands still and never repeats.
    vec2 wide = cell * vec2(1.0, 2.0);
    vec4 slow = noiseAt(wide * 0.62 + vec2(uTime * 1.3, -uTime * 0.8));
    vec4 other = noiseAt(wide * 0.95 + vec2(-uTime * 1.1, uTime * 1.5) + 97.0);
    vec2 bend = (vec2(slow.r, other.r) - 0.5) * vec2(26.0, 13.0);
    vec2 uv = (isSolid ? cell + bend - uWindow.xy : cell + 0.5 + floor(bend + 0.5) - uWindow.xy) / uWindow.zw;
    vec3 density = texture(uDensity, uv).rgb * ${MOST_DENSITY.toFixed(1)};
    if (max(density.r, max(density.g, density.b)) < 0.03) {
        discard;
    }
    // Wind and current comb everything into streaks, the thinner it is the more.
    vec2 combed = vec2(dot(wide, uStreak), dot(wide, vec2(-uStreak.y, uStreak.x)));
    float streak = noiseAt(combed * vec2(0.34, 1.45) + vec2(uTime * 1.2, 0.0)).g;
    float rough = noiseAt(wide * 2.1 + vec2(uTime * 0.7, uTime * 0.5) + 31.0).g;
    density *= 0.3 + 1.05 * streak + 0.35 * rough;
    float grain = isSolid ? 1.0 : mod(cell.x + cell.y, 2.0);
    float glint = noiseAt(combed * vec2(0.5, 3.1) + vec2(-uTime * 4.0, uTime * 0.6) + 11.0).g;
    vec4 result = vec4(0.0);
    float oil = density.g;
    if (oil > 0.05) {
        cover(result, vec3(0.028, 0.034, 0.045), oil > 0.62 ? 0.86 : oil > 0.3 ? 0.62 : 0.34);
        // Where the film is thin, light breaks into narrow bands of colour that follow its edge.
        float depth = (0.6 - oil) * 13.0 + slow.r * 2.5;
        float hue = mod(floor(depth), 5.0);
        vec3 shimmer = hue < 0.5 ? vec3(0.35, 0.27, 0.56) : hue < 1.5 ? vec3(0.2, 0.44, 0.62) :
            hue < 2.5 ? vec3(0.32, 0.6, 0.47) : hue < 3.5 ? vec3(0.76, 0.66, 0.34) : vec3(0.68, 0.38, 0.4);
        if (oil < 0.6 && other.b + rough * 0.6 > 0.82) {
            cover(result, shimmer, oil > 0.16 ? 0.5 : 0.32);
        }
    }
    float ink = density.b;
    if (ink > 0.08) {
        vec3 dark = ink > 0.55 ? vec3(0.045, 0.04, 0.075) : ink > 0.26 ? vec3(0.09, 0.09, 0.16) : vec3(0.17, 0.19, 0.31);
        cover(result, dark, ink > 0.55 ? 0.93 : ink > 0.26 ? 0.8 : ink > 0.14 || grain > 0.5 ? 0.5 : 0.0);
    }
    float blood = density.r * (1.0 + 0.25 * uCold);
    if (blood > 0.06) {
        float tone = blood > 0.78 ? 3.0 : blood > 0.42 ? 2.0 : blood > 0.17 ? 1.0 : 0.0;
        // Crests of small waves shine through.
        tone -= step(0.84, glint) * step(1.0, tone);
        vec3 red = tone > 2.5 ? vec3(0.27, 0.03, 0.035) : tone > 1.5 ? vec3(0.43, 0.055, 0.05) :
            tone > 0.5 ? vec3(0.6, 0.11, 0.1) : vec3(0.7, 0.29, 0.29);
        float alpha = tone > 2.5 ? 0.93 : tone > 1.5 ? 0.86 : tone > 0.5 ? 0.7 : blood > 0.1 || grain > 0.5 ? 0.42 : 0.0;
        cover(result, mix(red, red * vec3(0.72, 0.7, 0.8), uCold), alpha);
    }
    if (isSolid) {
        // It thins out softly where the classic view has a pattern of dots.
        result *= smoothstep(0.03, 0.14, max(density.r, max(density.g, density.b)));
    }
    if (result.a < 0.02) {
        discard;
    }
    fragColor = vec4(result.rgb * vTint, result.a);
}`;
