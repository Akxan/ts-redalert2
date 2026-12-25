import { RAMP_START } from '../model/MasterPalette';
import { SOAKING } from './soaking.glsl';
import { SURFACE_NUMBER } from './surfacePicture';
/**
 * Paints the weather onto a clean surface. Needs `uPalette`, and `uWind`, `uClimate`, `uTime` and `uPixel3` of the view.
 * more   own light, gloss, material and hold for snow of this colour, see `PaletteTexture`
 * color  of the clean surface
 * kind   see `MaterialKind`
 * fabric number of its surface, see `SURFACE_NUMBER`
 * order  0 = weather never gets there, 15 = it gets there first
 * open   0 sheltered .. 1 free sky above it
 * own    place on the part it belongs to, for patterns
 * height above the lowest point of the thing, for mud
 * rise   above the ground, for snow that piles up there
 * wear   rust, soot, mud, each 0..1
 * cover  snow (above 1 it hides what lies there), ice, water, dust
 * fine   share by which the surface is lighter right here: what gathers there follows the structure of it
 */
export const WEATHERING = `
struct Weathered {
    vec3 color;
    float gloss;
    float glow;
    /** Share of the surface itself that one still sees. */
    float bare;
};
vec3 toneOf(int first, float tone) {
    return texelFetch(uPalette, ivec2(first + int(clamp(floor(tone + 0.5), 0.0, 7.0)), 0), 0).rgb;
}
/** Soft lumps, 0..1. */
float lumps(vec3 p) {
    vec2 q = vec2(p.x + p.y * 0.83, p.z - p.y * 0.61), cell = floor(q), part = q - cell;
    part *= part * (3.0 - 2.0 * part);
    vec4 near = fract(sin(vec4(dot(cell, vec2(127.1, 311.7)), dot(cell + vec2(1.0, 0.0), vec2(127.1, 311.7)),
        dot(cell + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(cell + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
    return mix(mix(near.x, near.y, part.x), mix(near.z, near.w, part.x), part.y);
}
/** Colour of an index of the palette, the player's own for the tones of the player. */
vec3 paintOf(int index, int team) {
    return texelFetch(uPalette, ivec2(index, index >= 16 && index < 32 ? team : 0), 0).rgb;
}
/**
 * Bronze and copper: brown when they are old, bright where hands and rain polish them, pale green in runs below the edges and
 * where the rain lies on them. gloss is changed as well.
 */
vec3 oldBronze(vec3 color, float bright, bool isCast, float age, float order, float open, vec3 normal, vec3 own, inout float gloss) {
    color = isCast ? mix(color, bright * vec3(1.22, 0.86, 0.60), 0.55) * 0.8 : color;
    color = mix(color, vec3(0.80, 0.58, 0.33) * (0.55 + bright), smoothstep(0.42, 0.62, bright) * (isCast ? 0.6 : 0.0));
    float old = isCast ? 0.5 + 0.5 * age : age;
    if (old <= 0.0) {
        return color;
    }
    float runs = lumps(vec3(own.x / 2.8, own.y / 64.0, own.z / 2.8)) * 0.55 + lumps(vec3(own.x / 9.0, own.y / 90.0, own.z / 9.0) + 3.0) * 0.45;
    float lies = clamp(normal.y * 1.5 - 0.3, 0.0, 1.0) * open;
    float green = smoothstep(0.0, 0.42, order * 0.043 + runs * 1.05 + lies * 0.34 + (1.0 - open) * 0.12 - 1.27 + 0.42 * old);
    vec3 patina = mix(vec3(0.23, 0.38, 0.35), vec3(0.58, 0.77, 0.69), clamp(green * 0.75 + bright * 0.7 - 0.2 + (runs - 0.5) * 0.4, 0.0, 1.0));
    gloss = mix(gloss * 1.4, 0.0, green);
    return mix(color, patina, green * 0.82);
}
/** Rust in clouds of several browns, orange where it is young and dark where it has eaten in. age = how long the place has had it, 0..1 */
vec3 rustOf(vec3 own, float age) {
    float old = (lumps(own / 14.0 + 41.0) * 0.6 + lumps(own / 5.0 + 29.0) * 0.4) * 1.1 - 0.2 + age * 0.75;
    return old < 0.5 ? mix(vec3(0.71, 0.41, 0.22), vec3(0.50, 0.265, 0.17), clamp(old * 2.0, 0.0, 1.0)) : mix(vec3(0.50, 0.265, 0.17), vec3(0.30, 0.175, 0.145), clamp(old * 2.0 - 1.0, 0.0, 1.0));
}
/**
 * Steel after a fire: grey-brown scale, rust, the colours of its heat and soot, all of it in clouds that flow into each other.
 * light = how bright the place is of itself, black = how much soot it has got, both 0..1
 */
vec3 burntSteel(vec3 own, float light, float order, float black, float age) {
    float wide = lumps(own / 48.0 + 11.0), mid = lumps(own / 17.0 + 5.0), small = lumps(own / 6.0 + 19.0);
    vec3 scale = mix(vec3(0.30, 0.262, 0.25), vec3(0.60, 0.53, 0.46), mid * 0.55 + small * 0.45);
    float rusty = smoothstep(0.32, 0.76, mid * 0.4 + (1.0 - wide) * 0.36 + small * 0.16 + order * 0.012 + age * 0.15);
    // Bare steel runs from straw to violet and blue with the heat that it has seen.
    float heat = (wide - 0.5) * 3.2;
    vec3 tint = heat < 0.5 ? mix(vec3(0.66, 0.53, 0.33), vec3(0.47, 0.33, 0.39), heat * 2.0) : mix(vec3(0.47, 0.33, 0.39), vec3(0.34, 0.41, 0.53), heat * 2.0 - 1.0);
    vec3 color = mix(scale, rustOf(own, small * 0.2 + 0.1), rusty * 0.92);
    color = mix(color, tint, smoothstep(0.0, 0.3, heat) * smoothstep(1.45, 0.95, heat) * (1.0 - rusty) * 0.42) * (0.74 + light * 0.7);
    return mix(color, vec3(0.098, 0.084, 0.09), smoothstep(0.12, 0.95, black * 1.35 + 0.1 - mid * 0.34 - small * 0.2) * 0.9);
}
${SOAKING}
Weathered weather(int index, vec4 more, vec3 color, int kind, int fabric, float order, float open, vec3 normal, vec3 own, float height, float rise, vec4 wear, vec4 cover, bool hasPower, float fine) {
    float glow = more.r, gloss = more.g, bare = 1.0;
    order = order > 0.0 ? clamp(order - fine * 26.0, 0.1, 15.0) : 0.0;
    if (index >= 240 && index < 248 && !hasPower) {
        color *= vec3(0.22, 0.24, 0.32);
        glow = 0.0;
    }
    float bright = dot(color, vec3(0.3, 0.59, 0.11));
    float stage = order > 0.0 ? (order - 15.0 * (1.0 - wear.x * 0.72)) / 15.0 : -1.0;
    if (stage > 0.0 && kind > 0 && kind < 4) {
        // A thin film at first that grows denser, without a border between fresh and old.
        float film = smoothstep(0.0, 0.05, stage) * 0.5 + smoothstep(0.05, 0.13, stage) * 0.5, deep = smoothstep(0.12, 0.3, stage);
        vec3 old = rustOf(own, stage) * (0.76 + bright * 0.5);
        if (kind == 2) {
            float moss = deep * smoothstep(66.0, 38.0, height) * smoothstep(0.98, 0.88, open);
            old = mix(color * mix(vec3(0.86, 0.84, 0.82), vec3(0.72, 0.70, 0.69), deep), mix(color, toneOf(${RAMP_START.leaf}, 2.0 + bright * 2.4), 0.5), moss);
        }
        else if (kind == 3) {
            old = mix(color, vec3(bright * 0.82), 0.55) * (0.94 - 0.14 * deep);
        }
        else {
            gloss *= 1.0 - film;
        }
        color = mix(color, old, film);
    }
    if (kind == 5) {
        color = oldBronze(color, bright, fabric == ${SURFACE_NUMBER.cast}, wear.x, order, open, normal, own, gloss);
    }
    // Much soot on metal means that it has burnt.
    float seared = kind == 6 ? 1.0 : kind == 1 || kind == 5 ? smoothstep(0.5, 0.85, wear.y) : 0.0;
    if (seared > 0.0) {
        color = mix(color, kind == 6 ? burntSteel(own, 0.35 + step(12.5, order) * 0.2, order, clamp((0.31 - bright) * 4.5, 0.0, 1.0), wear.x)
            : burntSteel(own, bright, order, 0.45, wear.x), seared);
        gloss *= 1.0 - seared;
    }
    if (wear.y > 0.0) {
        // Drifts of smoke: thick here, thin there, nowhere with an edge.
        float soot = wear.y * 1.3 - lumps(own / 26.0) * 0.42 - lumps(own / 8.0 + 17.0) * 0.2 - (15.0 - order) / 15.0 * 0.25;
        color = mix(color, vec3(0.115, 0.098, 0.12), (0.88 - 0.6 * seared) * smoothstep(0.0, 0.85, soot));
        gloss *= 1.0 - 0.7 * smoothstep(0.1, 0.5, soot);
        // Embers go out below the ashes, one after the other.
        glow *= index >= 248 && index < 251 ? (soot > 0.55 ? 0.0 : soot > 0.25 ? 0.6 : 1.0) : 1.0;
    }
    if (wear.z > 0.0) {
        fabric = soil(color, gloss, glow, wear.z, cover.z, bright, height, order, own, fabric);
    }
    if (cover.w > 0.0) {
        float dusty = cover.w * (0.3 + 0.7 * open) * (0.4 + 0.6 * clamp(normal.y * 1.6, 0.0, 1.0)) * 1.35 - lumps(own / 7.0) * 0.36 - lumps(own / 30.0) * 0.24;
        // A film first and a coat later. Below it one can still tell whose it is.
        float film = smoothstep(0.0, 0.07, dusty), coat = smoothstep(0.3, 0.4, dusty) * (index >= 16 && index < 32 ? 0.21 : 0.37);
        color = mix(color, toneOf(${RAMP_START.sand}, 3.4 + bright * 2.4), film * 0.45 + coat);
        gloss *= 1.0 - 0.7 * film;
    }
    float side = 0.45 + 0.55 * step(9.0, order), running = 0.0;
    if (normal.y < 0.5 && cover.z > 0.0 && uClimate.z > 0.0) {
        // Wind drives the rain against what faces it, there it runs down in streaks, and the lee stays nearly dry.
        float driven = smoothstep(0.55, 0.92, uWind.z) * min(1.0, uClimate.z * 2.0), facing = -dot(normal.xz, uWind.xy);
        side = mix(side, smoothstep(-0.35, 0.45, facing), driven);
        running = driven * smoothstep(0.1, 0.7, facing) * smoothstep(7.0, 3.0, uPixel3.x)
            * smoothstep(0.5, 0.75, lumps(vec3(own.x / 8.0, own.y / 60.0 + uTime * 1.5, own.z / 8.0)) * 0.7 + lumps(vec3(own.x / 5.0, own.y / 34.0 + uTime * 2.3, own.z / 5.0) + 7.0) * 0.3);
    }
    float wet = cover.z * smoothstep(0.1, 0.5, open) * (normal.y > 0.5 ? 1.0 : side);
    if (wet > 0.0) {
        soak(color, gloss, wet, kind, fabric, normal, own, glow);
        color = mix(color, color * 1.2 + vec3(0.035, 0.04, 0.045), running * wet);
        gloss = max(gloss, 0.9 * running * wet);
    }
    if (cover.y > 0.0) {
        // Clear ice: smooth everywhere, white where it is thick at edges and corners.
        float glaze = cover.y * (0.45 + 0.55 * open), rim = smoothstep(8.5, 10.5, order) * smoothstep(0.0, 0.3, glaze - lumps(own / 7.0 + 3.0) * 0.8);
        color = mix(color, vec3(0.80, 0.89, 0.97), (0.1 + 0.42 * rim) * glaze * (1.0 - glow));
        gloss = max(gloss, 0.95 * glaze);
    }
    // Wool and fur hold it on slopes where it slides off paint: shoulders and backs are round.
    bool isRough = fabric == ${SURFACE_NUMBER.cloth} || fabric == ${SURFACE_NUMBER.fur} || fabric == ${SURFACE_NUMBER.canvas};
    float up = clamp((normal.y - 0.2) * 1.55, 0.0, 1.0), lying = cover.x * (0.25 + 0.75 * open), steep = (1.0 - up) * (isRough ? 0.5 : 0.9);
    // Below this height it piles up against everything.
    float drift = cover.x * 30.0;
    if (more.a > 0.5 && cover.x > 0.0 && (lying > 0.04 + steep || rise < drift * 1.35)) {
        float rough = lumps(own / 44.0) * 0.6 + lumps(own / 12.0 + 31.0) * 0.4;
        // Single flecks at first that grow together. Slopes hold less, and walls only what the wind drives against them.
        float thick = max(lying - 0.04 - rough * 0.62 - (15.0 - order) * 0.008 - steep, (drift * (0.35 + rough) - rise) * 0.05);
        if (thick > 0.0) {
            float full = min(1.0, thick * 7.0);
            vec3 white = toneOf(${RAMP_START.snow}, 4.4 + 1.6 * full + 0.8 * step(0.9, normal.y) + (lumps(own / 6.0 + 5.0) - 0.5) * 0.9);
            color = full < 0.3 ? mix(color, white, 0.55) : white;
            gloss = 0.0;
            glow = 0.0;
            bare = full < 0.3 ? 0.6 : 0.0;
        }
    }
    return Weathered(color, gloss, glow, bare);
}
`;
