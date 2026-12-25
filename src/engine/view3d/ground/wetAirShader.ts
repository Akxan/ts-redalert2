import { createSquallShader } from '@/engine/vfx/air/wet/Squall';
import { TREMORS } from '@/engine/vfx/air/wet/Tremors';
import { FILM_BYTES, LEVEL_BYTES } from '@/engine/vfx/air/wet/BlownWater';
import { PRESS_REACH, PRESS_ZERO } from './PressField';
/**
 * GLSL: what moving air does to the water on the ground, see `BlownWater` and `Squall`. Expects the painter of the land, LAND_AIR and
 * `hollow` of the land shader, and the picture of the pressed grass, in whose free channels it is stored.
 */
export const WET_AIR = `
uniform float uBlownOn;
${createSquallShader('uNoise')}
${TREMORS}
/** Water that stands on the ground, changed by the air: level of the puddles, and the film: 1 = soaked by what was thrown there, -1 = blown dry. */
vec2 blownAt(vec2 p) {
    // The places of the picture are half a metre wide, their borders must not be seen.
    p += (noiseAt(p, 900.0).rg - 0.5) * 70.0;
    return (textureLod(uPress, p / ${PRESS_REACH}.0, 0.0).ba * 255.0 - ${PRESS_ZERO}.0) * vec2(${(1 / LEVEL_BYTES).toFixed(6)}, ${(1 / FILM_BYTES).toFixed(6)});
}
/** A gale leans the water of a puddle: it leaves the bank from which the wind comes and climbs the other one. In units of the level. */
float leanAt(vec2 p) {
    return 0.42 * uSquall.z * clamp(hollow(p + uSquall.xy * 44.0) - hollow(p - uSquall.xy * 44.0), -0.16, 0.16);
}
/** Small steep waves that a gale drives over it, higher the further they have come. Height -1..1 and white crests 0..1. */
vec2 chopAt(vec2 p) {
    vec2 q = vec2(dot(p, uSquall.xy), dot(p, vec2(-uSquall.y, uSquall.x)));
    vec4 broad = noiseAt(q + 170.0, 1500.0), fine = noiseAt(p, 460.0);
    float wave = 0.62 * sin(6.2831853 * (q.x / 45.0 - uTime * 4.0 + broad.r * 2.4 + fine.r * 0.7)) + 0.38 * sin(6.2831853 * (q.x / 27.0 + q.y / 210.0 - uTime * 5.5 + broad.b * 3.0));
    float gathered = smoothstep(0.25, 0.75, broad.g);
    return vec2(wave * (0.45 + 0.55 * gathered), smoothstep(0.42, 0.92, wave) * gathered);
}
/** Share of the wet film that a gale has dried already: first what faces it and what stands out, the lee of every bump stays dark for long. */
float driedAt(vec2 p, vec2 slope) {
    float far = hollow(p + uSquall.xy * 70.0), near = hollow(p - uSquall.xy * 70.0);
    return uSquall.z * 0.8 * smoothstep(0.35, 0.95, 0.42 * (far + near) + 1.5 * (far - near) + 2.2 * dot(slope, uSquall.xy));
}
/** Water that a storm chases over a road in thin sheets, 0..1. */
float chaseAt(vec2 p) {
    vec2 q = vec2(dot(p, uSquall.xy), dot(p, vec2(-uSquall.y, uSquall.x)));
    float run = textureLod(uNoise, vec2((q.x - uSquallWay * 0.5) / 4096.0, q.y / 1100.0 + 0.31), 0.0).b * 0.6 + textureLod(uNoise, vec2((q.x - uSquallWay * 0.5) / 2048.0, q.y / 380.0), 0.0).g * 0.4;
    return smoothstep(0.56, 0.86, run) * uSquall.z;
}`;
