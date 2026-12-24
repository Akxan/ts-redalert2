import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { TIME_COLORS } from "@/engine/view3d/phase/phase.glsl";
export const RIFT_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
in vec2 aCorner;
/** Middle and radius. */
in vec4 aSphere;
/** How much it bends the light (below 0: to its middle), its own light, how thick the air in it is, number of its own. */
in vec4 aState;
/** Turn of what one sees in it in radians, arcs on what is inside, how much of its hull shows, not used. */
in vec4 aMore;
flat out vec4 vSphere;
flat out vec4 vState;
flat out vec4 vMore;
void main() {
    vSphere = aSphere;
    vState = aState;
    vMore = aMore;
    gl_Position = projectionMatrix * viewMatrix * vec4(aSphere.xyz + (uRight * aCorner.x + uUp * aCorner.y) * aSphere.w * 1.02, 1.0);
}`;
/**
 * A ball of bent light in the world: it is cut by the ground and by the things that stand in it, what is in front of it stays as it is.
 * With BENDS it draws the picture behind it anew, else it only adds its light.
 */
export const RIFT_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
uniform sampler2D uPicture;
/** Lower left corner of the copy in pixels, and its size. */
uniform vec4 uPart;
uniform float uTime;
flat in vec4 vSphere;
flat in vec4 vState;
flat in vec4 vMore;
out vec4 outColor;
${TIME_COLORS}
float hash1(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
    vec3 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
/** Threads of light in a fog of noise. */
float threads(vec3 p, float thin) {
    float a = noise(p), b = noise(p * 2.03 + 11.0);
    return smoothstep(1.0 - thin, 1.0, 1.0 - abs(a * 0.68 + b * 0.32 - 0.5) * 2.0);
}
float bayer(ivec2 p) {
    ivec2 q = p & 3;
    int v = ((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + ((q.y >> 1) & 1);
    return (float(v) + 0.5) / 16.0;
}
/** Bows from pole to pole and rings around the ball, that light up here and there. */
float lattice(vec3 n, float beat) {
    float turn = uTime * 0.9 + vState.w, lon = atan(n.z, n.x) + turn, lat = asin(clamp(n.y, -1.0, 1.0));
    vec2 cell = vec2(lon * 12.0 / 6.2832, lat * 7.0 / 3.1416), line = abs(fract(cell) - 0.5);
    float near = max(smoothstep(0.445, 0.5, line.x) * smoothstep(1.35, 0.9, abs(lat)), smoothstep(0.45, 0.5, line.y));
    return near * smoothstep(0.42, 0.72, noise(vec3(cell * 0.8, beat * 0.23 + vState.w)));
}
void main() {
    vec2 pixel = gl_FragCoord.xy, seen = (pixel - uFrame.xy * 0.5) * uFrame.z;
    vec3 way = vSphere.xyz - uEye.xyz;
    vec2 middle = vec2(dot(way, uRight), dot(way, uUp)), d = seen - middle;
    float r = length(d), size = vSphere.w, s = r / size;
    if (s >= 1.0) {
        discard;
    }
    float deep = -dot(way, uBack), half3 = sqrt(1.0 - s * s) * size, front = deep - half3, rear = deep + half3;
    ivec2 at = ivec2(pixel);
    float behind = distanceAt(at);
    // It stands in front.
    if (behind <= front) {
        discard;
    }
    float beat = floor(uTime * 15.0);
    // Its pattern goes with it when the camera moves.
    float grain = bayer(at - ivec2(floor(middle / uFrame.z + uFrame.xy * 0.5)));
    vec2 out2 = d / max(r, 0.001);
#ifdef BENDS
    // Near the edge the light is bent most: what one sees there comes from farther inside, and turns around the middle.
    float bent = pow(s, 1.0 + vState.x * 1.15), turn = vMore.x * (1.0 - s) * (1.0 - s);
    float sn = sin(turn), cs = cos(turn);
    vec2 from = mat2(cs, sn, -sn, cs) * out2 * bent * size;
    vec3 color;
    for (int i = 0; i < 3; i++) {
        // Blue is bent more than red.
        vec2 source = pixel + (from * (1.0 - float(i - 1) * 0.035 * abs(vState.x) * s) - d) / uFrame.z;
        // Nothing of what stands in front of it is seen in it.
        ivec2 p = ivec2(source);
        source = distanceAt(clamp(p, ivec2(0), ivec2(uFrame.xy) - 1)) <= front ? pixel : source;
        color[i] = texelFetch(uPicture, clamp(ivec2(source - uPart.xy), ivec2(0), ivec2(uPart.zw) - 1), 0)[i];
    }
#else
    vec3 color = vec3(0.0);
#endif
    vec3 place = placeAt(pixel, behind), inside = (place - vSphere.xyz) / size;
    float q = length(inside), depth = (min(behind, rear) - front) / (2.0 * size);
    // The air in it glows a little and takes the warm colours away.
    float fog = clamp((1.0 - exp(-depth * 2.6 * vState.z)) * (0.8 + 0.4 * noise(vec3(d / size * 3.0, uTime * 0.7 + vState.w))), 0.0, 1.0);
    fog = floor(fog * 6.0 + grain) / 6.0;
#ifdef BENDS
    color = mix(color, color * vec3(0.55, 0.8, 1.12) + TIME_BLUE * 0.2, fog);
#endif
    float light = vState.y * (0.25 + 0.75 * (1.0 - s * s)) * depth * 1.5;
    // The hull: a bright rim, and bows of light on both sides of it.
    float rim = pow(s, 7.0) * (0.75 + 0.5 * noise(vec3(out2 * 2.5, uTime * 2.2 + vState.w)));
    vec3 near = (uRight * d.x + uUp * d.y + uBack * half3) / size, far = near - uBack * 2.0 * half3 / size;
    float bows = lattice(near, beat) * 0.85 + (behind > rear ? lattice(far, beat + 7.0) * 0.45 : 0.0);
    light = max(light, vMore.z * max(rim, bows));
    if (q < 1.0) {
        // Where it cuts the ground and the things in it.
        float edge = smoothstep(1.0 - 5.0 * max(uFrame.z, 6.0) / size, 1.0 - 1.5 * max(uFrame.z, 4.0) / size, q);
        light = max(light, edge * vMore.z * (0.62 + 0.38 * noise(vec3(place.xz * 0.02, beat * 0.5))));
        // Arcs crawl over everything that is inside, from the edge to the middle, and jump from beat to beat.
        vec3 dir = inside / max(q, 0.05), run = dir * 2.6 + vec3(0.0, log(max(q, 0.05)) * 1.7 + uTime * 1.5, vState.w);
        float hop = hash1(vec3(beat, vState.w, 3.0)), arc = threads(run + hop * 0.35, 0.075) * smoothstep(0.36, 0.62, noise(dir * 2.2 + beat * 0.31 + 5.0));
        light = max(light, arc * vMore.y * (1.0 - 0.35 * q));
        light += 0.22 * vMore.y * smoothstep(0.5, 1.0, threads(run * 0.55 + 3.0, 0.3)) * (1.0 - q);
    }
    light = clamp(light, 0.0, 1.0);
    float step4 = floor(light * 5.0 + grain * 0.95) / 5.0;
#ifdef BENDS
    outColor = vec4(step4 > 0.1 ? mix(color, max(color, timeTone(step4)), clamp(step4 * 1.7, 0.0, 1.0)) : color, 1.0);
#else
    float cover = step4 > 0.1 ? clamp(step4 * 1.4, 0.0, 1.0) : fog * 0.18;
    outColor = vec4(timeTone(max(step4, 0.3)) * cover, cover);
#endif
}`;
