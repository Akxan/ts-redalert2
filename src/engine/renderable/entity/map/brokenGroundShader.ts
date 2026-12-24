import { LAG_SHADER } from "@/engine/vfx/core/GroundMotion";
/** Tones of one kind of stone or earth, from dark to bright. */
export const TONES = 8;
/** Rows of the picture with the tones. */
export enum ToneRow {
    Rock = 0,
    Earth = 1,
    Snow = 2
}
/** Way over flat ground per unit of height along a line of sight. */
const REACH = "1.2247";
export const BROKEN_VERTEX_SHADER = `
precision highp float;
precision highp int;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
${LAG_SHADER}
/** Where it is when all ground lies still. */
in vec3 position;
/** The cell with which it goes down. */
in vec2 aCell;
/** Its place in the pictures of the map tiles. */
in vec2 aPicture;
/** World units from the upper edge of a wall and from its foot. For a top: by which it has sunk, and what is around it. */
in vec2 aEdge;
/** Way out of a wall, or nothing. */
in vec2 aOut;
/** Column and row of the cell at the foot of a wall. */
in vec2 aFoot;
in vec3 aLight;
out vec3 vPlace;
out vec2 vPicture;
out vec2 vEdge;
flat out vec2 vOut;
flat out vec2 vFoot;
flat out vec3 vLight;
void main() {
    vPlace = position;
    vPicture = aPicture;
    vEdge = aEdge;
    vOut = aOut;
    vFoot = aFoot;
    vLight = aLight;
    vec3 shown = position + vec3(0.0, lagAt(aCell, position.xz), 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(shown, 1.0);
}`;
export const BROKEN_FRAGMENT_SHADER = `
precision highp float;
precision highp int;
uniform sampler2D uAtlas;
uniform sampler2D uColors;
uniform sampler2D uStone;
uniform highp sampler2D uNoise;
uniform sampler2D uRock;
uniform vec4 uOrigin;
uniform float uPixel;
/** Wetness, snow, puddle level, rain. */
uniform vec4 uWeather;
in vec3 vPlace;
in vec2 vPicture;
in vec2 vEdge;
flat in vec2 vOut;
flat in vec2 vFoot;
flat in vec3 vLight;
out vec4 fragColor;
const vec3 LIGHT = vec3(-0.857, 0.5, -0.125);
float hash(vec2 at, float seed) {
    uvec3 q = uvec3(ivec3(floor(at), seed)) * uvec3(1597334673u, 3812015801u, 2798796415u);
    return float(((q.x ^ q.y ^ q.z) * 1597334673u) >> 8) / 16777215.0;
}
vec3 pick(int row, float tone) {
    return texelFetch(uStone, ivec2(int(clamp(tone + 0.5, 0.0, ${TONES - 1}.0)), row), 0).rgb;
}
/**
 * Stones with some height, seen from the side of the viewer.
 * @param share So many of the places have one
 * @return Tone, below 0 where there is none
 */
float stones(vec2 p, float size, float share) {
    vec2 cell = floor(p / size);
    float tone = -1.0, nearest = -1e9;
    bool isShaded = false;
    for (int y = -1; y <= 2; y++) {
        for (int x = -1; x <= 2; x++) {
            vec2 at = cell + vec2(x, y);
            if (hash(at, 1.0) > share) {
                continue;
            }
            vec2 middle = (at + 0.5 + 0.6 * (vec2(hash(at, 2.0), hash(at, 3.0)) - 0.5)) * size;
            float radius = size * (0.27 + 0.23 * hash(at, 4.0)), height = radius * (0.55 + 0.5 * hash(at, 5.0));
            float turn = hash(at, 6.0) * 3.14159, c = cos(turn), s = sin(turn);
            for (int k = 0; k < 4; k++) {
                // The top first, then down its side. What is seen here lies further away on the ground the higher it is.
                float up = 1.0 - float(k) / 3.0;
                vec2 way = p + ${REACH} * height * up - middle;
                vec2 turned = abs(vec2(way.x * c - way.y * s, way.x * s + way.y * c));
                float reach = max(max(turned.x, turned.y * 1.3), (turned.x + turned.y) * 0.77) / radius;
                if (reach < 1.0 - 0.28 * up && middle.x + middle.y > nearest) {
                    nearest = middle.x + middle.y;
                    float own = (hash(at, 7.0) - 0.5) * 1.8;
                    tone = k == 0 ? 5.9 + own - 1.3 * dot(way, vec2(0.8, 0.3)) / radius : (way.x > way.y ? 2.0 : 3.6) + own * 0.6 - float(k) * 0.35;
                    break;
                }
            }
            vec2 beside = p - middle - vec2(radius * 0.7, radius * 0.1);
            isShaded = isShaded || dot(beside, beside) < radius * radius;
        }
    }
    return tone < 0.0 ? (isShaded ? -2.0 : -1.0) : max(0.0, tone);
}
vec3 pictureAt(vec2 place) {
    int index = int(textureLod(uAtlas, place, 0.0).r * 255.0 + 0.5);
    return index == 0 ? pick(${ToneRow.Earth}, 3.0) : texelFetch(uColors, ivec2(index, 0), 0).rgb;
}
/** What lies at a place, with a torn edge that ends at walls: 0 what the map has, 1 a cleared way, 2 gravel, 3 rubble. */
int looseAt(vec2 p, float sunk, int around) {
    vec4 rough = textureLod(uNoise, p / 760.0, 0.0);
    vec2 torn = p + (rough.rg - 0.5) * 170.0 + (textureLod(uNoise, p / 2900.0 + 0.37, 0.0).gr - 0.5) * 120.0;
    ivec2 own = ivec2(vFoot + 0.5), way = ivec2(floor(torn / 256.0)) - own;
    if ((around & (way.x > 0 ? 1 : 4)) != 0) {
        way.x = 0;
    }
    if ((around & (way.y > 0 ? 2 : 8)) != 0) {
        way.y = 0;
    }
    int loose = int(texelFetch(uRock, clamp(own + way, ivec2(0), textureSize(uRock, 0) - 1), 0).b * 3.0 + 0.5);
    // Where the old ground has bent down it has slid away as well.
    return loose == 0 && sunk > 14.0 + 60.0 * rough.b ? around >> 4 : loose;
}
vec3 paintTop(vec2 p, vec2 picture, vec2 edge, float light, float grain) {
    int loose = looseAt(p, edge.x, int(edge.y + 0.5));
    float bend = clamp((light - 1.0) * 2.0, -1.5, 1.2);
    if (loose == 0) {
        return pictureAt(picture) * (1.0 + clamp((light - 1.0) * 0.45, -0.28, 0.12) * smoothstep(0.0, 60.0, edge.x));
    }
    float clump = textureLod(uNoise, p / 1330.0, 0.0).g, broad = textureLod(uNoise, p / 4096.0, 0.0).r;
    float ground = min(4.6, 3.2 + (clump - 0.5) * 3.0 + (broad - 0.5) * 1.6) + (grain - 0.5) * 1.8;
    if (loose == 1) {
        float pebbles = stones(p, 46.0, 0.14);
        return pebbles >= 0.0 ? pick(${ToneRow.Rock}, pebbles + bend) : pick(${ToneRow.Earth}, ground + 0.7 + bend + (pebbles < -1.5 ? -1.0 : 0.0));
    }
    float small = stones(p, loose == 3 ? 58.0 : 40.0, loose == 3 ? 0.72 : 0.46), large = loose == 3 ? stones(p + 411.0, 128.0, 0.62) : -1.0;
    float tone = large >= 0.0 ? large : large < -1.5 && small >= 0.0 ? small - 1.6 : small;
    if (tone >= 0.0) {
        return pick(${ToneRow.Rock}, tone + bend + (grain - 0.5) * 0.9);
    }
    return pick(loose == 3 || clump > 0.56 ? ${ToneRow.Rock} : ${ToneRow.Earth}, ground - (small < -1.5 || large < -1.5 ? 1.4 : 0.3) + bend);
}
/** Broken layers of rock, below the edge of what lies on top of them. */
vec3 paintWall(vec3 place, vec2 edge, vec2 picture, float grain) {
    float along = abs(vOut.x) > 0.5 ? place.z : place.x, way = along + 2000.0 * abs(vOut.x);
    float wave = textureLod(uNoise, vec2(way / 2600.0, place.y / 5200.0), 0.0).r - 0.5, rough = textureLod(uNoise, vec2(way, place.y * 1.4) / 700.0, 0.0).g - 0.5;
    // Beside it a cliff of the map goes on.
    float cell = 256.0 * (abs(vOut.x) > 0.5 ? vFoot.y : vFoot.x);
    if (max(cell - along, along - cell - 256.0) > 30.0 + 34.0 * textureLod(uNoise, vec2(place.y / 420.0, cell / 5000.0), 0.0).g) {
        discard;
    }
    float side = abs(vOut.x) > 0.5 ? -1.1 : 0.45, fresh = texelFetch(uRock, ivec2(vFoot + 0.5), 0).g;
    float turf = 9.0 + 26.0 * hash(vec2(way / 17.0, 0.0), 11.0) * (0.5 + textureLod(uNoise, vec2(way / 1100.0, 0.7), 0.0).g);
    if (edge.x < turf) {
        // What grows on top hangs over the edge.
        return pictureAt(picture) * (0.78 + 0.1 * side) * (edge.x > turf - 9.0 ? 0.6 : 1.0);
    }
    if (edge.x < turf + 34.0 + 40.0 * wave + 30.0 * rough) {
        return pick(${ToneRow.Earth}, 2.6 + side + rough * 3.0 + (grain - 0.5) * 1.4);
    }
    // Every layer juts out as far as it likes: light on its upper edge, dark below it. Cracks from top to bottom cut them into pillars.
    float pillar = (way + rough * 60.0 + wave * 130.0) / 150.0, split = fract(pillar), face = hash(vec2(floor(pillar), abs(vOut.x)), 16.0) - 0.5;
    float bed = (place.y + wave * 150.0 + face * 40.0) / 62.0, layer = floor(bed), inside = fract(bed), clear = smoothstep(-0.2, 0.22, rough + face * 0.3);
    float shift = way / (60.0 + 110.0 * hash(vec2(layer, 0.0), 12.0)) + 9.0 * hash(vec2(layer, 0.0), 13.0);
    float tone = 3.3 + side + face * 2.0 + (hash(vec2(layer, 0.0), 14.0) - 0.5) * 1.1 + (hash(vec2(layer, floor(shift)), 15.0) - 0.5) * 1.5 + rough * 2.4 + (grain - 0.5) * 1.2;
    tone += clear * (inside > 0.82 ? 0.9 : inside < 0.16 ? -1.5 : 0.0);
    tone += split < 0.06 ? -1.5 : split < 0.16 ? 0.6 : 0.0;
    tone += 0.8 * fresh - 1.3 * smoothstep(60.0, 0.0, edge.y);
    return pick(edge.y < 26.0 + 60.0 * rough ? ${ToneRow.Earth} : ${ToneRow.Rock}, tone);
}
void main() {
    vec2 cell = floor((gl_FragCoord.xy - uOrigin.zw) / uPixel);
    vec2 shift = (cell + 0.5) * uPixel - (gl_FragCoord.xy - uOrigin.xy);
    vec3 place = vPlace + dFdx(vPlace) * shift.x + dFdy(vPlace) * shift.y;
    vec2 picture = vPicture + dFdx(vPicture) * shift.x + dFdy(vPicture) * shift.y;
    vec2 edge = vEdge + dFdx(vEdge) * shift.x + dFdy(vEdge) * shift.y;
    vec3 normal = cross(dFdx(vPlace), dFdy(vPlace));
    float grain = texelFetch(uNoise, ivec2(cell) & 255, 0).a;
    bool isWall = dot(abs(vOut), vec2(1.0)) > 0.5;
    vec3 color;
    if (isWall) {
        color = paintWall(place, edge, picture, grain);
    }
    else {
        normal = normal.y < 0.0 ? -normal : normal;
        color = paintTop(place.xz, picture, edge, max(0.0, dot(normalize(normal), LIGHT)) / LIGHT.y, grain);
    }
    color *= 1.0 - 0.18 * uWeather.x;
    // Snow lies on what is level. The painter of the ground puts its own on earth and grass.
    float snow = uWeather.y * (isWall ? smoothstep(26.0, 0.0, edge.x) : 1.0);
    if (snow > 0.02 && snow * 1.1 > textureLod(uNoise, place.xz / 1330.0, 0.0).g * 0.8 + grain * 0.2) {
        color = mix(color, pick(${ToneRow.Snow}, 4.6 + (grain - 0.5) * 2.0 + (isWall ? -1.5 : 0.0)), 0.85);
    }
    fragColor = vec4(color * vLight, 1.0);
}`;
