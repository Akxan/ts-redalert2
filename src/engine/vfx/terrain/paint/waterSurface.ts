import { WATER_TONES } from "./waterTones";
import { WAVELETS } from "./wavelets";
/**
 * Paints open water. GLSL ES 3.00 with highp floats and integers, for every caller that knows a
 * point of the water and how far it is to the bank. The caller declares the uniforms that all
 * painters of the ground share:
 *   uTime        seconds, wraps at 2048
 *   uWind        direction of the wind on the ground (x, z) in xy
 *   uPixel3      world units per art pixel: along the screen, into the depth of the ground
 *   uView        unit vector on the ground away from the camera
 *   uNoise       the noise of `getTerrainNoise`, smooth and repeating
 * and sets those of the water:
 *   uDrift       way of the waves with the wind so far, world units, wraps at 65536
 *   uSea         roughness 0 calm .. 1 storm, light on the ripples 0..1, rain 0..1
 *   uGlint       colour of that light
 *   uWaterTones  `createWaterTones`: from deep to shallow, first blue water, then green water
 * Defines: WATER_DETAIL 1 for slow devices, 2 or more for everything; WATER_ICE on maps with ice,
 * WATER_RAIN where nobody else draws the rings of the drops, WATER_SOFT for the 3D view: strokes of a
 * brush that is as large on every screen, with soft edges, and a bottom that shows through close to the
 * bank. Its colour and the foam there come from `waterShallows`, which the 3D view brings along, and on
 * maps with rivers (WATER_STREAM, not on slow devices) what they carry with them from `waterStream`.
 */
export const WATER_PAINTER = `
struct Water {
    vec3 color;  // as painted, without the light of the map
    vec3 normal; // of the waves, y is up
    float gloss; // 0 .. 1
    float foam;  // 0 .. 1
};
/** Where a point lies. */
struct Bank {
    float shore; // world units to the bank, negative on land
    vec2 away;   // unit vector from the bank to the open water, 0 far from it
    float soft;  // 0 deep water right at a wall or cliff .. 1 flat beach
    float shade; // 0 .. 1 below a bridge
};
uniform vec2 uDrift;
uniform vec3 uSea;
uniform vec3 uGlint;
uniform vec3 uWaterTones[${WATER_TONES * 2}];
/** What the caller may say about the wind at the point: how high its waves are, 1 = on open water, and a gust that passes, 0 = none. */
float waterOpen = 1.0;
float waterGust = 0.0;
const vec3 WATER_FOAM = vec3(0.90, 0.95, 0.90);
/** Towards the sun on the ground. */
#ifdef WATER_SOFT
const vec2 WATER_SUN = vec2(-0.4068, 0.9135);
#else
const vec2 WATER_SUN = vec2(-0.99, -0.14);
#endif
/** Along the crests and across them. They belong to the sea, not to the camera: nothing slides or turns when the view does. */
const vec2 WATER_CREST = vec2(0.70710678, -0.70710678);
const vec2 WATER_BACK = vec2(-0.70710678, -0.70710678);
/** From here on the bank does not matter for the foam. */
const float WATER_SURF = 160.0;
#ifdef WATER_SOFT
${WAVELETS}
/** So far from the bank the bottom shows, and so far its light. */
const float WATER_SHALLOWS = 340.0;
const float WATER_SHOALS = 900.0;
/**
 * @param color As it is where the water is deep
 * @param waves Slope of the small waves
 * @param churned Foam that ships and shells leave, 0..1
 * @param open Share of the light on deep water that is seen here
 */
vec3 waterShallows(vec2 p, Bank bank, vec3 color, vec2 waves, float churned, out float open, out float foam);
vec3 waterShoals(vec2 p, float shore, vec3 color, out float open);
#if defined(WATER_STREAM) && WATER_DETAIL > 1
/** What the current of a river carries along: steps of light around 0, and foam 0..1. */
vec2 waterStream(vec2 p);
#endif
#endif
vec4 waterRandom(ivec2 cell, int salt) {
    uvec3 v = uvec3(ivec3(cell, salt)) * 1664525u + 1013904223u;
    v.x += v.y * v.z;
    v.y += v.z * v.x;
    v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z;
    v.y += v.z * v.x;
    v.z += v.x * v.y;
    return vec4(v & 0xffffu, (v.x >> 16u)) / 65535.0;
}
/** World units that one art pixel covers across a line, for the unit vector across it. */
float waterPixelSize(vec2 across) {
    return length(vec2(dot(across, vec2(-uView.y, uView.x)), dot(across, uView)) * uPixel3);
}
/** A way over the ground in art pixels of the screen, for things that stand upright and are seen from the front on every side. */
vec2 waterPixels(vec2 way) {
    return vec2(dot(way, vec2(-uView.y, uView.x)), dot(way, uView)) / uPixel3;
}
/** The water comes and goes along the bank, -1 .. 1. */
float waterBreath(vec2 p) {
    return sin(uTime * 0.75 + (p.x - p.y) * 0.0043 + 2.6 * sin((p.x + p.y) * 0.0017));
}
#ifndef WATER_SOFT
/**
 * Light on the ripples: chains of level strokes that climb in steps, bright in the middle and pale
 * at the ends. All of them lie along the crests. Returns the strength of the light 0..1, negative
 * in the shade below a bright stroke.
 */
float waterStrokes(vec2 p, float share) {
    const float SIZE = 102.4;
    vec2 stroke = vec2(uPixel3.x, waterPixelSize(WATER_BACK));
    ivec2 corner = ivec2(floor(p / SIZE - 0.5));
    float light = 0.0;
    for (int i = 0; i < 4; i++) {
        ivec2 cell = corner + ivec2(i & 1, i >> 1);
        vec4 r = waterRandom(cell, 7);
        float power = share - r.x * 0.95;
        if (power <= 0.0) {
            continue;
        }
        vec2 far = p - (vec2(cell) + 0.5 + (r.yz - 0.5) * 0.5) * SIZE;
        float along = dot(far, WATER_CREST);
        float place = along / stroke.x;
        float reach = min(12.5, 1.0 + power * 20.0);
        float row = (dot(far, WATER_BACK) - along * 2.0 * (0.08 + 0.18 * r.y)) / stroke.y;
        if (abs(place) > reach || abs(row) > 1.5) {
            continue;
        }
        float way = place / reach;
        // Only some of them flash, most are a pale line.
        float shine = 0.42 * sin(place * (0.4 + 0.35 * r.z) + r.w * 40.0 + uTime * (0.5 + r.z)) + 0.3 * sin(place * 0.19 - uTime * 0.8 + r.x * 60.0)
            + 0.25 - way * way * 0.6 + power * 0.35 + (fract(r.w * 7.3) - 0.55) * 0.55;
        if (abs(row) <= 0.5) {
            light = max(light, shine > 0.66 ? 1.0 : shine > 0.36 ? 0.6 : shine > 0.0 ? 0.3 : 0.0);
        }
        else if (row > 0.0) {
            light = max(light, shine > 0.92 ? 1.0 : shine > 0.72 ? 0.6 : 0.0);
        }
        else if (light == 0.0 && shine > 0.5) {
            light = -0.5;
        }
    }
    return light;
}
#endif
#ifndef WATER_SOFT
/** Foam that breathes along the bank, and thinner lines that roll in from the open water. */
float waterSurf(vec2 p, Bank bank, float rough) {
    vec2 grain = vec2(textureLod(uNoise, p / 620.0, 0.0).g, textureLod(uNoise, p / 2340.0, 0.0).r);
    float pixel = waterPixelSize(bank.away);
    float ragged = bank.shore + (grain.x - 0.5) * 18.0;
    float wide = 0.2 + 1.9 * grain.y * grain.y + 0.5 * waterBreath(p) + rough * 2.0;
    if (ragged < wide * pixel && wide > 0.35) {
        return 1.0;
    }
#if WATER_DETAIL > 1
    float turn = fract(uTime * 0.08 + grain.y * 2.0);
    float line = mix(105.0, 10.0, turn) * (0.5 + 0.5 * bank.soft);
    float strength = sin(turn * 3.1416) * (0.45 + 0.55 * bank.soft) + rough * 0.3;
    float torn = textureLod(uNoise, p / 1130.0 + 0.5, 0.0).g + (grain.x - 0.5) * 0.7;
    if (abs(ragged - line) < 0.52 * pixel && torn > 0.98 - strength * 0.62) {
        return 0.85;
    }
#endif
    return 0.0;
}
#endif
#if WATER_DETAIL > 1
/** Crests that break in a strong wind: they rise, run on with it and leave a torn trail behind. */
float waterCaps(vec2 p, float rough, float gusts) {
    const float SIZE = 225.0;
    float foam = 0.0;
    float behind = dot(uWind.xy, WATER_BACK) > 0.0 ? -1.0 : 1.0;
    ivec2 corner = ivec2(floor(p / SIZE - 0.5));
    for (int i = 0; i < 4; i++) {
        ivec2 cell = corner + ivec2(i & 1, i >> 1);
        vec4 own = waterRandom(cell, 13);
        float turn = uTime * (0.17 + 0.12 * own.x) + own.y * 9.0;
        vec4 r = waterRandom(cell, 17 + int(turn));
        if (r.x > (rough - 0.2) * (0.25 + 1.3 * gusts)) {
            continue;
        }
        float age = fract(turn);
        vec2 far = p - (vec2(cell) + 0.5 + (r.yz - 0.5) * 0.5) * SIZE - uWind.xy * (age - 0.4) * 80.0;
#ifdef WATER_SOFT
        vec2 d = vec2(dot(far, WATER_CREST), dot(far, WATER_BACK) * 0.5) / 5.0;
#else
        vec2 d = vec2(dot(far, WATER_CREST), dot(far, WATER_BACK) * 0.5) / uPixel3.x;
#endif
        float power = 0.35 + 0.65 * r.w * r.w * (0.5 + 0.5 * rough);
        float way = d.x / (18.0 * power * min(1.0, 0.3 + age * 3.0));
        if (abs(way) > 1.0) {
            continue;
        }
        float bow = 1.0 - way * way;
        float row = (d.y - d.x * (0.06 + 0.12 * own.z)) * behind + bow * 1.5;
        float thick = bow * 3.4 * power * (1.0 - smoothstep(0.35, 0.95, age));
#ifdef WATER_SOFT
        float torn = textureLod(uNoise, p / 260.0 + own.xy, 0.0).g, fine = textureLod(uNoise, p / 83.0 + own.yx, 0.0).g;
        // Closed only at its front: behind it and at both ends there are more and more holes in it.
        float back = row / max(thick, 0.3), holes = smoothstep(0.12, 0.42, fine + 0.55 - 0.55 * back - 0.35 * way * way);
        row += (fine - 0.5) * 1.8;
        float crest = smoothstep(-0.4, 0.4, row) * smoothstep(thick + 0.6, thick - 0.9, row) * smoothstep(age * 0.8 - 0.3, age * 0.8, torn) * holes;
        float trail = step(0.0, row) * smoothstep(thick + 6.0 * bow * age * power, thick, row) * smoothstep(0.42 + age * 0.3, 0.62 + age * 0.3, torn);
        foam = max(foam, max(crest * min(1.0, thick * 1.5), 0.6 * trail));
#else
        float torn = waterRandom(ivec2(floor(d.x * 0.5 + 0.5 * floor(row)), floor(row)), int(own.w * 999.0)).x;
        if (row > 0.0 && row < thick) {
            foam = torn > age * 0.8 - 0.2 ? 1.0 : foam;
        }
        else if (row > 0.0 && row < thick + 6.0 * bow * age * power && torn > 0.5 + age * 0.4) {
            foam = max(foam, 0.5);
        }
#endif
    }
    return foam;
}
#endif
#ifdef WATER_RAIN
/** Rings of rain drops, a new place for every drop. */
float waterRain(vec2 p, float rain) {
    const float SIZE = 64.0;
    ivec2 cell = ivec2(floor(p / SIZE));
    float turn = uTime * 1.3 + waterRandom(cell, 3).x * 7.0;
    vec4 r = waterRandom(cell, 19 + int(turn));
    if (r.x > rain * 0.6) {
        return 0.0;
    }
    vec2 d = p - (vec2(cell) + 0.35 + r.yz * 0.3) * SIZE;
    float way = length(d);
    float age = fract(turn);
#ifdef WATER_SOFT
    // Two rings, wider and fainter the farther they have run.
    float wide = 1.1 + 1.4 * age + 0.6 * waterPixelSize(d / max(way, 0.001));
    float radius = 25.0 * sqrt(age);
    float rings = smoothstep(wide, 0.0, abs(way - radius)) + 0.5 * smoothstep(wide, 0.0, abs(way - radius * 0.55));
    return rings * smoothstep(0.0, 0.05, age) * (1.0 - age) * (1.0 - age) * 0.5;
#else
    if (age < 0.12) {
        return step(way, 7.0) * 0.8;
    }
    return age > 0.8 ? 0.0 : step(abs(way - 3.0 - age * 24.0), 0.55 * waterPixelSize(d / max(way, 0.001))) * (age < 0.45 ? 0.45 : 0.22);
#endif
}
#endif
#ifdef WATER_ICE
const float WATER_ICE_REACH = 540.0;
#ifdef WATER_SOFT
/** How firmly the ice holds to the bank: 0 loose plates .. 1 one sheet with cracks in it and snow on it. */
float waterFrost(vec2 p);
#endif
/** Ice along cold banks: plates that rock a little, light at the edge towards the sun, dark at the one in front. */
vec4 waterIce(vec2 p, float shore) {
    const float SIZE = 128.0;
    float reach = WATER_ICE_REACH * (0.22 + 0.78 * textureLod(uNoise, p / 9362.286, 0.0).g);
#ifdef WATER_SOFT
    float firm = waterFrost(p);
    reach = mix(reach * 0.8, 210.0 + 0.6 * reach, firm);
#endif
    if (shore > reach) {
        return vec4(0.0);
    }
    vec2 sway = vec2(sin(uTime * 0.31 + p.x * 0.002), sin(uTime * 0.23 + p.y * 0.003)) * 5.0;
    vec2 q = (p + sway) / SIZE;
    ivec2 middle = ivec2(floor(q));
    float first = 9.0;
    float second = 9.0;
    vec2 own = vec2(0.0);
    vec2 next = vec2(0.0);
    vec4 look = vec4(0.0);
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            ivec2 cell = middle + ivec2(x, y);
            vec4 r = waterRandom(cell, 41);
            vec2 way = vec2(cell) + 0.15 + 0.7 * r.xy - q;
            float far = dot(way, way);
            if (far < first) {
                second = first;
                next = own;
                first = far;
                own = way;
                look = r;
            }
            else if (far < second) {
                second = far;
                next = way;
            }
        }
    }
    vec2 across = normalize(next - own);
    float inside = dot(0.5 * (own + next), across) * SIZE;
    float gap = 5.0 + 58.0 * smoothstep(0.1, 1.0, shore / reach + (look.z - 0.5) * 0.7);
#ifdef WATER_SOFT
    gap = mix(gap, 1.0 + 44.0 * smoothstep(0.6, 1.05, shore / reach + (look.z - 0.5) * 0.6), firm);
#endif
    if (inside < gap) {
        return vec4(0.0);
    }
    float edge = (inside - gap) / waterPixelSize(across);
    float front = -dot(across, uView);
    vec2 grain = textureLod(uNoise, p / 1300.0 + look.xy, 0.0).gb;
    float tone = 0.62 + 0.14 * step(0.45, grain.x) + 0.1 * step(0.8, grain.y) - 0.1 * look.w;
    tone = edge < 1.0 && dot(across, WATER_SUN) > 0.2 ? 1.0 : tone;
    // Its thickness shows on the side of the viewer.
    tone = front > 0.25 && edge < 1.2 + front ? 0.24 : tone;
#ifdef WATER_SOFT
    // The wind has blown snow onto the sheet, the most of it lies close to the bank.
    vec4 drift = textureLod(uNoise, p / vec2(3100.0, 2100.0), 0.0);
    float lies = firm * smoothstep(0.44, 0.56, 0.55 * drift.g + 0.3 * drift.r + 0.12 * grain.x + 0.42 * smoothstep(0.75, 0.0, shore / reach) - 0.05);
    vec3 plate = mix(vec3(0.33, 0.50, 0.62), vec3(0.95, 0.98, 1.0), floor(tone * 6.0 + 0.5) / 6.0);
    return vec4(mix(mix(plate, plate * vec3(0.72, 0.84, 0.9), 0.75 * firm * step(edge, 90.0)), vec3(0.88, 0.93, 0.97) * (0.95 + 0.08 * grain.y), lies), 1.0);
#else
    return vec4(mix(vec3(0.33, 0.50, 0.62), vec3(0.95, 0.98, 1.0), floor(tone * 6.0 + 0.5) / 6.0), 1.0);
#endif
}
#endif
/**
 * p       point of the water, world units (x, z)
 * ripple  slope (x, z) and foam that ships, rain and explosions leave on the water
 */
Water paintWater(vec2 p, Bank bank, vec3 ripple) {
    Water water;
    float shore = bank.shore;
    float rough = uSea.x * waterOpen;
#ifdef WATER_ICE
    if (shore < WATER_ICE_REACH && ripple.z < 0.3) {
        vec4 ice = waterIce(p, shore);
        if (ice.a > 0.0) {
            return Water(ice.rgb, vec3(0.0, 1.0, 0.0), 0.3, 0.0);
        }
    }
#endif
    vec2 drift = p - uDrift;
    // Whole numbers in these turns and scales let all patterns go on when the drift wraps.
    vec2 along = vec2(4.0 * drift.x - 9.0 * drift.y, 36.0 * drift.x + 16.0 * drift.y) / 65536.0;
    vec4 broad = textureLod(uNoise, drift / 13107.2, 0.0);
    vec4 fine = textureLod(uNoise, along, 0.0);
#if WATER_DETAIL > 1
    vec4 fields = textureLod(uNoise, along * 0.25 + 0.37, 0.0);
    float gusts = textureLod(uNoise, (p - uDrift * 2.0) / 5461.333, 0.0).r;
#else
    vec4 fields = broad.gbra;
    float gusts = broad.r;
#endif
    gusts += waterGust;
    // Swell: long crests, some higher than others, that come and go.
    float phase = drift.x * 0.017635 + drift.y * 0.007594 + fields.r * 9.0 - uTime * 0.7;
    float height = 0.35 + 1.1 * fields.g;
    float swell = sin(phase);
    // The wind makes the crests steep and the troughs wide.
    swell = mix(swell, 1.9 * pow(0.5 + 0.5 * swell, 2.5) - 0.6, rough) * height;
    // A light shelf along the bank, rivers are lighter than the sea, and fields wander over all of it.
    float shelf = min(1.0, exp(-max(0.0, shore + (fields.g - 0.5) * 130.0) / mix(60.0, 210.0, bank.soft)));
    float shallow = exp(-shore / 700.0);
#ifdef WATER_SOFT
    // Here it is the bottom itself that is light.
    shelf = 0.0;
    shallow = 1.5 * exp(-shore / 560.0);
#endif
    float tone = 1.9 + shelf * 5.8 + shallow * 1.6 + (broad.g - 0.5) * 2.4 + (fields.b - 0.5) * 1.6 + (fine.g - 0.5) * (2.2 + rough);
#if defined(WATER_STREAM) && WATER_DETAIL > 1
    vec2 stream = waterStream(p);
    tone += stream.x;
#endif
    tone += swell * (0.7 + rough * 1.7) - rough * 0.6;
    float green = 0.26 + (broad.r - 0.5) * 0.7 + shelf * 0.5 + shallow * 0.5;
    // High banks and stones throw a shadow on the water, and so do bridges.
    float shadow = step(shore, (36.0 - 24.0 * bank.soft) * clamp(-dot(bank.away, WATER_SUN) * 1.6 - 0.2, 0.0, 1.0) + (fine.r - 0.5) * 8.0);
    shadow = max(shadow, step(0.5, bank.shade + (fine.g - 0.5) * 0.24));
#ifdef WATER_SOFT
    // The sun throws real ones here.
    shadow = 0.0;
#endif
    tone -= shadow * (1.6 + shelf * 2.4);
    green -= shadow * 0.8;
    // Waves of ships and explosions are light where they lean towards the sun.
#ifdef WATER_SOFT
    vec2 lean = WATER_SUN;
#else
    vec2 lean = normalize(WATER_SUN + WATER_BACK);
#endif
    float push = dot(ripple.xy, lean) + 0.4 * abs(dot(ripple.xy, vec2(lean.y, -lean.x)));
    tone += clamp(push * 42.0, -3.5, 4.0);
    float share = 0.13 + 0.77 * smoothstep(0.45, 1.0, gusts + (fine.r - 0.5) * 0.25 + swell * 0.16);
    float crest = push + (fine.g - 0.5) * 0.05;
#ifdef WATER_SOFT
    // Every small wave is a little lighter where it leans towards the sun. The steepest ones flash, most of them where a gust runs.
    vec2 waves = waveletsAt(drift, uTime, fields.r * 1.6 + fine.r * 0.5);
    float facing = -dot(waves, WATER_SUN) + (fine.b - 0.5) * 0.9;
    tone += facing * (0.3 + 0.5 * share);
    float flash = facing - mix(3.1, 1.35, share);
    float light = uSea.y * max(0.45 * smoothstep(-0.9, 0.5, flash) * share, smoothstep(0.0, 0.9, flash));
    light = max(light, smoothstep(0.06, 0.22, crest));
    tone = clamp(tone, 0.0, ${WATER_TONES - 4}.0);
    int level = int(tone);
    int above = min(level + 1, ${WATER_TONES - 4});
    // Fields of one colour with soft borders.
    float next = smoothstep(0.4, 1.0, fract(tone));
    vec3 color = mix(mix(uWaterTones[level], uWaterTones[above], next), mix(uWaterTones[level + ${WATER_TONES}], uWaterTones[above + ${WATER_TONES}], next), clamp(green, 0.0, 1.0));
#else
    float light = waterStrokes(drift, share * uSea.y * (1.0 - 0.8 * shadow));
    tone += light < 0.0 ? -1.0 : 0.0;
    light = max(light, crest > 0.19 ? 1.0 : crest > 0.125 ? 0.6 : crest > 0.075 ? 0.3 : 0.0);
    int level = int(clamp(tone, 0.0, ${WATER_TONES - 4}.0));
    vec3 color = mix(uWaterTones[level], uWaterTones[level + ${WATER_TONES}], floor(clamp(green, 0.0, 1.0) * 3.99) / 3.0);
#endif
    // Under heavy clouds the sea is grey.
    color = mix(color, vec3(0.92, 1.0, 1.06) * dot(color, vec3(0.3, 0.59, 0.11)), rough * 0.5);
#ifdef WATER_SOFT
    float foam = 0.0;
    float open = 1.0;
    if (shore < WATER_SHALLOWS) {
        color = waterShallows(p, bank, color, waves + ripple.xy * 30.0, ripple.z, open, foam);
    }
    else if (shore < WATER_SHOALS) {
        color = waterShoals(p, shore, color, open);
    }
#if defined(WATER_STREAM) && WATER_DETAIL > 1
    foam = max(foam, stream.y);
#endif
    color = mix(color, uGlint, light * (0.25 + 0.75 * open));
#else
    color = mix(color, uGlint, light);
    float foam = shore < WATER_SURF ? waterSurf(p, bank, rough) : 0.0;
#endif
#if WATER_DETAIL > 1
    if (rough > 0.2) {
        foam = max(foam, waterCaps(drift, rough, gusts));
    }
    // Churned water breaks up into flakes while it calms down.
    if (ripple.z > 0.08) {
        float flakes = textureLod(uNoise, p / 620.0, 0.0).g * 0.8 + 0.1 - 1.0 + ripple.z;
#ifdef WATER_SOFT
        // First a white sheet with holes, then a net of bubbles, and at last only its knots.
        float net = 1.0 - 3.4 * abs(textureLod(uNoise, p / 240.0, 0.0).g - 0.5);
        flakes += 0.3 * net - 0.2 + (textureLod(uNoise, p / 85.0, 0.0).g - 0.5) * 0.24;
        foam = max(foam, smoothstep(0.0, 0.2, flakes) * min(1.0, 0.45 + ripple.z));
#else
        foam = max(foam, step(0.0, flakes) * min(1.0, 0.5 + ripple.z));
#endif
    }
#endif
#if defined(WATER_RAIN) && defined(WATER_SOFT)
    color = mix(color, vec3(0.74, 0.83, 0.91), waterRain(p, uSea.z));
#elif defined(WATER_RAIN)
    color = mix(color, uGlint, waterRain(p, uSea.z));
#endif
    water.color = mix(color, WATER_FOAM, foam);
    vec2 slope = vec2(0.92, 0.396) * cos(phase) * height * (0.05 + 0.12 * rough) + ripple.xy;
    water.normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    water.gloss = 0.8 * (1.0 - foam);
    water.foam = foam;
    return water;
}
`;
