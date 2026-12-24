import { Surface } from "../../core/GroundModel";
import { PAGE_TILES } from "../TerrainPage";
import { Tone } from "../terrainTones";
import { PACKED_SCALE, WAVE_SCALE, WAVE_ZERO } from "./PitLayer";
import { Layer, MAX_DEPTH, STRATA } from "./strata";
/** Rise of the sun per unit of `LIGHT.xz`. */
const SUN_RISE = "0.5";
/** The table of strata as code, so that the picture shows what the match of earth and water works with. */
function layerCode(): string {
    return Object.entries(STRATA).map(([surface, strata]) => {
        const layers = strata.map(([layer, until]) => (until === Infinity ? `${layer}` : `depth < ${until.toFixed(1)} ? ${layer} : `)).join("");
        return `    if (surface == ${surface}) return ${layers};`;
    }).join("\n");
}
/**
 * What is known about a place that has been dug, and what looks the same in every view.
 * Uses `enter`, `locate`, `page`, `slot`, `hash`, `uNoise`, `uPages` and `uTime` of the caller. `at` is a place in pixels of the painting.
 */
export const PIT_FACTS = `
uniform highp sampler2DArray uPits;
const vec4 UNTOUCHED_PIT = vec4(0.0, 0.0, 0.0, ${WAVE_ZERO}.0 / 255.0);
/** Loose earth, its origin, damp and fresh, waves or tracks. */
vec4 pit(vec2 p) {
    enter(p);
    return slot < 0.5 ? UNTOUCHED_PIT : textureLod(uPits, locate(p), 0.0);
}
int layerOf(int surface, float depth) {
${layerCode()}
    return ${Layer.Bedrock};
}
/** Stones, lit from the upper left: 0 between them, otherwise how much lighter or darker than the earth. */
float stones(vec2 at, vec2 size, float chance, int seed) {
    // Columns are shifted against each other, and rows as well, so that no pattern shows.
    at.y += floor(hash(ivec3(floor(at.x / (size.x * 5.0)), 77, seed)) * size.y);
    at.x += floor(hash(ivec3(floor(at.y / size.y), 78, seed)) * size.x);
    ivec3 place = ivec3(floor(at / size), seed);
    if (hash(place) > chance) {
        return 0.0;
    }
    vec2 radius = size * vec2(0.24 + 0.3 * hash(place + 7), 0.26 + 0.26 * hash(place + 13));
    vec2 way = (mod(at, size) + 0.5 - size * 0.5 - (size - 2.0 * radius) * (vec2(hash(place + 29), hash(place + 41)) - 0.5)) / radius;
    float edge = dot(way, way);
    if (edge > 1.0) {
        return edge < 2.2 && way.y < -0.5 ? -0.8 : 0.0;
    }
    return 0.4 + 1.4 * step(0.35, way.y - way.x * 0.7) - 1.0 * step(way.y - way.x * 0.7, -0.55);
}
/** Plates of about one unit: distance to the gap between them, distance from the middle downwards, and a number for each. */
vec3 plates(vec2 at) {
    float first = 9.0;
    float second = 9.0;
    vec3 plate = vec3(0.0);
    for (int i = 0; i < 9; i++) {
        ivec3 cell = ivec3(ivec2(floor(at)) + ivec2(i % 3, i / 3) - 1, 61);
        vec2 way = at - vec2(cell.xy) - 0.15 - 0.7 * vec2(hash(cell), hash(cell + 1));
        float far = length(way);
        second = min(second, max(first, far));
        if (far < first) {
            first = far;
            plate = vec3(0.0, way.y, hash(cell + 2));
        }
    }
    plate.x = second - first;
    return plate;
}
/** Tone of a pipe where the hole below a road has cut it or laid it bare, 0 next to it. They run along both axes of the map. */
float pipes(vec2 p, float depth) {
    for (int axis = 0; axis < 2; axis++) {
        int line = int(floor(p[axis] / 512.0));
        float away = p[axis] - (float(line) + 0.2 + 0.6 * hash(ivec3(line, axis, 51))) * 512.0;
        float way = length(vec2(away, depth - 46.0 - 12.0 * hash(ivec3(line, axis, 52))));
        if (way < 14.0 && hash(ivec3(line, axis, 53)) < 0.6) {
            return way < 7.5 ? 0.4 : 5.2 + step(away, -5.0) * 1.2;
        }
    }
    return 0.0;
}
/** Ice on a pool. A hit breaks it into floes with dark water between them, which then freeze together again. */
float drawIce(vec2 p, vec2 at, vec4 dug, inout int row) {
    float crack = abs(textureLod(uNoise, p / 1500.0, 0.0).g - 0.5);
    float tone = 3.4 + (textureLod(uNoise, p / 4096.0, 0.0).b - 0.5) * 3.0 + (crack < 0.012 ? 2.5 : 0.0);
    float broken = dug.b * 2.0 - 1.0;
    if (broken <= 0.0) {
        return tone;
    }
    vec3 floe = plates(at / vec2(10.0, 6.0));
    if (floe.z < broken * 0.75 || floe.x < 0.4 * sqrt(broken)) {
        row = row == ${Tone.IceRed} ? ${Tone.WaterMurky} : ${Tone.Pond};
        return 1.7;
    }
    return tone + (floe.y * 3.0 + (floe.z - 0.5) * 1.5) * min(1.0, broken * 4.0);
}
/** Whether the grass shows between crumbs and thin patches of earth that were thrown far. */
bool isScattered(vec2 at, vec4 dug, float soil) {
    float lies = dug.r * 16.0 + soil * 1.5;
    float gap = textureLod(uNoise, (at + 0.5) * vec2(1.0, 1.9) / 460.0, 0.0).g;
    return gap > lies * 0.2 - 0.35 && stones(at, vec2(4.0, 3.0), clamp(lies * 0.3 - 0.1, 0.0, 0.8), 19) < 0.1;
}
/** Near a coast the sea fills the hollows: such a pool has its colour and does not freeze. */
bool isSeaWater(vec2 p) {
    enter(p);
    vec2 drift = vec2(textureLod(uNoise, p / 1330.0, 0.0).g, textureLod(uNoise, p.yx / 1330.0, 0.0).g) - 0.5;
    ivec2 tile = ivec2(clamp(floor((p + drift * 240.0) / 256.0) - page * ${PAGE_TILES}.0, 0.0, ${PAGE_TILES - 1}.0));
    ivec2 bits = ivec2(texelFetch(uPages, ivec2(page.x * 2.0 + 1.0, page.y), 0).ba * 255.0 + 0.5);
    return (((bits.x | (bits.y << 8)) >> (tile.x + tile.y * ${PAGE_TILES})) & 1) == 1;
}
`;
/**
 * How dug ground looks in the classic view: layers in the walls, loose earth, pools that mirror their banks.
 * Uses `ground`, `heightOf`, `kindAt`, `LIGHT` of the terrain shader.
 */
export const PIT_SHADER = `
${PIT_FACTS}
/** Splinters that still glow after a hit. What little is left at the end is only silt that has fallen dry. */
vec3 embers(vec2 at, vec4 dug, float water) {
    float heat = dug.b * 2.67 - 1.67;
    if (heat <= 0.05 || water > 0.3) {
        return vec3(0.0);
    }
    float spark = hash(ivec3(at, 21));
    float flicker = 0.75 + 0.25 * sin(uTime * (5.0 + spark * 300.0) + spark * 900.0);
    float glow = heat * flicker;
    return spark < 0.975 ? vec3(0.0) : mix(vec3(0.5, 0.05, 0.0), vec3(1.0, 0.62, 0.2), clamp(glow * 1.4 - 0.3, 0.0, 1.0)) * smoothstep(0.05, 0.3, glow);
}
/** Blocks of rock with dark joints between them. */
float blocks(vec2 at) {
    float row = floor(at.y / 6.0);
    at.x += floor(hash(ivec3(row, 3, 9)) * 11.0);
    vec2 size = vec2(11.0, 6.0);
    ivec3 place = ivec3(floor(at / size), 5);
    vec2 inside = mod(at, size);
    float cut = floor(hash(place) * 5.0) + 3.0;
    if (inside.y < 1.0 || inside.x < 1.0 || abs(inside.x - cut) < 0.5) {
        return -1.5;
    }
    return (hash(place + int(step(cut, inside.x)) * 17) - 0.5) * 1.8 + step(4.5, inside.y) * 1.1;
}
/**
 * The colour of dug earth: row of the tone table, tone as result.
 * @param at Pixel of the screen, counted from the origin of the map @param dug What pit() says about p
 * @param light Sun on it, 1 = flat ground @param steep Rise of the ground
 */
float drawEarth(vec2 p, vec2 at, vec4 dug, int surface, float relief, float light, float steep, float wet, out int row) {
    float broad = textureLod(uNoise, p / 900.0, 0.0).g;
    float fine = textureLod(uNoise, (at + 0.5) * vec2(1.0, 1.7) / 640.0, 0.0).g;
    float loose = dug.r * 16.0;
    float depth = max(0.0, -relief);
    // Different kinds of ground reach into each other below the surface, and are thrown over each other.
    int other = kindAt(p + (broad - 0.5) * vec2(170.0, -130.0));
    surface = (depth < 8.0 && loose < 2.0) || other == ${Surface.Rock} || other == ${Surface.Water} ? surface : other;
    // Uneven borders between the layers.
    float level = depth + (broad - 0.5) * 8.0 + (hash(ivec3(at.x, 1, 2)) - 0.5) * 3.0;
    float crumbs = textureLod(uNoise, (at + 0.5) * vec2(1.0, 1.8) / 250.0, 0.0).g;
    float detail = floor(fine * 3.0) * 0.4 + floor(crumbs * 3.0) * 0.45 - 0.85;
    int layer;
    bool heap = loose > 2.0 + 3.0 * fine || (relief > -2.0 && loose > 0.2);
    if (heap) {
        // Lumps of deeper earth lie in the soil of the surface, which is lighter in some places.
        float origin = dug.g * ${MAX_DEPTH}.0;
        float lump = stones(at, vec2(7.0, 5.0), 0.26, 11);
        layer = layerOf(surface, origin * (lump > -0.7 && lump != 0.0 ? 0.35 + 0.75 * fine : 0.12 + 0.42 * step(0.56, broad * 0.6 + crumbs * 0.4)));
        float pebble = lump == 0.0 ? stones(at + vec2(1.0, 2.0), vec2(4.0, 3.0), 0.26, 12) : 0.0;
        detail += lump * 0.75 + pebble * 0.5;
    }
    else {
        layer = layerOf(surface, level);
        // A dark line where one layer rests on the next.
        detail -= layerOf(surface, max(0.0, level - 6.0)) == layer ? 0.0 : 0.9;
        if (layer == ${Layer.Turf}) {
            // Tufts hang over the edge, between them is the dark soil below.
            float tuft = hash(ivec3(at.x * 0.5, 1, 31));
            detail = tuft * 1.6 - 0.6;
            layer = tuft < 0.45 ? ${Layer.Topsoil} : layer;
        }
        else if (layer == ${Layer.Topsoil}) {
            detail += stones(at, vec2(6.0, 4.0), 0.16, 1) + stones(at + 2.0, vec2(3.0, 3.0), 0.12, 2) * 0.7;
            // Roots hang out of the wall.
            float root = hash(ivec3(at.x, 8, 8));
            detail += root < 0.13 && depth < 12.0 + root * 150.0 && steep > 0.5 ? 1.7 : 0.0;
        }
        else if (layer == ${Layer.Clay} || layer == ${Layer.FrozenEarth} || layer == ${Layer.FrozenClay}) {
            // Bands along the wall and cracks down it.
            detail += step(0.62, textureLod(uNoise, vec2(at.x * 0.13, level * 0.42 + 9.0) / 256.0, 0.0).g) * 0.7;
            detail -= step(hash(ivec3(at.x, floor(at.y / 7.0), 4)), 0.07) * 1.4;
            detail += stones(at, vec2(8.0, 5.0), 0.1, 3);
        }
        else if (layer == ${Layer.Gravel}) {
            detail += stones(at, vec2(4.0, 3.0), 0.82, 4);
        }
        else if (layer == ${Layer.Hardcore}) {
            detail += stones(at, vec2(3.0, 3.0), 0.85, 5);
        }
        else if (layer == ${Layer.Bedrock}) {
            detail = blocks(at);
        }
        else if (layer == ${Layer.Sand} || layer == ${Layer.WetSand}) {
            detail += step(0.58, textureLod(uNoise, vec2(at.x * 0.09, level * 0.7 + 31.0) / 256.0, 0.0).g) * 0.7;
        }
    }
    if (heap || steep < 0.5) {
        // The edge of turf and asphalt is only seen in a steep wall.
        layer = layer == ${Layer.Turf} ? ${Layer.Topsoil} : layer == ${Layer.Asphalt} ? ${Layer.Hardcore} : layer;
    }
    if (uParched > 0.05 && depth > 14.0 && steep < 0.45) {
        // In great heat the mud at the bottom cracks into plates with raised edges.
        vec3 plate = plates(at / vec2(9.0, 5.0));
        float dry = uParched * (1.0 - min(1.0, dug.b * 2.0));
        detail = plate.x < 0.22 * sqrt(dry) ? -2.4 : detail * 0.6 + dry * ((plate.z - 0.5) * 1.4 + (plate.x < 0.36 ? 1.0 : 0.0));
    }
    float pipe = surface == ${Surface.Hard} && !heap ? pipes(p, depth) : 0.0;
    if (pipe > 0.0) {
        layer = ${Layer.Bedrock};
        detail = pipe - 4.0;
    }
    // Tracks press the lumps flat. Smooth earth catches the light, the edges beside it are dark.
    float packed = max(0.0, dug.a * 255.0 - ${WAVE_ZERO}.0) / ${PACKED_SCALE}.0;
    float smoothed = 0.85 * smoothstep(0.12, 0.7, packed);
    detail = mix(detail, 3.8, smoothed) - 1.8 * smoothstep(0.0, 0.12, packed) * (1.0 - smoothed);
    row = ${Tone.Layers} + layer;
    // Light of the sky, less of it further down, and of the sun.
    float bright = log2(0.4 / (1.0 + depth * 0.0055) + 0.6 * light);
    float tone = 4.4 + bright * (bright > 0.0 ? 3.6 : 1.7) + detail * 0.9;
    // The rim has dried, the bottom has not.
    tone += depth > 0.0 ? min(1.0, depth / 20.0) * (smoothstep(0.35, 0.85, steep) - 1.0) * 1.3 : 0.5;
    tone = layer == ${Layer.Turf} ? min(tone, 4.4) : tone;
    // Damp earth is darker, rain runs down the walls in little streams.
    tone -= max(min(1.0, dug.b * 2.0), wet) * (relief < 0.0 ? 0.9 : 0.5);
    if (uWeather.w > 0.05 && steep > 0.45) {
        float lane = hash(ivec3(at.x, floor(at.y / 23.0), 6));
        tone += lane < 0.16 * uWeather.w && fract(at.y * 0.11 + uTime * (1.2 + lane * 4.0) + lane * 9.0) < 0.3 ? 2.0 : 0.0;
    }
    return tone;
}
#if STEPS > 0
/** Dark where the near bank begins to hide the pit behind it, light on the crest of that bank. */
float edgeOf(vec2 place, float height) {
    float front = heightOf(ground(place));
    if (height < front - 14.0) {
        return -1.7 * smoothstep(12.0, 5.0, -front);
    }
    return front > -4.0 && heightOf(ground(place - 13.0)) < front - 9.0 ? 0.9 : 0.0;
}
/** Share of the sun that the edge of the crater takes away. */
float shadowAt(vec2 p, float here) {
    float shade = 0.0;
    float way = 20.0;
    for (int i = 0; i < 6; i++) {
        float over = heightOf(ground(p + LIGHT.xz * way)) - here - way * ${SUN_RISE};
        shade = max(shade, clamp(over / (3.0 + way * 0.12), 0.0, 1.0));
        way *= 1.75;
    }
    return shade;
}
/** Tone of a pool: it mirrors the bank behind it and the sky, waves turn towards either. */
float drawPool(vec2 p, vec2 at, float level) {
    float wave = (pit(p + 10.0).a - pit(p - 10.0).a) * ${(255 / WAVE_SCALE).toFixed(1)};
    // Wind moves the edge of the mirror picture.
    float sway = floor(textureLod(uNoise, (p + uTime * vec2(9.0, -5.0)) / 2600.0, 0.0).g * 4.0) - 1.5;
    vec2 seen = p + wave * 3.0 + sway * 4.0;
    float way = 12.0;
    float bank = 0.0;
    for (int i = 0; i < 6 && bank == 0.0; i++) {
        bank = step(way * 0.42, heightOf(ground(seen - way)) - level);
        way *= 1.6;
    }
    // Short level lights that the wind draws out, in groups.
    float dash = textureLod(uNoise, vec2(at.x / 1.9 + uTime * (mod(at.y, 2.0) * 1.4 - 0.6), at.y * 37.0 + 0.5) / 256.0, 0.0).g;
    dash -= 0.09 * textureLod(uNoise, (at * vec2(1.0, 2.0) + uTime * 2.0) / 300.0, 0.0).g;
    float tone;
    if (bank > 0.0) {
        // The wall stands on its head in it.
        tone = 1.9 + step(0.55, hash(ivec3(floor(at.x / 3.0), 2, 41))) * 0.8 + step(0.88, dash) * 1.4;
    }
    else {
        // Dark where it is deep, lighter towards the shore.
        tone = 4.1 - 1.3 * clamp((level - heightOf(ground(p + 50.0))) / 40.0, 0.0, 1.0);
        tone += dash > 0.93 ? 2.7 : dash > 0.84 ? 1.0 : dash < 0.13 ? -0.7 : 0.0;
    }
    tone += clamp(wave * 0.8, -1.6, 2.6);
    // A dark line where it touches the far bank, a light one at the near bank.
    tone -= ground(p - 12.0).g < 0.004 ? 1.0 : 0.0;
    return tone + (ground(p + 12.0).g < 0.004 ? 1.3 : 0.0);
}
#endif
`;
