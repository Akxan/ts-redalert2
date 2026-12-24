import { Surface } from '@/engine/vfx/core/GroundModel';
import { LAND_KINDS } from '@/engine/vfx/terrain/paint/landKinds';
import { LAND_PAINTER } from '@/engine/vfx/terrain/paint/landPainter';
import { Part } from './cliffMesh';
import { BLOCK, JOINT_LEAN, LAYER_ROW, LAYER_STEP } from './rockNoise';
/** Rock and what lies at its foot takes light like a body, not like the painted ground. The number keeps it apart from the things in front of it. */
const ROCK_ID = 255;
export const CLIFF_VERTEX_SHADER = `
in vec3 position;
in vec3 normal;
in vec4 aSeed;
in vec4 aWhere;
in vec2 aTile;
out vec3 vPoint;
out vec3 vNormal;
/** Where noise is read on the map, then world units along the rock and up its surface. */
out vec4 vSeed;
/** Layer from the top, world units above the foot and below the edge. */
out vec3 vWhere;
flat out ivec3 vPart;
flat out ivec2 vTile;
void main() {
    vPoint = position;
    vNormal = normal;
    vSeed = aSeed;
    vWhere = aWhere.xyz;
    int code = int(aWhere.w + 0.5);
    vPart = ivec3(code & 7, (code >> 3) & 7, code >> 6);
    vTile = ivec2(aTile + 0.5);
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
/** Rock with everything that lies on it, hangs over it and has come down from it. Expects DETAIL: 0 plain, 1 with fine cracks. */
export const CLIFF_FRAGMENT_SHADER = `
#define GRADUAL
#define FINE_MEADOW
#ifndef MEADOW_HEIGHT
#define MEADOW_HEIGHT 1.0
#endif
in vec3 vPoint;
in vec3 vNormal;
in vec4 vSeed;
in vec3 vWhere;
flat in ivec3 vPart;
flat in ivec2 vTile;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
${LAND_KINDS}
${LAND_PAINTER}
struct Cell {
    /** Random numbers of its own. */
    vec4 own;
    /** World units to its border, and the direction to there on the map. */
    float gap;
    vec2 way;
    /** Way to its middle in world units. */
    vec2 middle;
};
/** Cells of uneven form on a plane, e.g. the blocks of a layer or the stones of a heap. */
Cell cellAt(vec2 p, float size, ivec2 shift) {
    p /= size;
    ivec2 cell = ivec2(floor(p));
    vec2 inside = p - vec2(cell);
    Cell found;
    float least = 9.0;
    vec2 middle;
    ivec2 at;
    for (int i = 0; i < 9; i++) {
        ivec2 next = ivec2(i % 3 - 1, i / 3 - 1);
        vec4 own = dice(cell + next + shift);
        vec2 way = vec2(next) + 0.15 + 0.7 * own.xy - inside;
        if (dot(way, way) < least) {
            least = dot(way, way);
            middle = way;
            at = next;
            found.own = own;
        }
    }
    found.gap = 9.0;
    for (int i = 0; i < 9; i++) {
        ivec2 next = at + ivec2(i % 3 - 1, i / 3 - 1);
        if (i != 4) {
            vec2 way = vec2(next) + 0.15 + 0.7 * dice(cell + next + shift).xy - inside, between = normalize(way - middle);
            float gap = dot(0.5 * (way + middle), between);
            if (gap < found.gap) {
                found.gap = gap;
                found.way = between;
            }
        }
    }
    found.gap *= size;
    found.middle = middle * size;
    return found;
}
/** The block of a layer, as the mesh has it. */
Cell blockOf(vec2 seed, float y, int layer, vec4 bed) {
    return cellAt(seed + (bed.y - 0.5) * ${JOINT_LEAN.toFixed(3)} * y, ${BLOCK[0].toFixed(1)} + ${BLOCK[1].toFixed(1)} * bed.x * bed.x, layer * ivec2(${LAYER_STEP.join(', ')}));
}
/**
 * Noise on the face of the rock: its value, and how it rises in the world per texel. It is read along the rock and up
 * its surface, so that it runs on around corners and over ledges.
 */
vec4 roughOn(vec2 p, vec3 along, vec3 upwards, float size) {
    const vec2 NEXT = vec2(1.0 / 256.0, 0.0);
    p /= size;
    float here = textureLod(uNoise, p, 0.0).g;
    return vec4(here, (textureLod(uNoise, p + NEXT, 0.0).g - here) * along + (textureLod(uNoise, p + NEXT.yx, 0.0).g - here) * upwards);
}
/** The same on all sides of a body that lies around. */
vec4 roughAt(vec3 p, vec3 n, float size) {
    vec3 share = pow(abs(n), vec3(5.0));
    share /= share.x + share.y + share.z;
    vec4 sum = vec4(0.0);
    const vec2 NEXT = vec2(1.0 / 256.0, 0.0);
    if (share.y > 0.04) {
        vec2 at = p.xz / size;
        float here = textureLod(uNoise, at, 0.0).g;
        sum += share.y * vec4(here, textureLod(uNoise, at + NEXT, 0.0).g - here, 0.0, textureLod(uNoise, at + NEXT.yx, 0.0).g - here);
    }
    if (share.x > 0.04) {
        vec2 at = p.zy / size + 0.37;
        float here = textureLod(uNoise, at, 0.0).g;
        sum += share.x * vec4(here, 0.0, textureLod(uNoise, at + NEXT.yx, 0.0).g - here, textureLod(uNoise, at + NEXT, 0.0).g - here);
    }
    if (share.z > 0.04) {
        vec2 at = p.xy / size + 0.71;
        float here = textureLod(uNoise, at, 0.0).g;
        sum += share.z * vec4(here, textureLod(uNoise, at + NEXT, 0.0).g - here, textureLod(uNoise, at + NEXT.yx, 0.0).g - here, 0.0);
    }
    return sum;
}
/**
 * Blades that stand on the edge or on a ledge and those that hang over it, see the strips of the mesh.
 * @param way World units along the strip
 */
bool paintBlades(float way, float up, float size, bool isEdge, int kind, out vec3 color) {
    if (size <= 0.02) {
        return false;
    }
    bool isMeadow = kind == ${Surface.Grass};
    Meadow m = meadowAt(vPoint.xz, 0.0, 0.0);
    m.dry = isMeadow ? m.dry : max(m.dry, 0.7);
    float clump = textureLod(uNoise, vec2(way / 520.0, 0.3), 0.0).g, sway = sin(uTime * 2.1 + way * 0.021) * (0.6 + 3.0 * uWind.z);
    // On the ledges it grows in tufts, elsewhere only where there is earth enough.
    float dense = (isEdge ? 1.15 : 2.6 * (clump - 0.42)) * (isMeadow ? 1.0 : 0.3 * clump);
    for (int row = 0; row < 3; row++) {
        float cell = floor(way / 3.7 + float(row) * 0.4);
        for (int i = -2; i <= 2; i++) {
            vec4 own = dice(ivec2(int(cell) + i, 700 + row));
            bool hangs = row < 1 ? own.w > 0.25 : own.w > 0.85;
            float tall = (hangs ? -(5.0 + 20.0 * own.x * own.x) : 8.0 + 21.0 * own.x * own.x * (0.45 + 0.55 * clump)) * size;
            float part = up / tall;
            if (part < 0.0 || part > 1.0 || fract(own.w * 7.0) > dense) {
                continue;
            }
            float root = (cell + float(i) - float(row) * 0.4 + 0.2 + 0.6 * own.y) * 3.7;
            float off = way - root - ((own.z - 0.5) * 13.0 + sway) * part * part * size;
            if (abs(off) < max(0.6 * uPixel3.x, 1.1 * (1.0 - 0.85 * part * part))) {
                color = grassColor(m, max(m.tone - 0.6, 0.6) + (hangs ? 0.7 - 1.7 * part : 1.9 * part) + (own.y - 0.5) * 1.2, own.z);
                color = landSnow > 0.0 ? snowOnGrass(color, hangs ? 0.2 : part, own) : color;
                return true;
            }
        }
    }
    return false;
}
void main() {
    int part = vPart.x, top = vPart.y, foot = vPart.z;
    float share = vWhere.x;
#ifdef SHADOW
    if (part == ${Part.Blades}) {
        // Single blades are too thin to throw a shadow, tufts of them do.
        float tuft = textureLod(uNoise, vec2(vSeed.x / 340.0, 0.3), 0.0).g;
        if (share > (46.0 * tuft - 8.0) * vWhere.y || share < -6.0) {
            discard;
        }
    }
#endif
    Cell stone;
    bool isBig = false;
    if (part == ${Part.Scree}) {
        // Broken stones of two sizes. The heap ends in groups of small ones and in a few big ones.
        stone = cellAt(vPoint.xz, 27.0, ivec2(0));
        stone.gap -= 1.5 + 6.0 * stone.own.x;
        isBig = stone.own.w > 0.42 && stone.gap > 0.0;
        if (!isBig) {
            stone = cellAt(vPoint.xz + 700.0, 9.5, ivec2(91, 17));
        }
        float kept = 1.4 - 1.45 * smoothstep(0.35, 1.0, share), group = textureLod(uNoise, (vPoint.xz + stone.middle) / 900.0, 0.0).g;
        if ((isBig ? stone.own.z - 0.12 : 0.2 * stone.own.z + 0.8 * smoothstep(0.25, 0.75, group)) > kept) {
            discard;
        }
    }
#ifndef SHADOW
    landPlain = true;
    landSnow = uClimate.x;
    vec3 body = normalize(vNormal), normal = body, color;
    float above = vWhere.y, below = vWhere.z, wet = uClimate.y, gloss = 0.0;
    vec3 light = mix(texelFetch(uTiles, tileAt(vSeed.xy), 0).rgb, texelFetch(uTiles, vTile, 0).rgb, clamp(above / max(1.0, above + below), 0.0, 1.0)) * 1.99;
    survey(vPoint.xz);
    if (part == ${Part.Blades}) {
        if (!paintBlades(vSeed.x, share, vWhere.y, vSeed.y > 0.5, top, color)) {
            discard;
        }
        writeSurface(color * texelFetch(uTiles, vTile, 0).rgb * 1.99, vec3(0.0, 1.0, 0.0), 0.0, 0.0, 0);
        return;
    }
    bool isWinter = top == ${Surface.Snow}, isGreen = top == ${Surface.Grass} || top == ${Surface.Soil}, isWall = part == ${Part.Rock};
#ifdef WINTER
    // Nothing green is left there, and the snow lies on all rocks.
    isGreen = false;
    isWinter = true;
#endif
    vec4 broad, fine, grain = vec4(0.5, 0.0, 0.0, 0.0);
    if (part <= ${Part.Edge}) {
        // Seen from outside the rock runs to the right.
        vec3 along = normalize(vec3(body.z, 0.0, -body.x) + 0.0001), upwards = cross(body, along);
        broad = roughOn(vSeed.zw, along, upwards, 2100.0);
        fine = roughOn(vSeed.zw + 300.0, along, upwards, 620.0);
#if DETAIL > 0
        grain = roughOn(vSeed.zw, along, upwards, 210.0);
#endif
    }
    else {
        broad = roughAt(vPoint, body, 2100.0);
        fine = roughAt(vPoint, body, 620.0);
#if DETAIL > 0
        grain = roughAt(vPoint, body, 210.0);
#endif
    }
    float tone = 3.5 + (broad.x - 0.5) * 1.5 + (fine.x - 0.5) * 1.3 + (grain.x - 0.5) * 0.8;
    // How deep a place lies between what is around it: there is less light and more dirt.
    float hidden = 0.0, rust = 0.0;
    vec3 bump = broad.yzw * 2.2 + fine.yzw * 2.4 + grain.yzw * 1.3;
    if (isWall) {
        int layer = int(floor(share));
        float up = 1.0 - fract(share);
        vec4 bed = dice(ivec2(layer, ${LAYER_ROW}));
        Cell block = blockOf(vSeed.xy, vPoint.y, layer, bed);
        // A joint that runs along the wall is not seen in it.
        block.gap /= max(0.15, abs(dot(block.way, normalize(vec2(-body.z, body.x) + 0.0001))));
        tone += (bed.w - 0.5) * 1.3 + (block.own.w - 0.5) * 0.9;
        rust = 0.55 * smoothstep(0.55, 0.9, bed.w) * smoothstep(0.35, 0.7, broad.x) + 0.3 * smoothstep(0.62, 0.8, fine.x);
        // Joints that run up through a layer, open here and closed there, and the seam below it.
        float open = smoothstep(0.3, 0.62, fine.x * 0.6 + broad.x * 0.4);
        float joint = 1.0 - smoothstep(0.4, 1.0 + 2.2 * open, block.gap), seam = (1.0 - smoothstep(0.01, 0.03 + 0.05 * fine.x, up)) * (bed.z > 0.35 ? 1.0 : 0.4);
        hidden = max(max(joint * (0.35 + 0.65 * open), seam), 0.4 * open * (1.0 - smoothstep(0.0, 13.0, block.gap)));
        bump.xz += block.way * (1.0 - smoothstep(0.0, 6.0, block.gap)) * 0.35 * (1.0 - abs(body.y));
        // Fine beds within the layer.
        float thin = fract(vPoint.y / (5.0 + 7.0 * bed.x) + (broad.x + bed.z) * 5.0 + fine.x * 0.9), marked = smoothstep(0.35, 0.65, bed.z + (fine.x - 0.5) * 0.8);
        tone += (smoothstep(0.0, 0.2, thin) - smoothstep(0.7, 1.0, thin) - 0.5) * 0.7 * marked;
        bump.y += (smoothstep(0.75, 1.0, thin) - smoothstep(0.25, 0.0, thin)) * 0.12 * marked;
#if DETAIL > 0
        // Cracks that wander across.
        float crack = 1.0 - smoothstep(0.0, 0.014, abs(fine.x * 0.55 + broad.x * 0.45 - 0.5));
        hidden = max(hidden, 0.75 * crack * (1.0 - body.y));
#endif
        // Where it is worn at its edges, and on the ledges, the stone is lighter.
        tone += 0.7 * smoothstep(0.84, 0.94, up) * (1.0 - joint);
        hidden = max(hidden, 0.7 * (1.0 - smoothstep(4.0, 34.0, below)));
        hidden = max(hidden, 0.45 * (1.0 - smoothstep(0.0, 70.0, above)));
    }
    else if (part == ${Part.Scree}) {
        float round = isBig ? 8.0 : 3.6, edge = 1.0 - smoothstep(0.0, round, stone.gap);
        tone += (stone.own.w - 0.5) * 1.8 + (isBig ? 0.7 : 0.1);
        // Every stone has come to rest its own way.
        bump.xz += (stone.own.xy - 0.5) * (isBig ? 0.6 : 0.8) - stone.way * edge * edge * 0.5;
        hidden = max(0.8 * (1.0 - smoothstep(0.0, isBig ? 2.0 : 1.3, stone.gap)), 0.5 * (1.0 - smoothstep(0.0, 0.35, share)));
        // Snow fills the gaps between small stones.
        hidden *= isBig ? 1.0 : 1.0 - 0.9 * uClimate.x;
        rust = 0.35 * stone.own.z;
    }
    else if (part == ${Part.Boulder}) {
        vec4 own = dice(ivec2(vSeed.xy));
        tone += (own.x - 0.3) * 1.4;
        hidden = 0.75 * (1.0 - smoothstep(-0.2 * share, 0.5 * share, above));
        rust = own.y * 0.3;
    }
    tone -= hidden * 2.7;
    vec3 dry = blend(ROCK, tone);
    if (top == ${Surface.Sand} || foot == ${Surface.Sand}) {
        dry = mix(dry, blend(SAND, tone - 0.5), 0.6);
    }
    else if (isWinter || foot == ${Surface.Snow}) {
        dry *= vec3(0.86, 0.94, 1.06);
    }
    color = mix(dry, blend(EARTH, tone + 0.8), rust * 0.6);
    normal = normalize(body - bump * 1.6);
    if (part == ${Part.Edge}) {
        // Earth under the turf, with the ends of roots.
        float root = smoothstep(0.62, 0.8, textureLod(uNoise, vec2(vSeed.z, vPoint.y * 0.16) / 260.0, 0.0).g);
        float deep = 1.9 + (fine.x - 0.5) * 1.8 + (grain.x - 0.5) - 1.0 * smoothstep(14.0, 4.0, below);
        color = top == ${Surface.Hard} ? blend(PAVING, deep + 0.5) : isWinter ? blend(SNOW, deep + 1.5) : mix(mix(blend(EARTH, deep), blend(MUD, deep + 0.7), 0.6), blend(STRAW, 2.6), 0.5 * root);
    }
    // How well something can lie here: 1 on level ground.
    float lying = normal.y * 0.35 + body.y * 0.65;
    if (isGreen && part != ${Part.Edge}) {
        // Moss in damp places, earth and short grass on the ledges.
        float moss = smoothstep(0.55, 0.72, broad.x * 0.6 + (1.0 - fine.x) * 0.3 + 0.12 * lying + 0.1 * (1.0 - smoothstep(0.0, 150.0, above))) * (isWall ? 0.5 : 0.4);
        color = mix(color, blend(MOSS, tone - 0.9), moss * (1.0 - 0.4 * hidden));
        float grown = smoothstep(0.52, 0.72, lying + (fine.x - 0.5) * 0.5 + (broad.x - 0.5) * 0.7 - (isWall ? 0.0 : 0.3));
        if (grown > 0.0) {
            vec3 green = mix(blend(EARTH, tone - 0.4), blend(MEADOW_SHADE, 1.2 + 3.0 * grain.x + broad.x), smoothstep(0.32, 0.5, broad.x * 0.5 + grain.x * 0.5));
            color = mix(color, green, 0.85 * grown);
        }
    }
    // Rain runs down in streaks.
    float streak = textureLod(uNoise, vec2(vSeed.z, vPoint.y * 0.07) / 330.0, 0.0).g;
    float film = wet * smoothstep(0.1, 0.6, streak + 0.3 + wet * 0.3);
    color *= 1.0 - 0.36 * film;
    gloss = 0.5 * film * (0.4 + 0.6 * grain.x);
    // Snow stays where it can lie.
    float fallen = isWinter ? max(0.75, uClimate.x) : uClimate.x;
    if (fallen > 0.01) {
        float hold = lying + (fine.x - 0.5) * 0.4 + (grain.x - 0.5) * 0.25 + 0.2 * hidden;
        float white = smoothstep(0.86 - 0.46 * fallen, 0.98 - 0.44 * fallen, hold) * smoothstep(0.0, 0.25, fallen);
        color = mix(color, blend(SNOW, 5.6 + (fine.x - 0.5) * 1.6 - hidden), white);
        normal = normalize(mix(normal, normalize(body + vec3(0.0, 0.5, 0.0)), 0.7 * white));
        gloss *= 1.0 - white;
    }
    writeSurface(color * light, normal, gloss, 0.0, ${ROCK_ID});
#endif
}`;
