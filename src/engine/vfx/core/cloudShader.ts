import { DROP_BURST } from "./dropShader";
import { MIST_PAINTER } from "./mistShader";
/** What a cloud of the 3D view is made of, which says how it is painted. */
export enum CloudKind {
    /** Its images say what it looks like: rings of dust, rolls of snow. */
    Shape = 0,
    /** Single crumbs of soil in the shape of its images. */
    Grains = 1,
    /** Water in the air in the shape of its images, with drops around it. */
    Water = 2,
    /** Foam and waves on water, in the shape of its images. */
    Foam = 3,
    /** A ball of smoke, dust, steam, mist or fire. */
    Puff = 4,
    /** A flame on something that burns. */
    Flame = 5,
    /** Something small that is thrown, see `Thrown`: liquids fly along as strings that break up into drops. */
    Liquid = 6,
    /** A shred of something that burns, or of what is left of it. */
    Scrap = 7
}
/** What small things that are thrown consist of. It takes the place of the heat, which they have none of. */
export enum Thrown {
    /** Blood, slime: no light falls through it. */
    Thick = 0,
    /** Lumps of soil, gravel, snow. */
    Crumbs = 0.5,
    /** Drops too fine to be told apart: spray that floats. */
    Mist = 0.75,
    /** Water, clean or muddy. */
    Clear = 1
}
/** The same for what shines, and for the smallest things on water, which are drawn along with it. */
export enum Shine {
    /** The star of an explosion. */
    Burst = 0,
    /** Fire that shoots out of a barrel, along the flight direction. */
    Jet = 1,
    /** An electric discharge. */
    Arc = 2,
    /** Something that sparkles. */
    Star = 3,
    /** A spark or a glowing bullet with its tail, along the flight direction. What does not point anywhere is a glowing dot. */
    Trace = 4,
    /** The flame of an engine. It begins where the particle is. */
    Burner = 5,
    /** Air that comes up in water. */
    Bubble = 6,
    /** A drop, see `Drop`. */
    Crown = 7
}
/** What of a drop is seen. */
export enum Drop {
    /** It has just landed and bursts. */
    Bursts = 0,
    /** It runs away as a ring. */
    Rings = 0.5,
    Falls = 1
}
/** From this number on nothing is read from the images of a cloud but their size. Nor is it for anything that shines. */
export const FIRST_MADE = 4;
/** The size of what is made without images, in steps of a pixel, and its time, in steps of a second. */
export const MADE_SIZE_STEPS = 32;
export const MADE_TIME_STEPS = 2048;
/** How much larger the drawn square is than the images. */
export const CLOUD_ROOM: Partial<Record<CloudKind, readonly [number, number]>> = {
    [CloudKind.Puff]: [1.3, 1.3], [CloudKind.Flame]: [1.6, 1.2], [CloudKind.Liquid]: [1.4, 2.4],
};
export const SHINE_ROOM: Record<Shine, readonly [number, number]> = {
    [Shine.Burst]: [1.3, 1.3], [Shine.Jet]: [1.35, 4.2], [Shine.Arc]: [1.4, 2.4], [Shine.Star]: [1.2, 1.2], [Shine.Trace]: [1.1, 1.1],
    [Shine.Burner]: [2.3, 2.4], [Shine.Bubble]: [1.1, 1.1], [Shine.Crown]: [1, 1],
};
/** Heaps of smoke and dust. Whoever draws clouds of its own takes them from here, so that all of them are of one kind. */
export const BILLOWS = `
/** Noise that changes evenly, 0 to 1. */
float scatterFine(vec2 p) {
    vec3 q = fract(p.xyx * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
float billow(vec2 p) {
    vec2 cell = floor(p), f = p - cell;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(scatterFine(cell), scatterFine(cell + vec2(1.0, 0.0)), f.x),
        mix(scatterFine(cell + vec2(0.0, 1.0)), scatterFine(cell + vec2(1.0, 1.0)), f.x), f.y);
}
/** The same, and how it changes along x and y. */
vec3 slopes(vec2 p) {
    vec2 cell = floor(p), f = p - cell, u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
    float a = scatterFine(cell), b = scatterFine(cell + vec2(1.0, 0.0)), c = scatterFine(cell + vec2(0.0, 1.0));
    float e = scatterFine(cell + vec2(1.0, 1.0)), k = a - b - c + e;
    return vec3(mix(mix(a, b, u.x), mix(c, e, u.x), u.y), d * vec2(b - a + k * u.y, c - a + k * u.x));
}
const mat2 TWIST = mat2(0.8, 0.6, -0.6, 0.8);
/** Round heaps with creases between them, and smaller ones on top: how high they are, about 0.4 on average, and their slopes. */
vec3 billows(vec2 p) {
    vec3 large = slopes(p), small;
    float side = large.x < 0.5 ? -2.0 : 2.0;
    vec3 sum = vec3(abs(large.x * 2.0 - 1.0), large.yz * side) * 0.62;
    vec2 q = TWIST * p * 2.17 + 7.3;
    small = slopes(q);
    side = small.x < 0.5 ? -2.0 : 2.0;
    sum += vec3(abs(small.x * 2.0 - 1.0), (small.yz * side) * TWIST * 2.17) * 0.32;
    small = slopes(TWIST * q * 2.31 + 3.1);
    return sum + vec3(small.x, (small.yz * TWIST) * TWIST * 5.0) * 0.17;
}`;
/**
 * The painters of everything that has no solid surface. They need what the shader of `SpriteBatch` declares.
 * All of them get the place in pixels of the image from its middle, and return a colour that is multiplied with
 * what it covers. A light covers less than it adds, but without covering anything fire would turn yellow on grass.
 */
export const CLOUD_PAINTERS = `${BILLOWS}
/** Colour of a tone between two tones of a ramp. */
vec3 readTone(float tone) {
    float low = floor(tone);
    return mix(readPalette(low / 255.0, vLook.x), readPalette((low + 1.0) / 255.0, vLook.x), smoothstep(0.15, 0.85, tone - low));
}
/** Which way something of the image points on the screen, y down. */
vec2 fromImage(vec2 p) {
    p.x *= vLook.y;
    return vec2(vBasis.x * p.x - vBasis.y * p.y, vBasis.y * p.x + vBasis.x * p.y);
}
/** Light of the sun on something that is turned this way on the screen, y down: 1 = straight at it. */
float shed(vec3 normal) {
    return dot(normal, vec3(uSunSeen.x, -uSunSeen.y, uSunSeen.z));
}
/** Water in the air is grey and white, whatever the blue of its palette. Blood stays what it is. */
vec3 pale(vec3 color) {
    return mix(color, vec3(dot(color, vec3(0.3, 0.6, 0.1))) * vec3(0.96, 1.0, 1.03), 0.62 * smoothstep(0.02, 0.2, color.b - color.r));
}
${DROP_BURST}
/** Clouds do not end in a line where they touch something solid. */
float findRoom(float reach) {
    return smoothstep(0.0, 1.0, (texelFetch(uSolidDepth, ivec2(gl_FragCoord.xy), 0).r * uFar - vDistance) / max(reach, 8.0));
}
#if MODE == 0
/** Palette indices left of a pixel of the atlas, at it and right of it. */
vec3 readThree(ivec2 at) {
    int first = at.x - 1, last = at.x + 1;
    vec4 a = texelFetch(uAtlas, ivec2(first >> 2, at.y), 0), b = texelFetch(uAtlas, ivec2(last >> 2, at.y), 0);
    return vec3(a[first & 3], (at.x & 3) == 0 ? b.x : a[at.x & 3], b[last & 3]);
}
/** Weights of the three pixels around a place. Together they swallow every dither pattern. */
vec3 weigh(float f) {
    return vec3(0.5 * (0.5 - f) * (0.5 - f), 0.75 - f * f, 0.5 * (0.5 + f) * (0.5 + f));
}
/**
 * Tone and coverage of an image around a place, the tone times the coverage. Only pixels count whose
 * tone is no further than "reach" from "own".
 */
vec2 blend(vec2 at, vec4 rect, float own, float reach) {
    vec2 middle = floor(at), sum = vec2(0.0);
    vec3 across = weigh(at.x - middle.x - 0.5), down = weigh(at.y - middle.y - 0.5);
    vec3 columns = middle.x + vec3(-1.0, 0.0, 1.0);
    across *= step(-0.5, columns) * step(columns, vec3(rect.z - 0.5));
    for (int row = 0; row < 3; row++) {
        float y = middle.y + float(row - 1);
        if (y > -0.5 && y < rect.w - 0.5) {
            vec3 tones = readThree(ivec2(rect.xy + vec2(middle.x, y) + 0.5)) * 255.0;
            vec3 weights = across * down[row] * step(0.5, tones) * step(abs(tones - own), vec3(reach));
            sum += vec2(dot(tones, weights), weights.x + weights.y + weights.z);
        }
    }
    return sum;
}
/** A cloud on its way from one image to the next: what it covers and how light it is grow, not its colours. */
vec2 grow(vec2 middle) {
    vec2 mixed = blend(middle + vRect.zw * 0.5, vRect, 0.0, 256.0);
    return vCloud.y < 0.004 ? mixed : mix(mixed, blend(middle + vNext.zw * 0.5, vNext, 0.0, 256.0), vCloud.y);
}
/** Colour of a tone while one ramp gives way to the next one. */
vec3 readBoth(float tone) {
    vec3 color = readTone(tone);
    if (vNext.y > 0.004) {
        float low = floor(tone);
        color = mix(color, mix(readPalette(low / 255.0, vNext.x), readPalette((low + 1.0) / 255.0, vNext.x), smoothstep(0.15, 0.85, tone - low)), vNext.y);
    }
    return color;
}
/** Dust and haze are paler than what they were torn from, smoke and blood keep their colours. */
vec3 airy(vec3 color) {
    float grey = dot(color, vec3(0.3, 0.6, 0.1));
    return mix(color, grey * vec3(1.05, 1.0, 0.93) + 0.06, 0.45 * smoothstep(0.02, 0.3, (color.g - color.b) / max(max(color.r, color.g), 0.02)));
}
/** The same tone without the steps of the ramp. What has images has no second ramp. */
vec3 readAiry(float tone, bool isMade) {
    vec3 tones = clamp(tone + vec3(-1.1, 0.0, 1.1), 1.0, 8.0);
    return airy((isMade ? readBoth(tones.x) + readBoth(tones.y) + readBoth(tones.z) : readTone(tones.x) + readTone(tones.y) + readTone(tones.z)) / 3.0);
}
/** Dust and snow in the shape of their images, for rings and other shapes that nothing else can make. */
vec4 paintShape(vec2 middle) {
    vec2 p = vLocal * vCloud.x + vCloud.z * vec2(3.7, 5.3);
    float thin = 1.0 - vTint.a;
    vec2 drift = (vec2(billow(p * 0.21), billow(p * 0.21 + 41.0)) - 0.5) * 3.0 / vCloud.x;
    vec2 apart = (vec2(billow(p * 0.7 + 5.0), billow(p * 0.7 + 77.0)) - 0.5) * 3.6 / vCloud.x;
    vec2 mixed = (grow(middle + drift + apart) + grow(middle + drift - apart)) * 0.5;
    if (mixed.y < 0.01) {
        return vec4(0.0);
    }
    vec3 grain = billows(p * 0.3);
    float body = smoothstep(0.05, 1.05, mixed.y + (grain.x - 0.42) * (0.8 + thin * 0.6) - thin * 0.35) * mix(vTint.a, 1.0, 0.25);
    float tone = mixed.x / mixed.y + 0.7 - dot(grain.yz, vec2(uSunSeen.x, -uSunSeen.y)) * 0.3 + (1.0 - body) * 0.7;
    return vec4(readAiry(tone, false) * vTint.rgb, 1.0) * body * 0.86;
}
/** Drops that are there where the image is: how much light one catches, 0 = none. */
float findDrops(vec2 middle, vec2 p, float often, float cells) {
    vec2 slant = vec2(p.x * 0.88 + p.y * 0.47, p.y * 0.88 - p.x * 0.47) * cells, cell = floor(slant);
    vec2 chance = vec2(scatterFine(cell + 11.0), scatterFine(cell + 71.0));
    float radius = 0.1 + 0.3 * chance.x * chance.y;
    vec2 way = slant - cell - 0.5 - (chance - 0.5) * (1.0 - 2.0 * radius);
    // Drops leave the sheet: they look for it a bit away from where they are.
    vec2 from = middle + ((chance.yx - 0.5) * 5.0 - way / cells) / vCloud.x;
    float far = length(way * vec2(1.0, 0.8)) / radius;
    return step(1.0 - often, scatterFine(cell + 31.0)) * step(0.002, look(floor(from + vRect.zw * 0.5))) * smoothstep(1.0, 0.72, far)
        * (0.55 + 0.45 * smoothstep(0.9, 0.2, length(way / radius + vec2(0.35))));
}
/** Soil that is thrown up: streaks of it, crumbs of two sizes, and the dust that they leave in the air. */
vec4 paintGrains(vec2 middle) {
    vec2 p = vLocal * vCloud.x + vCloud.z * vec2(3.7, 5.3);
    float thin = 1.0 - vTint.a, age = vNature.y;
    vec2 drift = (vec2(billow(p * 0.3), billow(p * 0.3 + 41.0)) - 0.5) * 3.4 / vCloud.x, mixed = grow(middle + drift);
    vec3 streak = slopes(vec2(p.x * 0.8, p.y * 0.3));
    float fine = billow(vec2(p.x * 1.9, p.y * 0.75) + 19.0), shape = mixed.y + (streak.x * 0.55 + fine * 0.45 - 0.5) * 1.2;
    float soil = smoothstep(0.55, 1.0, shape - age * 0.4 - thin * 0.4), veil = smoothstep(0.0, 1.05, shape + 0.1) * 0.42;
    // What was thrown up falls down again.
    vec2 fall = vec2(0.0, -age * age * vRect.w * vCloud.x * 0.25);
    float crumbs = max(findDrops(middle, p + fall, 0.5, 0.8), findDrops(middle, p + fall * 1.3 + 13.0, 0.65, 1.7)) * smoothstep(1.0, 0.85, age);
    float isCrumb = step(0.01, crumbs), body = max(max(soil * 0.94, veil), isCrumb * 0.95) * mix(1.0, vTint.a, 0.5);
    if (body < 0.01) {
        return vec4(0.0);
    }
    float own = mixed.y > 0.01 ? mixed.x / mixed.y : 3.5, tone = own + (fine - 0.5) * 2.2 - dot(streak.yz, vec2(uSunSeen.x, -uSunSeen.y)) * 1.1;
    vec3 fresh = readTone(clamp(isCrumb > 0.5 ? 1.0 + crumbs * 4.6 : tone - 0.5, 1.0, 8.0));
    // Damp soil is darker and less yellow than dust.
    vec3 color = mix(airy(readTone(clamp(tone + 1.8, 1.0, 8.0))), mix(fresh, vec3(dot(fresh, vec3(0.3, 0.6, 0.1))), 0.35), max(soil, isCrumb));
    return vec4(color * vTint.rgb, 1.0) * body;
}
/** A thin sheet that light falls through, streaks of white in it, and a cloud of drops around it. */
vec4 paintWater(vec2 middle) {
    vec2 p = vLocal * vCloud.x + vCloud.z * vec2(3.7, 5.3);
    vec2 drift = (vec2(billow(p * 0.3), billow(p * 0.3 + 41.0)) - 0.5) * 2.4 / vCloud.x;
    vec2 mixed = grow(middle + drift);
    vec3 grain = slopes(vec2(p.x * 0.75, p.y * 0.32));
    float fine = billow(vec2(p.x * 1.7, p.y * 0.8) + 19.0);
    float sheet = smoothstep(0.35, 1.0, mixed.y + (grain.x * 0.6 + fine * 0.4 - 0.5) * 0.9 - vNature.y * 0.3);
    float own = mixed.y > 0.01 ? mixed.x / mixed.y : 6.0;
    float tone = mix(own, 5.6, 0.4) + (fine - 0.5) * 2.6 - dot(grain.yz, vec2(uSunSeen.x, -uSunSeen.y)) * 0.6;
    float veil = sheet * mix(0.42, 0.85, smoothstep(5.5, 8.0, tone));
    vec2 fall = vec2(0.0, -vNature.y * vNature.y * vRect.w * vCloud.x * 0.3);
    float drops = max(findDrops(middle, p + fall, 0.5, 0.85), findDrops(middle, p + fall * 1.4 + 13.0, 0.7, 1.7)) * smoothstep(1.0, 0.8, vNature.y);
    float body = max(veil, step(0.01, drops) * 0.9) * vTint.a;
    tone = drops > 0.01 && drops * 8.0 > tone * veil ? 4.0 + drops * 4.4 : tone;
    return body < 0.01 ? vec4(0.0) : vec4(pale(readTone(clamp(tone, 1.0, 8.0))) * vTint.rgb, 1.0) * body;
}
/** A lace of bubbles: thin lines where they meet, water shows between them. */
vec4 paintFoam(vec2 middle) {
    vec2 p = vLocal * vec2(1.0, vLook.z) * vCloud.x + vCloud.z * vec2(3.7, 5.3);
    vec2 drift = vec2(billow(p * 0.3), billow(p * 0.3 + 41.0)) - 0.5;
    vec2 mixed = grow(middle + drift * 1.6 / vCloud.x);
    if (mixed.y < 0.01) {
        return vec4(0.0);
    }
    float wide = abs(billow(p * vec2(0.55, 0.9) + drift * 2.0) - 0.5), close = abs(billow(p * vec2(1.25, 2.0) + 23.0) - 0.5);
    float lace = max(smoothstep(0.2, 0.0, wide), smoothstep(0.24, 0.03, close) * 0.75);
    float own = mixed.x / mixed.y, dense = smoothstep(0.15, 0.95, mixed.y);
    float body = dense * mix(0.22 + 0.4 * smoothstep(5.0, 8.0, own), 0.9, lace * smoothstep(1.1, 0.4, vNature.y + (1.0 - dense) * 0.4)) * vTint.a;
    return vec4(pale(readTone(clamp(own + (lace - 0.35) * 1.8, 1.0, 8.0))) * vTint.rgb, 1.0) * body;
}
/** A ball that curls and comes apart. The sun shines on smoke and dust; fire is hot in the creases and sooty on top. */
vec4 paintPuff(vec2 middle) {
    vec2 reach = vRect.zw * 0.5, q = middle / reach;
    if (dot(q, q) > 2.3) {
        return vec4(0.0);
    }
    float pixels = min(reach.x, reach.y) * vCloud.x, thin = 1.0 - vTint.a, hot = vCloud.y, age = vNature.y, rest = max(thin, age * 0.6);
    vec2 side = vLocal * vCloud.x, p = side / clamp(pixels * 0.6, 1.6, 8.0) + vCloud.z * vec2(3.7, 5.3);
    // Smoke turns over while it rises.
    p += vec2(sin(p.y * 0.7 + vNature.w * 0.8) * 0.25, vNature.w * mix(0.35, 0.9, hot));
    // No two of them have the same outline.
    q += (vec2(billow(p * 0.5 + 3.0), billow(p * 0.5 + 29.0)) - 0.5) * mix(0.75, 0.25, hot);
    vec3 heap = billows(p);
    float way = dot(q, q), dense = 1.0 - way + (heap.x - 0.42) * mix(1.0, 1.7, rest) - thin * 0.4;
    float fire = smoothstep(0.0, mix(0.55, 1.05, rest), dense) * mix(1.0, 0.72, thin);
    // Black smoke hides what is behind it, dust and steam are only a veil.
    float black = 1.0 - smoothstep(0.14, 0.42, dot(readBoth(4.5), vec3(0.3, 0.6, 0.1))), column = max(dense + 0.1, 0.0);
    float smoke = (1.0 - exp(-column * column * mix(1.6, 4.0, black))) * mix(1.0, 0.55, thin * (1.0 - 0.5 * black));
    float body = mix(smoke, fire, hot) * (1.0 - exp(-sqrt(reach.x * reach.y) * vCloud.x * 0.26)) * smoothstep(0.0, 0.06, age) * smoothstep(1.0, 0.7, age);
    if (body < 0.01) {
        return vec4(0.0);
    }
    float light = shed(normalize(vec3(side / max(pixels, length(side) * 1.05) * 0.85 - heap.yz * 0.25, sqrt(max(1.0 - way, 0.0)) * 0.75 + 0.25)));
    float cool = vNature.z + 0.9 - 1.9 * black + (light - 0.1) * 2.5 + (heap.x - 0.4) * 1.3 + (1.0 - smoke) * 0.7;
    float warm = min(vNature.z, 6.7) + (0.6 - way) * 2.2 - (heap.x - 0.36) * mix(1.6, 4.2, smoothstep(0.05, 0.45, age));
    float tone = clamp(mix(cool, warm, hot), 1.0, 8.0), glow = hot * smoothstep(3.2, 6.2, tone);
    vec3 color = hot > 0.99 ? readBoth(tone) : mix(readAiry(tone, true), readBoth(tone), hot);
    return vec4(color * vTint.rgb * (1.0 + 0.25 * glow), 1.0 - 0.6 * glow) * body * findRoom(pixels * 4.0);
}
/** Gas that burns while it rises: a round foot, a white heart, and red tongues that tear off at the top. */
vec4 paintFlame(vec2 middle) {
    vec2 size = vRect.zw * vCloud.x, p = vec2(vLocal.x, -vLocal.y) * vCloud.x;
    float up = 0.5 + p.y / size.y, high = clamp(up, 0.0, 1.0), time = vNature.w * (1.0 + 0.25 * fract(vCloud.z * 0.37));
    if (up < -0.03 || up > 1.12) {
        return vec4(0.0);
    }
    vec2 seed = vCloud.z * vec2(3.7, 5.3), q = vec2(p.x, p.y * 0.6) / clamp(size.x * 0.5, 2.6, 8.0);
    float large = billow(q * 0.8 + seed - vec2(0.0, time * 2.2)) - 0.5, middling = billow(q * 1.9 + seed + 17.0 - vec2(0.0, time * 4.6)) - 0.5;
    float small = billow(q * 4.2 + seed + 31.0 - vec2(0.0, time * 8.0)) - 0.5;
    // The higher, the more it sways.
    float side = p.x / size.x * 2.0 + (large * 1.5 + middling * 0.6) * high, wide = 1.9 * sqrt(high + 0.03) * pow(1.0 - high * 0.97, 0.85);
    float weak = 1.0 - vTint.a, inside = 1.0 - weak * (0.35 + 0.6 * high) - abs(side) / max(wide, 0.02) + (large * 0.5 + middling * 0.9 + small * 0.7) * (0.25 + 1.5 * high);
    float body = smoothstep(0.0, 0.2, inside) * smoothstep(-0.03, 0.04, up) * smoothstep(1.12, 0.9, up) * smoothstep(0.0, 0.25, vTint.a);
    if (body < 0.01) {
        return vec4(0.0);
    }
    float heat = pow(clamp(inside, 0.0, 1.0), 0.8) * (1.08 - 0.72 * high) * (1.0 - 0.3 * weak);
    return vec4(readTone(clamp(2.9 + heat * 5.4, 1.0, 8.0)) * vTint.rgb * 1.12, 0.85 - 0.3 * heat) * body;
}
/** Edge and light of a round thread around a line: how much it covers, its tone. */
vec2 round2(float across, float girth, float soft, vec2 side) {
    float share = across / max(girth, 0.01), cover = smoothstep(girth + soft, girth - soft, abs(across));
    float inner = clamp(share, -1.0, 1.0), light = shed(vec3(side * inner, sqrt(1.0 - inner * inner)));
    return vec2(cover * step(0.02, girth), 3.4 + 3.0 * light + 3.0 * smoothstep(0.86, 0.98, light));
}
/**
 * Drops strewn over this room around the middle, each of them a little ball of glass or blood: how much they cover, how much light
 * they catch. "stretch" says how much they are drawn out along x, "stout" is the radius of the largest ones.
 */
vec2 strew(vec2 at, vec2 room, float often, float stretch, float stout, float soft) {
    vec2 best = vec2(0.0);
    for (int i = 0; i < 9; i++) {
        float number = float(i) * 5.0 + 2.0;
        vec2 chance = vec2(scatterFine(vec2(vCloud.z + 1.0, number)), scatterFine(vec2(number, vCloud.z + 57.0)));
        // Most of them are small.
        float size = fract(chance.x * 7.31 + chance.y * 3.7), radius = stout * (0.3 + 0.7 * size * size);
        vec2 way = (at - (chance - 0.5) * room) / vec2(stretch, 1.0);
        float far = length(way), cover = smoothstep(radius + soft, max(radius - soft, 0.0), far) * min(1.0, radius / soft * 0.8 + 0.1);
        if (fract(chance.y * 5.13 + chance.x) < often && cover > best.x) {
            best = vec2(cover, smoothstep(1.1, 0.2, length(way / radius - vec2(uSunSeen.x, -uSunSeen.y) * 0.45)));
        }
    }
    return best;
}
/** Water that is thrown up: at first white with the air in it, then a torn veil that light falls through, in the end only drops. */
vec4 paintSpray(vec2 middle) {
    vec2 size = vRect.zw * vCloud.x, at = middle * vCloud.x, seed = vCloud.z * vec2(3.7, 5.3);
    float age = vNature.y, soft = 0.55 / uPixel, isSheet = smoothstep(4.0, 9.0, size.x), body = 0.0, bright = 0.0;
    if (isSheet > 0.0) {
        vec2 q = at + (vec2(billow(at * 0.3 + seed), billow(at * 0.3 + seed + 17.0)) - 0.5) * 2.2, share = q / (size * vec2(0.7, 0.55 + 0.9 * age));
        float clump = billow(q * vec2(0.36, 0.6) + seed), fine = billow(q * vec2(0.85, 1.6) + seed + 31.0) - 0.5, grain = billow(q * vec2(2.6, 3.1) + seed + 63.0) - 0.5;
        float mass = (1.0 - dot(share, share)) * (1.1 - 0.5 * age) + (clump - 0.5) * (1.0 + age) + fine * 0.7 + grain * 0.45 - age * 0.9;
        body = smoothstep(0.0, 1.0, mass) * mix(0.66, 0.3, age) * isSheet;
        bright = 0.28 + 0.42 * smoothstep(0.3, 1.0, mass) + fine * 0.32 + grain * 0.55;
    }
    vec2 drops = strew(at, vec2(size.x * 1.5, size.y * (1.5 + 1.8 * age)), mix(0.95, 0.35 + 0.6 * age, isSheet), mix(1.25, 1.7, isSheet), 0.26, soft);
    float bead = drops.x * (0.5 + 0.4 * drops.y);
    bright = mix(bright, 0.45 + 0.55 * drops.y, bead / max(bead + body, 0.01));
    body = max(body, bead) * vTint.a * smoothstep(1.0, 0.82, age);
    if (body < 0.01) {
        return vec4(0.0);
    }
    // Full of air it is paler than where it comes from, and the light of the sky shines through it.
    vec3 color = readTone(clamp(4.2 + bright * 3.8, 1.0, 8.0));
    return vec4(mix(pale(color), vec3(dot(color, vec3(0.3, 0.6, 0.1))) * vec3(0.98, 1.0, 1.0) + 0.05, 0.4) * vTint.rgb, 1.0) * body;
}
${MIST_PAINTER}
/** Lumps that tumble along: no two of them are alike, and the sun shines on one side of each. */
vec4 paintCrumbs() {
    vec2 room = max(vRect.zw * vCloud.x, vec2(2.0)) * (1.2 + 0.7 * vNature.y), at = vLocal * vCloud.x;
    float soft = 0.5 / uPixel, body = 0.0, tone = 1.0;
    for (int i = 0; i < 6; i++) {
        float number = float(i) * 5.0 + 2.0;
        vec3 chance = vec3(scatterFine(vec2(vCloud.z + 1.0, number)), scatterFine(vec2(number, vCloud.z + 57.0)), scatterFine(vec2(vCloud.z + 23.0, number)));
        float radius = 0.11 + 0.4 * chance.z * chance.z;
        vec2 way = at - (chance.xy - 0.5) * room;
        if (dot(way, way) < pow(radius * 1.45 + soft, 2.0)) {
            float turn = atan(way.y, way.x) + chance.x * 6.28 + vNature.w * (chance.y - 0.5) * 13.0;
            float edge = radius * (1.0 + 0.2 * sin(turn * 2.0) + 0.16 * sin(turn * 3.0 + chance.z * 9.0) + 0.07 * sin(turn * 7.0)), far = length(way);
            float cover = smoothstep(edge + soft, max(edge - soft, 0.0), far) * min(1.0, radius / soft);
            if (cover > body) {
                float light = shed(normalize(vec3(way / edge * 0.9, sqrt(max(1.0 - far * far / edge / edge, 0.0)) + 0.15)));
                body = cover;
                tone = 2.1 + 4.4 * light + 0.9 * sin(turn * 5.0) * far / edge + (chance.x - 0.5) * 1.6;
            }
        }
    }
    return body < 0.01 ? vec4(0.0) : vec4(readTone(clamp(tone, 1.0, 8.0)) * vTint.rgb, 1.0) * body * vTint.a;
}
/** Strings that are thick at the head, wobble and tie themselves off into drops. The large ones are a whole fan of them. */
vec4 paintLiquid(vec2 middle) {
    if (vCloud.y > 0.25) {
        return vCloud.y > 0.87 ? paintSpray(middle) : vCloud.y > 0.62 ? paintMist(middle) : paintCrumbs();
    }
    vec2 size = vRect.zw * vCloud.x, at = middle * vCloud.x, side = fromImage(vec2(0.0, 1.0)), best = vec2(0.0);
    float soft = 0.6 / uPixel, age = clamp(vNature.w * 1.6, 0.0, 1.0);
    int count = int(clamp(size.x * size.y * 0.02 + 2.0, 2.0, 8.0));
    for (int i = 0; i < count; i++) {
        vec4 chance = vec4(scatterFine(vec2(vCloud.z, float(i) * 7.0)), scatterFine(vec2(vCloud.z + 3.0, float(i) * 5.0)),
            scatterFine(vec2(vCloud.z + 9.0, float(i) * 3.0)), scatterFine(vec2(vCloud.z + 21.0, float(i) * 11.0)));
        float reach = clamp(size.x * 0.62, 2.2, 5.5) * (i == 0 ? 1.0 : 0.3 + 0.6 * chance.x);
        vec2 way = at - vec2(size.x * 0.62 - reach, 0.0) * (chance.y * 2.0 - 1.0);
        // The farther from where they come from, the farther they are apart.
        way.y -= (chance.z - 0.5) * size.y * (i == 0 ? 0.4 : 1.5) * (0.65 + 0.35 * at.x / max(size.x * 0.5, 1.0));
        float along = way.x / reach;
        if (abs(along) < 1.0) {
            float swell = billow(vec2(along * 2.4 + chance.w * 40.0, 9.0)), bend = (billow(vec2(along * 1.2 + chance.x * 60.0, 3.0)) - 0.5) * 1.5 * (1.0 - along * 0.6);
            float girth = (0.13 + 0.24 * chance.w * chance.w) * mix(0.25, 1.0, smoothstep(-1.0, 0.8, along)) * sqrt(1.0 - pow(max(along - 0.72, 0.0) / 0.28, 2.0));
            girth *= smoothstep(age * 0.9 - 0.3, age * 0.9 + 0.12, swell) * (0.8 + 0.6 * swell);
            vec2 string = round2(way.y - bend, girth, soft, side);
            best = string.x > best.x ? string : best;
        }
        vec2 drop = at - (chance.zw - 0.5) * vec2(size.x * 1.3, size.y * 1.7 * (0.6 + 0.6 * age));
        float radius = 0.1 + 0.24 * chance.x * chance.y, far = length(drop);
        if (far < radius + soft) {
            float light = shed(vec3(fromImage(drop) / radius * 0.95, sqrt(max(1.0 - far * far / radius / radius, 0.0))));
            vec2 bead = vec2(smoothstep(radius + soft, radius - soft, far), 3.4 + 3.0 * light + 3.0 * smoothstep(0.86, 0.98, light));
            best = bead.x > best.x ? bead : best;
        }
    }
    vec2 fine = strew(at, size * vec2(1.3, 1.9), clamp(size.x * 0.06, 0.2, 0.9), 1.5, 0.22, soft);
    best = fine.x > best.x ? vec2(fine.x, 3.6 + 4.0 * fine.y) : best;
    return best.x < 0.01 ? vec4(0.0) : vec4(pale(readTone(clamp(best.y, 1.0, 8.0))) * vTint.rgb, 1.0) * best.x * vTint.a;
}
/** It tumbles, and the fire eats its way in from the edge until only black is left. */
vec4 paintScrap() {
    vec2 p = vec2(vLocal.x, -vLocal.y) * vCloud.x, seed = vCloud.z * vec2(3.7, 5.3);
    float size = min(vRect.z, vRect.w) * vCloud.x, pace = 0.6 + fract(vCloud.z * 0.37), time = vNature.w * pace;
    float turn = vCloud.z * 2.4 + time * 2.1, flip = cos(vCloud.z + time * 6.5), soft = 0.5 / uPixel + 0.08;
    // From the side it is hardly more than a line.
    vec2 q = vec2(cos(turn) * p.x + sin(turn) * p.y, (cos(turn) * p.y - sin(turn) * p.x) / max(abs(flip), 0.2));
    float ragged = (billow(q * 0.8 + seed) - 0.5) * size * 0.3 + (billow(q * 2.1 + seed + 9.0) - 0.5) * size * 0.16;
    vec2 edge = size * vec2(0.36, 0.25) - abs(q);
    float inside = min(edge.x, edge.y) + ragged, body = smoothstep(-soft, soft, inside) * smoothstep(0.0, 0.2, vTint.a) * smoothstep(1.0, 0.85, vNature.y);
    if (body < 0.01) {
        return vec4(0.0);
    }
    float heat = smoothstep(0.7, 0.1, vNature.y) * (0.75 + 0.25 * sin(time * 23.0 + vCloud.z)), front = smoothstep(size * 0.16 * heat + 0.05, 0.0, inside);
    vec3 ash = vec3(0.13, 0.12, 0.115) * (0.65 + 0.5 * abs(flip) + 0.3 * billow(q * 1.7 + seed + 30.0));
    return vec4(mix(ash, mix(vec3(0.86, 0.2, 0.05), vec3(1.0, 0.72, 0.28), front * heat), front * heat), 1.0) * body;
}
vec4 paintCloud(vec2 middle) {
    int matter = int(vNature.x + 0.5);
    if (matter == ${CloudKind.Scrap}) {
        return paintScrap();
    }
    if (matter == ${CloudKind.Puff}) {
        return paintPuff(middle);
    }
    if (matter == ${CloudKind.Flame}) {
        return paintFlame(middle);
    }
    if (matter == ${CloudKind.Liquid}) {
        return paintLiquid(middle);
    }
    vec4 color = matter == ${CloudKind.Grains} ? paintGrains(middle) : matter == ${CloudKind.Water} ? paintWater(middle)
        : matter == ${CloudKind.Foam} ? paintFoam(middle) : paintShape(middle);
    return matter == ${CloudKind.Foam} ? color : color * findRoom(vCloud.w * 0.8);
}
#else
/** A burst of light in the colours of the ramp, as large as the image. */
vec4 paintBurst(vec2 middle) {
    float age = vNature.y, way = length(middle) / (0.5 * max(vRect.z, vRect.w)), angle = atan(middle.y, middle.x);
    float rays = 0.5 + 0.25 * (sin(angle * 7.0 + vCloud.z) + sin(angle * 11.0 + vCloud.z * 2.3));
    float light = 1.7 * exp(-way * way * mix(9.0, 20.0, age)) + rays * rays * 1.5 * exp(-way * mix(2.4, 4.0, age));
    light *= (1.0 - age * age) * vTint.a * smoothstep(1.0, 0.7, way);
    return vec4(readTone(1.0 + 7.0 * min(light, 1.0)) * min(light * 1.3, 1.0), min(light, 1.0) * 0.6);
}
/** One tongue of fire from the muzzle along "way", which is 1 long: how hot it is. */
float shoot(vec2 at, vec2 way, float reach, float wide, float torn) {
    float along = dot(at, way) / reach, across = abs(at.y * way.x - at.x * way.y) / reach, front = clamp(along, 0.0, 1.0);
    float inside = 1.0 - across / max(wide * (0.26 + 1.25 * front) * sqrt(1.0 - front), 0.004) + torn * (0.15 + 1.1 * front);
    return along < -0.1 || along > 1.0 ? 0.0 : clamp(inside, 0.0, 1.0) * (1.08 - 0.9 * front) * smoothstep(-0.1, 0.05, along);
}
/** Gas that leaves a barrel burning: a white core, a long jet that turns red at its end, and shorter ones out of the brake. */
vec4 paintJet(vec2 middle) {
    float age = vNature.y, seen = max(vNature.z, 0.2), size = vRect.z, wide = vRect.w / vRect.z;
    // The muzzle is at the left end of the image. Seen from the front the jet is a star.
    vec2 at = middle + vec2(size * 0.5 * seen, 0.0), p = at / size;
    // Streaks along the way of the gas.
    float torn = (billow(vec2(p.x * 3.4 - age * 3.0, p.y * 11.0 / max(wide * 3.0, 0.4)) + vCloud.z * vec2(3.7, 5.3)) - 0.5) * 1.3
        + (billow(vec2(p.x * 8.0 - age * 7.0, p.y * 26.0 / max(wide * 3.0, 0.4)) + vCloud.z * vec2(5.1, 2.9)) - 0.5) * 0.9;
    float reach = size * (0.5 + 0.5 * smoothstep(0.0, 0.3, age)), heat = shoot(at, vec2(1.0, 0.0), reach * seen, wide / seen, torn);
    for (int i = 0; i < 4; i++) {
        float chance = scatterFine(vec2(vCloud.z, float(i) * 7.0)), turn = ((i < 2 ? 0.3 : 1.25) + 0.3 * chance) * float(1 - 2 * (i & 1));
        heat = max(heat, shoot(at, normalize(vec2(cos(turn) * seen, sin(turn))), reach * (i < 2 ? 0.5 : 0.26) * (0.6 + 0.6 * chance), wide * (i < 2 ? 0.6 : 1.0), torn) * 0.88);
    }
    // The gas is hottest where it leaves the barrel, and it glows around itself.
    float core = length(at * vec2(0.85, 1.0)) / (size * wide * 0.5) * (1.0 + 0.5 * torn), around = length((p - vec2(0.18 * seen, 0.0)) * vec2(1.0, 1.7));
    heat = max(max(heat * (0.72 + 0.4 * torn), exp(-core * core * 2.2) * 1.15) - age * (0.3 + 0.4 * torn) * step(0.001, heat) - 1.2 * smoothstep(0.5, 1.0, age), 0.0);
    float body = smoothstep(0.03, 0.42, heat), fade = smoothstep(1.0, 0.85, age) * vTint.a, halo = exp(-around * around * 14.0) * 0.3 * (1.0 - age);
    return vec4(readTone(clamp(2.0 + 6.6 * heat, 1.0, 8.0)) * 1.12 * body + readTone(4.6) * halo * (1.0 - body), (0.8 - 0.35 * min(heat, 1.0)) * body) * fade;
}
/** What burns behind a nozzle: white at first, then orange and red, and always fluttering. */
vec4 paintBurner(vec2 middle) {
    float seen = max(vNature.z, 0.25), reach = vRect.z * seen, along = middle.x / reach, across = middle.y / vRect.w * 2.0;
    vec2 p = vec2(along * 5.0 - vNature.w * 40.0, across * 1.6) + vCloud.z * vec2(3.7, 5.3);
    float torn = (billow(p) - 0.5) * 1.3 + (billow(p * 2.3 + 9.0) - 0.5) * 0.7, front = max(along, 0.0);
    float inside = 1.0 - abs(across) / max((1.0 - 0.7 * front) * mix(1.0, 0.75, seen), 0.05) + torn * (0.15 + 1.2 * front);
    float light = smoothstep(0.0, 0.8, inside) * (1.0 - 0.55 * front) * smoothstep(1.05, 0.5, front) * smoothstep(-0.12, 0.02, along);
    // Seen from behind there is only its round end.
    light = max(light, (1.0 - seen) * smoothstep(1.0, 0.2, length(middle) / vRect.w * 1.6));
    float glow = exp(-dot(vec2(along - 0.15, across * 0.3), vec2(along - 0.15, across * 0.3)) * 9.0) * 0.22, body = smoothstep(0.02, 0.35, light) * vTint.a;
    return vec4(readTone(clamp(2.6 + light * 5.8, 1.0, 8.0)) * 1.12 * body + readTone(5.0) * glow * (1.0 - body) * vTint.a, (0.8 - 0.4 * light) * body);
}
/** A spark: white at the head, and a tail that gets thinner and redder. */
vec4 paintTrace(vec2 middle) {
    vec2 size = vRect.zw * vCloud.x, at = middle * vCloud.x;
    bool isDot = size.x < size.y * 2.0;
    float girth = 0.26 + 0.1 * size.y, reach = isDot ? 0.0 : max(size.x * vNature.z * 0.5 - girth, 0.0), soft = 0.4 / uPixel + 0.1;
    float along = isDot ? 1.0 : clamp(at.x / max(reach, 0.01) * 0.5 + 0.5, 0.0, 1.0), off = length(vec2(at.x - clamp(at.x, -reach, reach), at.y));
    float power = along * along * (0.85 + 0.15 * sin(vNature.w * 47.0 + vCloud.z)) * mix(1.0, 0.7, vNature.y), thick = girth * (0.3 + 0.7 * along);
    float core = smoothstep(thick + soft, thick - soft, off) * min(power * 1.5, 1.0), halo = exp(-off * 1.3) * 0.5 * power;
    float light = min(core + halo, 1.0) * vTint.a;
    return vec4(readTone(clamp(3.4 + 4.8 * core * power + halo, 1.0, 8.0)) * 1.1, 0.75 * core + 0.3) * light;
}
/** Way of a bolt off its straight line, both ends stay where they are. */
float stray(float along, float seed) {
    return ((billow(vec2(along * 2.2 + seed, seed)) - 0.5) * 1.1 + (billow(vec2(along * 5.6 + seed, seed + 7.0)) - 0.5) * 0.7
        + (billow(vec2(along * 14.0 + seed, seed + 13.0)) - 0.5) * 0.3) * sqrt(max(1.0 - along * along, 0.0));
}
/** Thin bright bolts in a soft glow. Those as high as they are wide go off in all directions. */
vec4 paintArc(vec2 middle) {
    vec2 size = vRect.zw * vCloud.x * 0.5, at = middle * vCloud.x;
    float moment = floor(vNature.w * 40.0), light = 0.0, isRound = step(0.75, size.y / size.x);
    int count = isRound > 0.5 ? 4 : 2;
    for (int i = 0; i < count; i++) {
        float seed = vCloud.z * 1.7 + float(i) * 23.0 + moment * 5.0, turn = isRound * (float(i) + scatterFine(vec2(seed, 2.0))) * 1.5708;
        vec2 way = vec2(cos(turn) * at.x + sin(turn) * at.y, cos(turn) * at.y - sin(turn) * at.x);
        float along = way.x / size.x;
        // The ones of a round discharge begin in the middle.
        along = isRound > 0.5 ? along * 2.0 - 1.0 : along;
        if (abs(along) < 1.0) {
            float off = abs(way.y - stray(along, seed) * size.y * mix(1.0, 0.55, isRound)), power = i == 0 || isRound > 0.5 ? 1.0 : 0.45;
            light = max(light, power * (smoothstep(0.42, 0.1, off) + 0.42 * exp(-off * 1.1)) * smoothstep(1.0, 0.8, along));
        }
    }
    return vec4(readTone(clamp(2.0 + light * 6.4, 1.0, 8.0)) * min(light * 1.2, 1.0), min(light, 1.0) * 0.35) * vTint.a;
}
/** Four rays that open and close. */
vec4 paintStar(vec2 middle) {
    float open = sin(vNature.y * 3.14159), reach = 0.5 * max(vRect.z, vRect.w) * (0.35 + 0.65 * open);
    vec2 p = abs(middle) / reach;
    float light = max(exp(-dot(p, p) * 9.0), max(exp(-p.y * 16.0) * (1.0 - p.x), exp(-p.x * 16.0) * (1.0 - p.y)) * step(max(p.x, p.y), 1.0)) * open * vTint.a;
    return vec4(readTone(clamp(3.0 + light * 6.0, 1.0, 8.0)) * min(light * 1.4, 1.0), min(light, 1.0) * 0.4);
}
/** Bubbles that crowd together on the water: thin films that show only at their rims, with a spark of the sun. One after the other bursts. */
vec4 paintBubble(vec2 middle) {
    vec2 room = max(vRect.zw * vCloud.x, vec2(1.0)), at = vLocal * vCloud.x;
    float soft = 0.5 / uPixel, film = 0.0, spark = 0.0;
    for (int i = 0; i < 7; i++) {
        float number = float(i) * 3.0 + 1.0;
        vec3 chance = vec3(scatterFine(vec2(vCloud.z + 5.0, number)), scatterFine(vec2(number, vCloud.z + 43.0)), scatterFine(vec2(vCloud.z + 91.0, number)));
        float radius = 0.1 + 0.36 * chance.z * chance.z, open = smoothstep(0.0, 0.12, vNature.y - chance.x * 0.25) * step(vNature.y, 0.45 + 0.5 * chance.y);
        // Seen from above they stand on a surface that lies.
        vec2 way = at - (chance.xy - 0.5) * room * vec2(1.0, 0.55);
        float share = length(way) / radius;
        if (open > 0.0 && share < 1.0 + soft / radius) {
            float inside = smoothstep(radius + soft, max(radius - soft, 0.0), length(way)) * open * min(1.0, radius / soft);
            film = max(film, inside * (0.1 + 0.5 * smoothstep(0.35, 1.0, share)));
            spark = max(spark, inside * smoothstep(0.42, 0.1, length(way / radius - vec2(uSunSeen.x, -uSunSeen.y) * 0.5)));
        }
    }
    return vec4(mix(pale(readTone(6.3)), vec3(1.0), spark) * vTint.rgb, 1.0) * max(film, spark * 0.8) * vTint.a;
}
vec4 paintDrop(vec2 middle) {
    vec2 at = vLocal * vCloud.x;
    float soft = 0.45 / uPixel, cover = vCloud.y > 0.75 ? 0.55 * fallAt(at, vNature.w, soft)
        : vCloud.y > 0.25 ? 0.7 * ringAt(middle * 11.0 / vRect.z, vNature.y, 1.0, soft * 11.0 / vRect.z) : crownAt(at, vNature.y, vCloud.z, 0.5, soft);
    return vec4(vec3(0.82, 0.89, 0.92) * vTint.rgb, 1.0) * cover * vTint.a;
}
vec4 paintShine(vec2 middle) {
    int matter = int(vNature.x + 0.5);
    if (matter >= ${Shine.Bubble}) {
        return matter == ${Shine.Bubble} ? paintBubble(middle) : paintDrop(middle);
    }
    return matter == ${Shine.Trace} ? paintTrace(middle) : matter == ${Shine.Jet} ? paintJet(middle) : matter == ${Shine.Arc} ? paintArc(middle)
        : matter == ${Shine.Star} ? paintStar(middle) : matter == ${Shine.Burner} ? paintBurner(middle) : paintBurst(middle);
}
#endif
`;
