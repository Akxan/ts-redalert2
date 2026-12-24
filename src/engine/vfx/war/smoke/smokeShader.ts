import { toGlsl, type Tone } from "../../weather/layers/WeatherLayer";
/** Dark to light. */
const SMOKE: readonly Tone[] = [
    [0.063, 0.057, 0.055], [0.125, 0.112, 0.106], [0.2, 0.18, 0.169], [0.29, 0.263, 0.247], [0.396, 0.365, 0.341], [0.518, 0.486, 0.455],
];
const FIRE: readonly Tone[] = [[0.49, 0.11, 0.024], [0.788, 0.251, 0.039], [0.953, 0.475, 0.059]];
/** Turns of the lumps per second: after that time others have grown over them. */
const TURNOVER = 0.36;
/** Pictures per second of the classic view, like the frames of a drawn animation. */
const FRAMES = 14;
/** Lumps rise with the smoke, and new ones swell up between them. */
export const SMOKE_SHADER = `
uniform sampler2D uLumps;
uniform float uPixel;
uniform float uSolid;
uniform float uTime;
in vec2 vMap;
in vec4 vFlow;
in vec4 vDrift;
flat in vec3 vBase;
flat in vec3 vLight;
out vec4 fragColor;
vec2 cell;
/** Values in the middle of the big pixel this fragment belongs to. */
vec4 toCell(vec4 value) {
    vec2 way = (cell - vMap) * uPixel;
    return value + dFdx(value) * way.x - dFdy(value) * way.y;
}
/** Height and light of the lumps at a place, 0 to 1. The higher one hides the other. */
vec2 pickLump(vec2 a, vec2 b, float share) {
    a.x *= min(1.0, 2.0 - 2.0 * share);
    b.x *= min(1.0, 2.0 * share);
    return a.x > b.x ? a : b;
}
vec2 sampleLumps(vec2 at, vec2 jump, float size) {
    vec2 place = (uSolid > 0.5 ? at : floor(at) + 0.5) / 128.0;
    return pickLump(texture(uLumps, place + jump).rg, texture(uLumps, place + jump.yx).ba, size);
}
/** @param size 0 = small lumps, 1 = big ones */
vec2 readLumps(vec2 drift, float seed, float size) {
    float time = (uSolid > 0.5 ? uTime : floor(uTime * ${FRAMES}.0) / ${FRAMES}.0) * ${TURNOVER} + seed;
    vec2 at = cell - vBase.xy;
    vec2 way = drift / ${TURNOVER};
    float first = fract(time);
    float second = fract(time + 0.5);
    vec2 a = sampleLumps(at - way * first, floor(time) * vec2(0.37, 0.61) + seed, size);
    vec2 b = sampleLumps(at - way * second, floor(time + 0.5) * vec2(0.37, 0.61) + seed + 0.5, size);
    return pickLump(a, b, abs(1.0 - 2.0 * first));
}
const vec3 SMOKE[${SMOKE.length}] = vec3[](${toGlsl(SMOKE)});
const vec3 FIRE[${FIRE.length}] = vec3[](${toGlsl(FIRE)});
void main() {
    // The 3D view draws it as fine as the screen, and in even motion.
    cell = uSolid > 0.5 ? vMap : floor(vMap) + 0.5;
    vec4 flow = toCell(vFlow);
    float pale = 1.0 - toCell(vDrift).z;
    float body = 1.0 - flow.x * flow.x;
    if (body <= 0.0) {
        discard;
    }
    vec2 side = vec2(dFdx(vFlow.x), dFdy(vFlow.x));
    float width = 1.0 / max(length(side) * uPixel, 0.0001);
    vec2 lump = readLumps(vDrift.xy, vBase.z, smoothstep(5.0, 24.0, width));
    float thick = body * 1.3 + (lump.x - 0.5) * min(1.1, body * 4.0) - (1.0 - flow.y) * 1.45 - 0.2;
    if (thick <= 0.0) {
        discard;
    }
    // Round as a whole, lit from the upper left like everything else.
    float turn = flow.x * dot(normalize(side + 0.00001), vec2(-0.6, 0.8));
    float tone = lump.y * 2.5 + lump.x * 0.8 + turn * 0.9 + flow.z * 2.6 + pale * 2.2 - 0.45 - (thick < 0.12 ? 0.6 : 0.0);
    vec3 color = SMOKE[int(clamp(tone, 0.0, ${SMOKE.length - 1}.0))] * vLight;
    float heat = flow.w * (1.0 - smoothstep(0.02, 0.16, flow.z)) * 0.5 - lump.x;
    if (heat > 0.0) {
        color = FIRE[int(min(heat * 9.0, 2.0))];
    }
    float solid = thick < 0.12 ? 0.55 : thick < 0.26 ? 0.8 : 1.0;
    float alpha = solid * mix(0.96, 0.24, smoothstep(0.08, 0.8, flow.z)) * (1.0 - 0.4 * pale) * vDrift.w;
    fragColor = vec4(color * alpha, 1.0 - alpha);
}`;
