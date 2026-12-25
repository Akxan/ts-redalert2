import { VEIL_INPUT } from "@/engine/view3d/pipeline/Veil";
import { CLOUD_LIGHT } from "../scene";
/** Numbers per cloud, as `DustLayer` writes them. */
export const FLOATS = 20;
/** Steps in which a cloud is torn, for the number that says how far it is. */
export const WORN_STEPS = 512;
/** Share of the light of the sun that a thick cloud keeps from the ground. */
export const DARKEST = 0.52;
const CLOUD_INPUT = `
precision highp float;
precision highp int;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec4 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec3 uSunDirection;
/** Middle and radius */
in vec4 aPlace;
/** Its way over the ground, its length along it and its height as shares of the radius */
in vec4 aForm;
/** Thickness through its middle, how far it has rolled over, how far it is torn in whole steps and a number of its own behind the point, share of the sun that gets through the clouds above */
in vec4 aBody;
/** Colour in full daylight, how dark its shadow is */
in vec4 aColor;
/** Light of fires and lamps, height of the ground */
in vec4 aGlow;
vec2 corner() {
    return vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
}`;
/** A square around the ellipsoid as it is seen from here. The space of the cloud: there it is a ball with the radius 1. */
export const CLOUD_VERTEX = `${CLOUD_INPUT}
uniform float uPixelSize;
out vec3 vPlace;
flat out vec3 vRay;
flat out vec3 vSun;
flat out vec4 vBody;
flat out vec3 vColor;
flat out vec3 vBuild;
flat out vec3 vGlow;
flat out vec3 vGrain;
flat out vec4 vSeed;
flat out vec2 vTurn;
flat out float vDistance;
void main() {
    vec3 along = vec3(aForm.x, 0.0, aForm.y), across = vec3(-aForm.y, 0.0, aForm.x), reach = aPlace.w * vec3(aForm.z, aForm.w, 1.0);
    vec2 size = vec2(length(vec3(dot(along, uRight), uRight.y, dot(across, uRight)) * reach), length(vec3(dot(along, uUp), uUp.y, dot(across, uUp)) * reach));
    vec2 side = corner() * size;
    vec3 offset = uRight * side.x + uUp * side.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + offset, 1.0);
    // It is cut off by what stands in it, not by the ends of the view.
    gl_Position.z = clamp(gl_Position.z, -0.999, 0.999) * gl_Position.w;
    vPlace = vec3(dot(offset, along), offset.y, dot(offset, across)) / reach;
    vRay = vec3(dot(uBack, along), uBack.y, dot(uBack, across)) / reach;
    vSun = vec3(dot(uSunDirection, along), uSunDirection.y, dot(uSunDirection, across)) * aPlace.w / reach * 0.42;
    vBody = aBody;
    vColor = aColor.rgb;
    // What lies flat on the ground is a sheet that the air draws out into streaks, what stands is a heap.
    float worn = floor(aBody.z) / float(${WORN_STEPS}), own = fract(aBody.z);
    float sheet = 1.0 - smoothstep(0.42, 0.8, aForm.w), streak = sheet * clamp((aForm.z - 0.4) / 1.6, 0.0, 1.0);
    // From where on the noise is dust in the middle of it, how soft that border is, and how much sooner it comes apart at its back.
    float thin = 1.0 - smoothstep(0.1, 1.2, aBody.x);
    vBuild = vec3(mix(0.1, 0.52, max(worn, thin * 0.3)), mix(0.15, 0.34, sheet), 0.22 * streak);
    vGlow = aGlow.rgb;
    // Large clouds have more in them, not larger things. The last number is the level of the noise.
    float detail = clamp(sqrt(aPlace.w / 45.0), 1.0, 1.9), fine = mix(1.0, 1.7, streak);
    vGrain = vec3(mix(mix(1.0, aForm.z, 0.6), 0.8, streak), mix(1.0, aForm.w, 0.45), fine) * 0.46 * detail;
    // The air runs through a sheet, the shreds in it move on.
    vSeed = vec4(fract(own * vec3(7.13, 13.7, 29.3)) - vec3(worn * 0.55 * sheet, 0.0, 0.0), max(0.0, log2(uPixelSize * 48.0 * 0.46 * detail * fine / aPlace.w)));
    float turned = aBody.y * (1.0 - sheet);
    vTurn = vec2(cos(turned), sin(turned));
    vDistance = dot(uEye.xyz - aPlace.xyz, uBack);
}`;
/** Walks through the cloud from the front to the back, as far as something solid does not end it. */
export const CLOUD_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler3D;
uniform sampler3D uBillows;
uniform highp sampler2D uDepth;
uniform vec4 uEye;
${VEIL_INPUT}
${CLOUD_LIGHT}
in vec3 vPlace;
flat in vec3 vRay;
flat in vec3 vSun;
flat in vec4 vBody;
flat in vec3 vColor;
/** From where on the noise is dust, how soft that border is, and how much sooner it comes apart at its back */
flat in vec3 vBuild;
flat in vec3 vGlow;
flat in vec3 vGrain;
flat in vec4 vSeed;
flat in vec2 vTurn;
flat in float vDistance;
layout(location = 0) out vec4 fragColor;
/** 0 to 1. The noise alone says where there is dust: towards the edge and with its age less and less of it is, so no cloud has an outline of its own. It rolls over with a heap, that is what makes a rim that curls. */
float dustAt(vec3 q) {
    vec3 p = vec3(q.x * vTurn.x + q.y * vTurn.y, q.y * vTurn.x - q.x * vTurn.y, q.z) * vGrain + vSeed.xyz;
    vec2 broad = textureLod(uBillows, p, vSeed.w).rg;
    float heaps = broad.r;
#if STEPS > 1
    heaps = mix(heaps, textureLod(uBillows, p * 2.63 + 0.37, vSeed.w + 1.4).r, 0.3);
#endif
    float far = dot(q, q), dome = max(0.0, 1.0 - far), from = vBuild.x + vBuild.z * max(0.0, -q.x);
    return smoothstep(from - vBuild.y, from + vBuild.y, (heaps * 0.62 + broad.g * 0.38 - 0.65) * 1.9 + dome * 0.55) * dome * (2.0 - dome);
}
void main() {
    float a = dot(vRay, vRay), b = dot(vPlace, vRay), c = dot(vPlace, vPlace) - 1.0, root = b * b - a * c;
    if (root <= 0.0) {
        discard;
    }
    root = sqrt(root);
    // Lengths along the line of sight in world units, towards the viewer.
    float front = (root - b) / a, back = max((-root - b) / a, vDistance - texelFetch(uDepth, seenAt(), 0).r * uEye.w);
    if (back >= front) {
        discard;
    }
    float stride = (front - back) / float(STEPS), thick = vBody.x * sqrt(a) * 0.5 * stride * 1.6;
    float through = 1.0, sunny = 0.0, high = 0.0;
    for (int i = 0; i < STEPS; i++) {
        vec3 q = vPlace + vRay * (front - (float(i) + 0.5) * stride);
        float dust = dustAt(q);
        if (dust > 0.004) {
            float held = through * (1.0 - exp(-dust * thick));
            // The dust between this place and the sun, felt out with one step towards it.
            float above = dustAt(q + vSun) + dust * 0.3;
            float deep = above * (0.3 + vBody.x * 0.75);
            // Most light is lost on the way in, but what has been thrown to and fro gets deeper.
            sunny += held * (0.68 * exp(-deep) + 0.32 * exp(-deep * 0.25));
            high += held * q.y;
            through -= held;
        }
    }
    float cover = 1.0 - through;
    if (cover < 0.004) {
        discard;
    }
    sunny = sunny / cover * vBody.w;
    high = high / cover;
    vec3 color = softWhite(vColor * cloudLight(sunny, high) + vGlow * (vColor * 0.8 + 0.12) * (0.75 + 0.5 * sunny));
    fragColor = vec4(color * cover, cover);
}`;
/** A box on the screen around everything between the ground and the cloud that its shadow can meet. */
export const SHADOW_VERTEX = `${CLOUD_INPUT}
flat out vec4 vMiddle;
flat out vec4 vWay;
flat out vec2 vDark;
void main() {
    float high = max(0.0, aPlace.y - aGlow.w), top = min(high, 300.0), wide = aPlace.w * max(1.0, aForm.z) * 1.05;
    vec3 foot = aPlace.xyz - uSunDirection * high / uSunDirection.y, head = aPlace.xyz - uSunDirection * (high - top) / uSunDirection.y;
    vec2 low = vec2(dot(foot, uRight), dot(foot, uUp)), up = vec2(dot(head, uRight), dot(head, uUp));
    vec2 at = mix(min(low, up) - wide, max(low, up) + wide, corner() * 0.5 + 0.5);
    gl_Position = projectionMatrix * viewMatrix * vec4(foot + uRight * (at.x - low.x) + uUp * (at.y - low.y), 1.0);
    gl_Position.z = 0.0;
    vMiddle = aPlace;
    vWay = aForm;
    // A sheet lies on its own shadow, only what stands throws one beside it.
    vDark = vec2(aBody.x, aColor.a * mix(0.2, 1.0, smoothstep(0.25, 0.7, aForm.w)));
    // What hides nothing throws no shadow.
    if (aBody.x < 0.04) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }
}`;
/** The way from what is seen at a pixel to the sun leads through the cloud, more or less. Falls on roofs, vehicles and slopes just as on flat ground. */
export const createShadowFragment = (surfaceInput: string): string => `
precision highp float;
precision highp int;
precision highp sampler2D;
${surfaceInput}
uniform vec3 uSunDirection;
uniform float uOvercast;
flat in vec4 vMiddle;
flat in vec4 vWay;
flat in vec2 vDark;
layout(location = 0) out vec4 fragColor;
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float depth = texelFetch(uDepth, at, 0).r;
    if (depth >= 1.0) {
        discard;
    }
    vec3 offset = placeAt(gl_FragCoord.xy, depth * uEye.w) - vMiddle.xyz, reach = vMiddle.w * vec3(vWay.z, vWay.w, 1.0);
    vec3 along = vec3(vWay.x, 0.0, vWay.y), across = vec3(-vWay.y, 0.0, vWay.x);
    vec3 from = vec3(dot(offset, along), offset.y, dot(offset, across)) / reach;
    vec3 ray = vec3(dot(uSunDirection, along), uSunDirection.y, dot(uSunDirection, across)) / reach;
    float a = dot(ray, ray), b = dot(from, ray), near = 1.0 - dot(from, from) + b * b / a;
    if (near <= 0.0) {
        discard;
    }
    // Only what is above the place counts.
    float above = smoothstep(-0.8, 0.8, -b / sqrt(a)), facing = smoothstep(0.0, 0.35, dot(unpackNormal(texelFetch(uShape, at, 0).xy), uSunDirection));
    float dark = (1.0 - exp(-vDark.x * vDark.y * near * near * above)) * facing * (1.0 - uOvercast * 0.85);
    if (dark < 0.004) {
        discard;
    }
    fragColor = vec4(vec3(0.03, 0.035, 0.065) * dark, dark);
}`;
