import { GRAVITY } from "@/engine/view3d/things/proportions";
import { HEAPS } from "../../core/heaps";
/** Places where the ground was torn up lately: what lay there is gone. */
export const HOLES = 8;
/** Numbers for each grain in the buffer. */
export const GRAIN_NUMBERS = 16;
/** Kinds and seeds share a number with the stretch of a grain, which comes in so many steps. */
export const KINDS = 16;
export const SEEDS = 256;
export const STRETCH_STEPS = 8;
/** What a grain looks like, for `aLook.y`. */
export enum Grain {
    /** Earth and stones: round, uneven, with a lit side. */
    Lump = 0,
    /** Asphalt, concrete, rock: flat faces and corners. */
    Splinter = 1,
    /** Snow and dust: soft, without an edge. */
    Flake = 2,
    /** Water: bright, clear at its edge. */
    Drop = 3,
    /** Mud: smooth and shiny, with a tail. */
    String = 4,
    /** White water full of air, torn at its edge, and more so the longer it flies. */
    Foam = 5,
    /** Ice: flat, clear, flashes when it turns. */
    Plate = 6,
    /** Glows and cools down. */
    Ember = 7,
    /** A thin veil that spreads and goes away. */
    Dust = 8
}
/** These let through what is behind them, so they are drawn after the others and leave no depth. */
export const SOFT: readonly Grain[] = [Grain.Flake, Grain.Drop, Grain.Foam];
/** Sorts of grains by what the graphics card has to do for them. Each has a shader that knows nothing of the others. */
export enum GrainSort {
    Solid = 0,
    Soft = 1,
    /** Few, but so large that most of the pixels of all grains belong to them. */
    Dust = 2
}
export function sortOf(looks: Grain): GrainSort {
    return looks === Grain.Dust ? GrainSort.Dust : SOFT.includes(looks) ? GrainSort.Soft : GrainSort.Solid;
}
/**
 * Every grain knows from the beginning how it will fly, so nothing has to be moved or sent again: where it is follows
 * from the time alone. The air slows it down by a share of its speed, the wind takes some of them along.
 */
export const GRAIN_VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform float uTime;
/** World units per pixel of the screen */
uniform float uPixel;
/** Place, radius, time */
uniform vec4 uHoles[${HOLES}];
in vec2 corner;
/** Place, and the time when it leaves it */
in vec4 aStart;
/** Speed, and the share of it that the air takes per second */
in vec4 aSpeed;
/** Seconds in the air, seconds on the ground, share of its speed with which it hops, half its width */
in vec4 aLand;
/** Colour, what it is, wind along x and z */
in vec4 aLook;
out vec2 vPlace;
flat out vec3 vColor;
/** Direction of its length on the screen */
flat out vec2 vAxis;
/** What it is, a number of its own, share of its flight, how much of it is left */
flat out vec4 vForm;
#if SORT == ${GrainSort.Dust}
/** Which size of the picture of the noise is right for it */
flat out float vLevel;
${HEAPS}
#endif
const float PULL = ${GRAVITY.toFixed(1)};
void main() {
    float age = uTime - aStart.w, flight = aLand.x, rest = aLand.y;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    float pack = aLook.y, kind = mod(pack, ${KINDS}.0);
    if (age < 0.0 || age > flight + rest) {
        return;
    }
    float drag = aSpeed.w, t = min(age, flight), slowed = exp(-drag * t);
    vec3 steady = vec3(aLook.z, -PULL / drag, aLook.w);
    vec3 speed = steady + (aSpeed.xyz - steady) * slowed;
    vec3 place = aStart.xyz + steady * t + (aSpeed.xyz - steady) * (1.0 - slowed) / drag;
    float lies = age - flight, left = 1.0;
    if (lies > 0.0) {
        for (int i = 0; i < ${HOLES}; i++) {
            if (uHoles[i].w > aStart.w && uTime >= uHoles[i].w && distance(place.xz, uHoles[i].xy) < uHoles[i].z) {
                return;
            }
        }
        // A short hop, then it rolls out.
        float rise = -speed.y * aLand.z, hop = 2.0 * rise / PULL, air = min(lies, hop);
        vec3 along = vec3(speed.x, 0.0, speed.z) * aLand.z * 1.8;
        place += along * (air + 0.12 * (1.0 - exp(-max(0.0, lies - hop) * 7.0)));
        place.y += air * (rise - 0.5 * PULL * air);
        speed = lies < hop ? vec3(along.x, rise - PULL * air, along.z) : vec3(0.0);
        left = min(1.0, (flight + rest - age) / max(0.05, min(1.2, rest * 0.5)));
    }
    float seed = floor(mod(pack / ${KINDS}.0, ${SEEDS}.0)) / 255.0, stretch = floor(pack / ${KINDS * SEEDS}.0) / ${STRETCH_STEPS}.0;
    vec4 seen = modelViewMatrix * vec4(place, 1.0);
    vec2 way = (mat3(modelViewMatrix) * speed).xy;
    float fast = length(way), turn = seed * 6.2832 + (seed - 0.5) * 34.0 * min(age, flight + 0.15);
    vec2 axis = stretch > 0.0 && fast > 12.0 ? way / fast : vec2(cos(turn), sin(turn));
    // Smaller than a pixel it would flicker.
    float size = max(aLand.w, uPixel * 0.62) * min(1.0, 0.35 + left) * (kind == ${Grain.Dust}.0 ? 1.0 + 1.6 * (1.0 - exp(-age * 2.6)) : 1.0);
    vec2 extent = vec2(size * (1.0 + stretch * min(2.0, fast / 500.0)), size);
    if (lies > 0.0 && speed.y == 0.0) {
        // Soft things are flat where they land.
        extent = kind == ${Grain.String}.0 || kind == ${Grain.Flake}.0 ? size * vec2(1.35, 0.6) : extent;
        axis = kind == ${Grain.String}.0 || kind == ${Grain.Flake}.0 ? vec2(1.0, 0.0) : axis;
        seen.y += size * (0.5 * left - (1.0 - left));
    }
    seen.xy += axis * corner.x * extent.x + vec2(-axis.y, axis.x) * corner.y * extent.y;
    seen.z += min(size, 14.0);
    gl_Position = projectionMatrix * seen;
    vPlace = corner;
    float color = aLook.x;
    vColor = vec3(floor(color / 65536.0), floor(mod(color / 256.0, 256.0)), mod(color, 256.0)) / 255.0;
    vAxis = axis;
    vForm = vec4(kind, seed, min(1.0, age / flight), kind == ${Grain.Dust}.0 ? min(1.0, age * 12.0) * pow(1.0 - min(1.0, age / flight), 1.3) : left);
#if SORT == ${GrainSort.Dust}
    vLevel = heapLevel(size / uPixel / 3.0);
    // At its last it is largest, and too thin for anybody to see.
    if (vForm.w < 0.028) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }
#endif
}`;
export const GRAIN_FRAGMENT_SHADER = `
precision highp float;
/** Direction of the sun as the viewer sees it: right, up, towards the viewer */
uniform vec3 uSunSeen;
in vec2 vPlace;
flat in vec3 vColor;
flat in vec2 vAxis;
flat in vec4 vForm;
out vec4 fragColor;
#if SORT == ${GrainSort.Dust}
flat in float vLevel;
${HEAPS}
#endif
float scatter(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
float noise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(scatter(cell), scatter(cell + vec2(1.0, 0.0)), f.x), mix(scatter(cell + vec2(0.0, 1.0)), scatter(cell + vec2(1.0, 1.0)), f.x), f.y);
}
/** Light on a round thing, in steps */
float shine(vec2 p, float edge) {
    vec2 q = p / edge, across = vec2(vAxis.x * q.x - vAxis.y * q.y, vAxis.y * q.x + vAxis.x * q.y);
    float lit = dot(normalize(vec3(across, sqrt(max(0.02, 1.0 - dot(q, q))))), uSunSeen);
    return floor(clamp(lit * 0.5 + 0.5, 0.0, 0.999) * 4.0) / 3.0;
}
void main() {
    vec2 p = vPlace;
    float seed = vForm.y, r = length(p), alpha = 1.0;
    vec3 color = vColor;
    int kind = int(vForm.x + 0.5);
#if SORT == ${GrainSort.Dust}
    // It does not turn with its way, or it would jump when it comes to rest.
    vec2 q = vec2(vAxis.x * p.x - vAxis.y * p.y, vAxis.y * p.x + vAxis.x * p.y);
    float torn = evenAt(q * 1.7 + seed * 80.0, vLevel) * 0.6 + evenAt(q * 4.3 + seed * 47.0, vLevel + 1.3) * 0.4;
    alpha = smoothstep(1.0, 0.25, r + (torn - 0.5) * 0.9) * 0.72 * vForm.w;
    color *= mix(0.78, 1.12, shine(p, 1.05));
#elif SORT == ${GrainSort.Soft}
    if (kind == ${Grain.Flake}) {
        float torn = r + 0.42 * (noise(p * 2.6 + seed * 50.0) - 0.5);
        alpha = smoothstep(0.95, 0.5, torn);
        color *= mix(0.84, 1.06, shine(p, 1.05));
    }
    else if (kind == ${Grain.Drop}) {
        alpha = smoothstep(1.0, 0.66, r) * 0.92;
        color = mix(color, vec3(1.0), step(0.62, shine(p, 1.02)) * 0.45);
    }
    else {
        float holes = noise(p * 2.3 + seed * 60.0) * 0.65 + noise(p * 5.1 + seed * 31.0) * 0.35;
        alpha = smoothstep(0.0, 0.16, holes - 0.16 - 0.46 * vForm.z - r * r * 0.42) * 0.88;
        color *= mix(0.86, 1.05, step(0.4, holes));
    }
#else
    if (kind == ${Grain.Lump}) {
        float a = atan(p.y, p.x), edge = 0.8 + 0.13 * sin(a * 3.0 + seed * 40.0) + 0.07 * sin(a * 5.0 + seed * 91.0);
        if (r > edge) {
            discard;
        }
        color *= mix(0.55, 1.32, shine(p, edge));
    }
    else if (kind == ${Grain.Splinter}) {
        vec2 q = vec2(p.x, p.y * (1.25 + seed));
        if (max(abs(q.x) * (0.8 + 0.3 * seed) + abs(q.y) * (0.75 - 0.5 * seed), abs(q.y)) > 0.86) {
            discard;
        }
        // Two faces, one in the light.
        float face = p.x * (seed - 0.5) * 1.6 + p.y + (seed - 0.5) * 0.4 > 0.0 ? 1.0 : 0.0;
        color *= mix(0.66, 1.24, abs(face - step(0.0, dot(vec2(-vAxis.y, vAxis.x), -uSunSeen.xy))));
    }
    else if (kind == ${Grain.String}) {
        // Thick in front, thin behind.
        float width = 0.92 * sqrt(max(0.0, 1.0 - p.x * p.x)) * mix(0.42, 1.0, smoothstep(-0.9, 0.5, p.x));
        if (abs(p.y) > width) {
            discard;
        }
        float lit = shine(p, 1.02);
        color = color * mix(0.6, 1.2, lit) + step(0.95, lit) * 0.16;
    }
    else if (kind == ${Grain.Plate}) {
        vec2 q = vec2(p.x, p.y * (1.1 + seed));
        float side = max(abs(q.x) * 0.72 + abs(q.y) * 0.6, max(abs(q.y), abs(q.x)));
        if (side > 0.9) {
            discard;
        }
        float flash = 0.5 + 0.5 * dot(vAxis, normalize(uSunSeen.xy));
        color = mix(color * 0.92, vec3(1.0), max(step(0.72, side) * 0.55, step(0.93, flash) * 0.8));
        alpha = side > 0.72 ? 0.95 : 0.72;
    }
    else {
        // White hot, then orange, then a cinder.
        float heat = 1.0 - vForm.z;
        if (r > 0.9) {
            discard;
        }
        color = mix(mix(vec3(0.16, 0.09, 0.06), vec3(0.95, 0.36, 0.06), smoothstep(0.05, 0.45, heat)), vec3(1.0, 0.9, 0.55), smoothstep(0.5, 0.95, heat - r * 0.3));
    }
#endif
#if SORT != ${GrainSort.Dust}
    alpha *= smoothstep(0.0, 0.35, vForm.w);
#endif
    if (alpha < 0.02) {
        discard;
    }
    fragColor = vec4(color * alpha, alpha);
}`;
