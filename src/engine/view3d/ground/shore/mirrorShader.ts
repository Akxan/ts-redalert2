import { SURFACE_INPUT } from '../../material/surface.glsl';
/**
 * What stands at the bank and floats on the water is seen in it once more. Every pixel of the water looks up along its reflected
 * line of sight in the picture of the solid things. Defines: MIRROR_STEPS, MIRROR_ICE where ice lies along the banks.
 */
export const MIRROR_FRAGMENT_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
layout(location = 0) out vec4 outPicture;
${SURFACE_INPUT}
uniform highp sampler2D uNoise;
uniform highp sampler2D uShore;
uniform vec4 uField;
uniform float uTime;
/** Roughness, sun and rain, see the painter of the water. */
uniform vec3 uSea;
uniform vec3 uSunLight;
uniform vec3 uShade;
uniform vec3 uTint;
uniform float uOvercast;
in vec3 vPoint;
/** World units up the screen in which things are found, near a bank and on open water. */
const float REACH = 400.0;
const float REACH_OPEN = 170.0;
/** What is seen is at most so thick, seen along the line of sight. */
const float THICK = 70.0;
void main() {
    float unit = uFrame.z, start = dot(uEye.xyz - vPoint, uBack);
    // Something stands in front of the water here.
    if (abs(distanceAt(ivec2(gl_FragCoord.xy)) - start) > 4.0 + 3.5 * unit) {
        discard;
    }
    vec2 p = vPoint.xz;
    float sine = uBack.y, across = 2.0 * sine * sqrt(1.0 - sine * sine), deeper = (1.0 - 2.0 * sine * sine) / across;
    float shore = textureLod(uShore, (p - uField.xy) / uField.zw, 0.0).r, reach = shore < 700.0 ? REACH : REACH_OPEN;
    // Out there only ships are found, longer steps do not miss them.
    int stride = shore < 700.0 ? 1 : 2;
#ifdef MIRROR_ICE
    float open = smoothstep(130.0, 420.0, shore);
#else
    // The mesh of the water goes on below the bank, dry sand mirrors nothing.
    float open = smoothstep(-4.0, 44.0, shore);
#endif
    if (open <= 0.0) {
        discard;
    }
    // The waves bend the picture and break it up into level strokes.
    vec4 wave = textureLod(uNoise, p / 610.0 + uTime * vec2(0.0078125, -0.0048828125), 0.0), wide = textureLod(uNoise, p / 2300.0 - uTime * vec2(0.00390625, 0.0029296875), 0.0);
    float rough = 0.35 + uSea.x * 1.6 + uSea.z * 0.7, aside = (wave.g - 0.5 + 0.6 * (wide.g - 0.5)) * 0.3 * rough, last = 0.0;
    vec2 top = uFrame.xy - 1.0;
    for (int i = stride; i <= MIRROR_STEPS; i += stride) {
        float share = float(i) / float(MIRROR_STEPS), up = reach * share * (0.35 + 0.65 * share);
        vec2 at = gl_FragCoord.xy + vec2(aside * up, up) / unit;
        if (at.y > top.y || at.x < 0.0 || at.x > top.x) {
            break;
        }
        float behind = start + up * deeper - distanceAt(ivec2(at));
        if (behind > 1.5 && behind < THICK + up * 0.2) {
            // Between this step and the last one is the place where the line of sight goes into the thing.
            float low = last, high = up;
            for (int k = 0; k < 4; k++) {
                float middle = (low + high) * 0.5;
                vec2 near_ = gl_FragCoord.xy + vec2(aside * middle, middle) / unit;
                float depth = start + middle * deeper - distanceAt(ivec2(near_));
                if (depth > 1.5 && depth < THICK + middle * 0.2) {
                    high = middle;
                    at = near_;
                }
                else {
                    low = middle;
                }
            }
            vec4 seen = texelFetch(uColor, ivec2(at), 0);
            vec3 light = mix(mix(uShade, uSunLight, 0.55), vec3(0.8), 0.7 * uOvercast) * uTint;
            float fades = 1.0 - smoothstep(0.55, 1.0, high / reach), edge = smoothstep(0.0, 30.0, top.y - at.y);
            float strokes = smoothstep(0.12, 0.5, wave.g + 0.35 * wide.r + 0.35 - 0.3 * rough);
            float strength = 0.6 * open * strokes * fades * edge * (1.0 - 0.7 * uSea.x) * (1.0 - 0.55 * uSea.z);
            outPicture = vec4(mix(seen.rgb * light, seen.rgb, seen.a) * vec3(0.82, 0.94, 1.0), strength);
            return;
        }
        last = up;
    }
    discard;
}`;
