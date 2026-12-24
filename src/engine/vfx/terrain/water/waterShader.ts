import { BANK_PAINTER } from "../paint/waterBank";
import { WATER_PAINTER } from "../paint/waterSurface";
import { TOWARDS_VIEWER } from "../terrainShader";
import { RIPPLE_CELL } from "./Ripples";
export const WATER_VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform highp sampler2D uLight;
uniform vec3 uAmbient;
in vec3 position;
out vec2 vPlace;
out vec3 vLamp;
void main() {
    vPlace = position.xz;
    // The mean of the tiles that meet here: light runs smoothly over the water.
    vLamp = textureLod(uLight, position.xz / 256.0 / vec2(textureSize(uLight, 0)), 0.0).rgb * 1.99 * uAmbient;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    // In front of the land, which hides the water behind a hill.
    view.z += ${(TOWARDS_VIEWER + 1).toFixed(1)};
    gl_Position = projectionMatrix * view;
}`;
const HEAD = `
precision highp float;
precision highp int;
uniform float uTime;
uniform vec4 uWind;
uniform vec2 uPixel3;
uniform vec2 uView;
uniform highp sampler2D uNoise;
uniform highp sampler2D uShore;
/** First point of the field with the distance to the bank, and its size, in world units. */
uniform vec4 uField;
uniform vec4 uOrigin;
uniform float uPixel;
in vec2 vPlace;
in vec3 vLamp;
out vec4 fragColor;
/** Distance to the bank, softness of the bank, shade of bridges, water in the picture of the map. */
vec4 shoreAt(vec2 p) {
    return textureLod(uShore, (p - uField.xy) / uField.zw, 0.0);
}
/** Middle of the art pixel that this fragment belongs to. The grid is fixed to the map. */
vec2 artPixel() {
    vec2 cell = floor((gl_FragCoord.xy - uOrigin.zw) / uPixel);
    vec2 shift = (cell + 0.5) * uPixel - (gl_FragCoord.xy - uOrigin.xy);
    return vPlace + dFdx(vPlace) * shift.x + dFdy(vPlace) * shift.y;
}`;
export const BANK = `
Bank bankAt(vec2 p, vec4 here) {
    vec2 away = vec2(shoreAt(p + vec2(32.0, 0.0)).x - shoreAt(p - vec2(32.0, 0.0)).x, shoreAt(p + vec2(0.0, 32.0)).x - shoreAt(p - vec2(0.0, 32.0)).x);
    return Bank(here.x, away / max(length(away), 8.0), here.y, here.z);
}`;
export const RIPPLES = `
uniform highp sampler2D uRipples;
uniform vec4 uRippleGrid;
/** Slope (x, z) and foam of the waves that run over the water. */
vec3 ripplesAt(vec2 p) {
    vec2 cell = vec2(p.x - p.y, -p.x - p.y) * ${(Math.SQRT1_2 / RIPPLE_CELL).toFixed(7)} - uRippleGrid.xy;
    vec2 size = uRippleGrid.zw;
    if (any(lessThan(cell, vec2(1.0))) || any(greaterThan(cell, size - 2.0))) {
        return vec3(0.0);
    }
    vec4 here = textureLod(uRipples, cell / size, 0.0);
    float right = textureLod(uRipples, (cell + vec2(1.0, 0.0)) / size, 0.0).x - here.x;
    float up = textureLod(uRipples, (cell + vec2(0.0, 1.0)) / size, 0.0).x - here.x;
    return vec3(vec2(right - up, -right - up) * ${(Math.SQRT1_2 / RIPPLE_CELL).toFixed(7)}, here.z);
}`;
export const WATER_FRAGMENT_SHADER = `${HEAD}
${WATER_PAINTER}
${BANK}
${RIPPLES}
void main() {
    vec2 p = artPixel();
    vec4 here = shoreAt(p);
    if (here.x <= 0.0) {
        discard;
    }
    Bank bank = Bank(here.x, vec2(0.0), here.y, here.z);
    if (here.x < WATER_SURF) {
        bank = bankAt(p, here);
    }
#if WATER_DETAIL > 2
    vec3 ripple = ripplesAt(p);
#else
    vec3 ripple = vec3(0.0);
#endif
    fragColor = vec4(paintWater(p, bank, ripple).color * vLamp, 1.0);
}`;
export const BANK_FRAGMENT_SHADER = `${HEAD}
${WATER_PAINTER}
${BANK_PAINTER}
${BANK}
uniform float uSnow;
void main() {
    vec2 p = artPixel();
    vec4 here = shoreAt(p);
    if (here.x < BANK_LAND || here.x > BANK_WATER) {
        discard;
    }
    vec4 color = paintBank(p, bankAt(p, here), uSnow, here.a);
    fragColor = vec4(color.rgb * vLamp, color.a);
}`;
