import { PETAL_SORTS } from "./landTones";
/** GLSL: stones, plants and leaves. Places are in art pixels to the right of and above the foot of a thing. */
export const LAND_THINGS = `
struct Thing {
    vec2 place;
    vec4 chance;
};
/** The only thing that can cover p. Its foot stays in the middle of its cell, so that one look is enough. */
Thing thingAt(vec2 p, float size, float middle, float spread) {
    vec2 c = p - uView * middle * landDepth;
    ivec2 cell;
    cell.y = int(floor(c.y / size));
    float shift = dice(ivec2(cell.y, 977)).x * size;
    cell.x = int(floor((c.x + shift) / size));
    Thing t;
    t.place = toPixels(p - (vec2(cell) + 0.5 + (dice(cell).xy - 0.5) * spread) * size + vec2(shift, 0.0));
    t.chance = dice(cell + 4099);
    return t;
}
/** Colour of leaves and moss, withered in the frost. */
vec3 inkPlant(int ramp, float tone) {
    return landFrost > 0.0 ? mix(ink(ramp, tone), ink(GRASS_DRY, tone - 1.0), 0.85 * landFrost) : ink(ramp, tone);
}
/** A round lump: 0 on its dark side to 1 on its light one, or -1 outside. */
float lump(vec2 q, vec2 middle, vec2 radius) {
    vec2 n = (q - middle) / radius;
    float edge = dot(n, n);
    return edge > 1.0 ? -1.0 : clamp(0.52 + 0.5 * (n.y * 0.8 - n.x * 0.55) - 0.12 * edge, 0.0, 1.0);
}
bool paintStone(vec2 q, vec4 chance, float moss, inout vec3 color) {
    vec2 size = vec2(3.4 + 3.8 * chance.x, 2.8 + 2.2 * chance.y);
    float light = lump(q, vec2(0.0, size.y * 0.75), size);
    float second = lump(q, vec2((chance.z > 0.5 ? 1.0 : -1.0) * size.x * 0.85, size.y * 0.3), size * vec2(0.62, 0.55));
    light = second >= 0.0 && (light < 0.0 || q.y < size.y * 0.5) ? second : light;
    if (light < 0.0 || q.y < -0.5) {
        return false;
    }
    float grain = dice(ivec2(floor(q + 40.0)) + ivec2(chance.xy * 200.0)).x;
    color = grain < moss * (0.35 + 0.65 * smoothstep(0.35, 0.8, light))
        ? inkPlant(MOSS, light * 7.0) : ink(STONE, light * 7.4 + (grain - 0.5) * 1.1);
    return true;
}
bool paintBush(vec2 q, vec4 chance, inout vec3 color) {
    float best = -1.0;
    float near = 0.0;
    for (int i = 0; i < 7; i++) {
        vec4 r = dice(ivec2(chance.xy * 255.0) + ivec2(i * 31, i * 17));
        // From the back to the front.
        float level = 1.0 - float(i) / 6.0;
        vec2 middle = vec2((r.x - 0.5) * (15.0 - 6.0 * level), 2.0 + level * (5.0 + 2.0 * chance.z) + r.y);
        float light = lump(q, middle, vec2(3.4 + 1.6 * r.z, 2.9 + r.w));
        if (light >= 0.0) {
            best = light;
            near = float(i);
        }
    }
    if (best < 0.0 || q.y < 0.0) {
        return false;
    }
    float grain = dice(ivec2(floor(q + 40.0)) + ivec2(chance.zw * 200.0)).y;
    color = inkPlant(LEAF, best * 6.4 + (grain - 0.5) * 2.8 - 0.4 + near * 0.12);
    return true;
}
/** What is left of a bush: some broken sticks. */
bool paintStump(vec2 q, vec4 chance, inout vec3 color) {
    float stick = floor(q.x / 2.2 + 0.5);
    vec4 r = dice(ivec2(int(stick) + 9, int(chance.x * 255.0)));
    // They lean apart.
    float off = q.x - stick * (1.5 + 0.2 * q.y);
    if (abs(stick) > 2.0 || r.w < 0.25 || q.y < 0.0 || q.y > 2.0 + 3.5 * r.x || abs(off) > 0.55) {
        return false;
    }
    color = ink(EARTH, 2.0 + 2.4 * r.y + (off < 0.0 ? 0.8 : 0.0));
    return true;
}
/** Two or three mushrooms, red with white dots or brown. */
bool paintMushrooms(vec2 q, vec4 chance, inout vec3 color) {
    for (int i = 0; i < 3; i++) {
        vec4 r = dice(ivec2(chance.xy * 255.0) + ivec2(i * 29, i * 13));
        ivec2 at = ivec2(floor(q - vec2((r.x - 0.5) * 10.0, r.y * 3.0 - 1.0) + 0.5));
        int high = 2 + int(r.z * 2.9);
        int wide = r.w > 0.4 ? 2 : 1;
        if (at.y == high || at.y == high + 1) {
            int reach = wide - (at.y - high);
            if (abs(at.x) <= reach) {
                int light = at.y > high ? 1 : 0;
                color = chance.z > 0.5 ? (at.x == -1 ? ink(STONE, 7) : light > 0 ? vec3(0.86, 0.34, 0.22) : vec3(0.64, 0.17, 0.15)) : ink(EARTH, 4 + light * 2 - (at.x > 0 ? 1 : 0));
                return true;
            }
        }
        else if (at.x == 0 && at.y >= 0 && at.y < high) {
            color = ink(STONE, at.y == high - 1 ? 4 : 6);
            return true;
        }
    }
    return false;
}
/** A mat of round leaves close to the ground, q from its middle. */
bool paintClover(vec2 p, vec2 q, vec4 chance, inout vec3 color) {
#ifdef FINE_MEADOW
    // From here a leaf is a dot. They stand in bunches, some white heads look out of them.
    ivec2 at = ivec2(floor(mapPixels(p)));
    vec4 bunch = dice((at >> 2) + 60);
    vec4 leaf = dice(at + 5200);
    float far = length(vec2(q.x * BRUSH, q.y * landDepth)) / (BRUSH * (9.0 + 7.0 * chance.x));
    if (far > 0.55 + 0.35 * bunch.x + 0.3 * leaf.x) {
        return false;
    }
    color = leaf.w > 0.985 ? ink(PETAL, 1) : inkPlant(LEAF, 2.7 + (leaf.y - 0.5) * 2.4 + (bunch.y - 0.5) * 1.4);
    return true;
#else
    vec2 leaf = floor(q / vec2(3.0, 2.0));
    vec4 r = dice(ivec2(leaf) + ivec2(chance.xy * 200.0));
    if (length((leaf * vec2(3.0, 2.0) + 1.0) / vec2(9.0 + 4.0 * chance.x, 4.5 + 2.0 * chance.y)) > 0.75 + 0.5 * r.x) {
        return false;
    }
    vec2 at = q - leaf * vec2(3.0, 2.0);
    float light = at.x > 2.0 ? -1.6 : at.y > 1.0 ? 0.9 : 0.0;
    color = r.w > 0.96 && at.x < 2.0 ? ink(PETAL, at.y > 1.0 ? 1 : 0) : ink(LEAF, 2.9 + light + (r.y - 0.5) * 1.8);
    return true;
#endif
}
/** A shell or a bit of driftwood on the beach. */
void paintShell(vec2 q, vec4 chance, inout vec3 color) {
    if (chance.z < 0.3) {
        float way = abs(q.y - floor(q.x * (chance.x - 0.5) * 0.7 + 0.5));
        color = abs(q.x) <= 3.0 + 3.0 * chance.y && way < 1.0 ? ink(EARTH, q.x < 0.0 ? 5 : 4) : color;
        return;
    }
    if (q.y >= 0.0 && q.y <= 1.0 && q.x >= 0.0 && q.x <= 2.0 - q.y) {
        color = mix(ink(PETAL, chance.x > 0.5 ? 1 : 3), ink(SAND, 7), 0.4) * (q.x > 1.0 || q.y < 1.0 ? 0.86 : 1.0);
    }
    else if (q.y == -1.0 && q.x >= 1.0 && q.x <= 3.0) {
        color *= 0.74;
    }
}
/** A fallen leaf that trembles in the gusts. */
bool paintLeaf(vec2 p, float share, inout vec3 color) {
    Thing t = thingAt(p, 170.0, 0.5, 0.75);
    if (t.chance.w > share) {
        return false;
    }
    ivec2 at = ivec2(floor(t.place + 0.5));
    bool turned = t.chance.z > 0.5;
#if DETAIL > 0
    turned = turned != (uWind.z > 0.25 && sin(uTime * (6.0 + 5.0 * t.chance.x)) + airAt(p, 125.0, 1.0).g * 1.6 > 1.4);
#endif
    ivec2 shape = turned ? ivec2(at.y, at.x) : at;
    if (shape.y == 0 && shape.x >= -1 && shape.x <= 1 || shape == ivec2(0, 1)) {
        color = ink(AUTUMN, int(t.chance.y * 3.99) * 2 + (at.x + at.y > 0 ? 1 : 0));
        return true;
    }
    return false;
}
/** Head of a flower, q from its middle. */
bool paintFlower(vec2 q, vec4 chance, int sort, inout vec3 color) {
    ivec2 at = ivec2(floor(q + 0.5));
    vec3 petal = ink(PETAL, sort * 2);
    vec3 light = ink(PETAL, sort * 2 + 1);
    if (chance.z < 0.36) {
        // An open one: cross with a yellow heart.
        if (abs(at.x) + abs(at.y) > 1) {
            return false;
        }
        color = at == ivec2(0) ? (sort == 0 ? ink(PETAL, 4) : light) : at.y < 0 ? petal * 0.84 : petal;
        return true;
    }
    if (chance.z < 0.93) {
        // Light from above, one petal hangs lower: two by two, or a pixel wider.
        int wide = chance.x > 0.4 ? 2 : 1;
        if (at.x < 0 || at.x > wide || at.y < 0 || at.y > 1 || (wide == 2 && at == ivec2(0, 1))) {
            return false;
        }
        color = at.y == 1 ? light : at.x == 0 ? petal * 0.86 : petal;
        return true;
    }
    color = petal;
    return at == ivec2(0);
}
/** Which sort of flower grows here: a colony has one, with some white ones and strangers in between. */
int flowerSort(vec2 p, vec2 bend, vec4 chance) {
    float own = dice(ivec2(floor((p + bend) / 900.0))).x;
    return chance.z > 0.84 ? 0 : int((chance.z < 0.12 ? chance.x : own) * ${(PETAL_SORTS - 0.01).toFixed(2)});
}`;
