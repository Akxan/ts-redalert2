/** What a figure on its way through time adds to every instance, see `Phase`. */
export const PHASE_FIELDS = ['aPhase', 'aCharge', 'aCore', 'aSpan'];
/** Colours of the light that time gives off, from the shade to the glare. The same for models, cubes and spheres. */
export const TIME_COLORS = `
const vec3 TIME_DEEP = vec3(0.055, 0.105, 0.33), TIME_BLUE = vec3(0.20, 0.47, 0.94), TIME_LIGHT = vec3(0.55, 0.83, 1.0), TIME_PALE = vec3(0.93, 0.98, 1.0);
/** Four clear tones, 0 = deep .. 1 = glare. */
vec3 timeTone(float light) {
    return light < 0.25 ? TIME_DEEP : light < 0.55 ? TIME_BLUE : light < 0.82 ? TIME_LIGHT : TIME_PALE;
}
`;
/**
 * The order in which the cubes of a thing leave: from the outside in, with whole slices that hurry on ahead.
 * Models and the cubes that fly off them must agree on it.
 */
export const CUBE_ORDER = `
float cubeHash(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
/**
 * @param cube Number of the cube on all three axes, 0 = the first one behind the middle of the thing
 * @param edge Its edge, @param span half the size of the thing, both in the units of the model
 * @return Share of the others that leave before it, 0..0.97
 */
float stayOf(vec3 cube, float edge, vec3 span, float seed) {
    vec3 far = abs((cube + 0.5) * edge) / max(span, vec3(1.0));
    float out3 = max(max(far.x, far.z), far.y * 0.92);
    float own = cubeHash(cube + seed), slice = cubeHash(vec3(cube.y, seed, 5.0));
    return clamp((1.0 - out3) * 0.95 + own * 0.42 + slice * 0.22 - 0.08, 0.0, 0.97);
}
`;
/** Vertex shader, before `main`. */
export const PHASE_VERTEX = `
/** Share of its cubes that are gone, edge of a cube, number of its own, how strong an after-image is (0 = the thing itself). */
in vec4 aPhase;
/** How charged the rest is, hoar frost on it, light of what is about to leave, not used. */
in vec4 aCharge;
/** Middle and half the size of the model. */
in vec4 aCore;
in vec4 aSpan;
out vec3 vWhole;
flat out vec4 vPhase;
flat out vec4 vCharge;
flat out vec3 vSpan;
`;
/** In `main`, when the place in the model is known. */
export const PHASE_CORNER = `
    vWhole = local - aCore.xyz;
    vPhase = aPhase;
    vCharge = aCharge;
    vSpan = aSpan.xyz;
`;
/** Fragment shader, before `main`. */
export const PHASE_LOOK = `
in vec3 vWhole;
flat in vec4 vPhase;
flat in vec4 vCharge;
flat in vec3 vSpan;
uniform float uTime;
${TIME_COLORS}
${CUBE_ORDER}
/** An after-image: slices of it are there and gone again, and one can look through most of its pixels. */
bool isEchoed() {
    float beat = floor(uTime * 15.0), slice = floor(vWhole.y / (vPhase.y * 0.42));
    ivec3 grain = ivec3(floor(vWhole / 2.2));
    return cubeHash(vec3(slice, beat, vPhase.z)) < vPhase.w && ((grain.x + grain.y + grain.z) & 1) == 0 && ((grain.x + grain.z) & 2) == 0;
}
#ifndef SHADOW
/**
 * @param stays See stayOf, @param pixel world units per pixel
 * @param isInside Seen through a hole in the hull
 */
void phaseSurface(vec3 cube, float stays, float pixel, bool isInside, inout vec3 color, inout float gloss, inout float glow) {
    if (vPhase.w > 0.0) {
        float bright = dot(color, vec3(0.3, 0.59, 0.11));
        color = timeTone(0.1 + bright * 0.7);
        gloss = 0.0;
        glow = 0.92;
        return;
    }
    float beat = floor(uTime * 15.0);
    vec3 facing = abs(normalize(cross(dFdx(vWhole), dFdy(vWhole))));
    if (isInside) {
        // The hull is hollow and full of light.
        float flicker = cubeHash(cube + floor(uTime * 9.0));
        color = timeTone(0.12 + 0.62 * flicker * vCharge.x);
        gloss = 0.0;
        glow = 0.9;
        return;
    }
    // Frost comes in needles, first on what looks up, and melts pixel by pixel.
    if (vCharge.y > 0.0) {
        vec3 needle = floor(vec3(vWhole.x + vWhole.z * 0.4, vWhole.y * 0.5, vWhole.z - vWhole.x * 0.4) / 2.4);
        float rime = cubeHash(needle) * 0.6 + cubeHash(floor(vWhole / 9.0)) * 0.4;
        float cover = smoothstep(1.02 - vCharge.y, 1.1 - vCharge.y, rime) * (facing.y > 0.55 ? 1.0 : 0.42);
        color = mix(color, mix(vec3(0.62, 0.72, 0.82), vec3(0.93, 0.97, 1.0), cubeHash(needle + 3.0)), cover * 0.72);
        gloss = mix(gloss, 0.5, cover * 0.7);
    }
    // Light runs along the borders of the cubes and jumps from one to the next.
    vec3 part = vWhole / vPhase.y - cube, side = min(part, 1.0 - part) * vPhase.y;
    side += step(0.62, facing) * 1000.0;
    float edge = min(side.x, min(side.y, side.z)), wide = max(0.9, pixel * 0.8);
    float wave = fract(stays * 1.4 - uTime * 0.9 + vPhase.z), run = smoothstep(0.72, 0.98, wave);
    float seam = step(edge, wide) * smoothstep(0.02, 0.5, vCharge.x) * run;
    float soon = 1.0 - smoothstep(0.0, 0.13, stays - vPhase.x);
    soon = vPhase.x > 0.0 ? soon * vCharge.z : 0.0;
    float flash = step(0.99 - 0.02 * vCharge.x, cubeHash(cube + beat)) * step(0.25, vCharge.x);
    // What is out of time loses the warm colours first.
    color = mix(color, color * vec3(0.72, 0.9, 1.1) + vec3(0.0, 0.01, 0.03), vCharge.x * 0.7);
    float light = max(max(seam, soon * (0.55 + 0.45 * step(edge, wide * 2.0))), flash * 0.6);
    if (light > 0.08) {
        color = mix(color, timeTone(0.3 + 0.7 * light), smoothstep(0.08, 0.5, light));
        glow = max(glow, smoothstep(0.08, 0.6, light));
        gloss *= 1.0 - light;
    }
}
#endif
`;
