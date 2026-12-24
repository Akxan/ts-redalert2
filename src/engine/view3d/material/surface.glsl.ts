/**
 * What every fragment shader of a solid thing writes. Colours are those of the screen (gamma), without any light:
 * the light comes later, for the whole picture at once.
 */
export const SURFACE_OUTPUT = `
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outShape;
vec2 packNormal(vec3 n) {
    n /= abs(n.x) + abs(n.y) + abs(n.z);
    vec2 e = n.y >= 0.0 ? n.xz : (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0);
    return e * 0.5 + 0.5;
}
/**
 * color   as shown in full daylight
 * normal  in the world, unit length
 * gloss   0 dry .. 1 mirror
 * glow    0 takes light .. 1 shines by itself
 * id      0 = ground, grass and everything without an outline, else 1..255, different for things next to each other
 */
void writeSurface(vec3 color, vec3 normal, float gloss, float glow, int id) {
    // The lowest steps mean something else, see below.
    outColor = vec4(color, glow < 0.04 ? 0.0 : glow);
    outShape = vec4(packNormal(normal), gloss, float(id) / 255.0);
}
/** Iron whose edges glow: 1..5 dark red, more = pale, by as much as is above 5. */
void writeSeams(vec3 color, vec3 normal, float gloss, float seams, int id) {
    outColor = vec4(color, floor(clamp(seams, 0.0, 9.0) + 0.5) / 255.0);
    outShape = vec4(packNormal(normal), gloss, float(id) / 255.0);
}
`;
/** For shaders that read the pictures of the solid things. */
export const SURFACE_INPUT = `
uniform sampler2D uColor;
uniform sampler2D uShape;
uniform highp sampler2D uDepth;
uniform vec4 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec3 uFrame;
vec3 unpackNormal(vec2 e) {
    e = e * 2.0 - 1.0;
    float y = 1.0 - abs(e.x) - abs(e.y);
    vec2 h = y >= 0.0 ? e : (1.0 - abs(e.yx)) * vec2(e.x >= 0.0 ? 1.0 : -1.0, e.y >= 0.0 ? 1.0 : -1.0);
    return normalize(vec3(h.x, y, h.y));
}
/** World units between the camera and the thing seen at a pixel. */
float distanceAt(ivec2 p) {
    return texelFetch(uDepth, p, 0).r * uEye.w;
}
/** Place in the world. uFrame = size of the picture in pixels, world units per pixel. */
vec3 placeAt(vec2 pixel, float distance) {
    vec2 q = (pixel - uFrame.xy * 0.5) * uFrame.z;
    return uEye.xyz + uRight * q.x + uUp * q.y - uBack * distance;
}
`;
