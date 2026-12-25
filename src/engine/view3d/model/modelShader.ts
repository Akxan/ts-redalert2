import { POISON_COLOR } from '@/engine/vfx/terrain/paint/LandPoison';
import { IRON_CORNER, IRON_RUST, IRON_SHELL, IRON_VERTEX } from '../material/ironShell.glsl';
import { SURFACE_DETAIL } from '../material/surfaceDetail.glsl';
import { WEATHERING } from '../material/weathering.glsl';
import { STAINS } from '../material/stains.glsl';
import { SURFACE_NUMBER } from '../material/surfacePicture';
import { SITE_FRAGMENT, SITE_VERTEX } from '../things/site/blocks';
import { GEM_RAMPS } from '../ground/ore/gemShader';
import { SUN_DIRECTION } from '../light/Sun';
import { PHASE_CORNER, PHASE_LOOK, PHASE_VERTEX } from '../phase/phase.glsl';
import { PLANT_SWAY } from '../plants/swayShader';
import { LOOSE_SHADER } from './cloth/looseShader';
import { RAMP_START } from './MasterPalette';
import { EVEN_SOOT, FIRE_SHADES, FIRE_WAYS } from './figureNumbers';
import { POSITION_STEP } from './ModelPack';
import { MOST_MUD } from './mud';
import { SICKNESS, WITHERING } from './sicknessShader';
/**
 * One instance = one thing on the map. Its parts are placed by matrices of three texels each in `uPoses`.
 * aPart   number of the part, material (weathering in the lower three bits, surface above them), how far it sways, see PIECE
 * aPlace  place in the world, scale
 * aTurn   rotation as a quaternion
 * aWear   rust, soot (see `packSoot`), mud up to MOST_MUD, snow and ice (see `packShares`, below 0 = as on everything around)
 * aLook   row of the player's colour, number for the outline, white flash, share that is built (1 = finished)
 * aMore   share that can be seen, power + 2 * share of crystals in the ore that it carries, 0..31, + how sick it is / 64 (see `packSickness`: what withers does not rust, its share stands there), number of the first part in the poses, water and dust
 * aSway   how a plant leans, see `swayShader`, 0 for everything else
 *
 * The last byte of `aPart` says what a vertex that sways belongs to, see `findLoose`: a flag, an aerial, a cable.
 *
 * With PIECE it draws pieces that were cut out of a model. The last byte of `aPart` says what they show there:
 * 128 + 32 * surface (0 as it was built, 1 broken, 2 charred, 3 flesh) + how hot it is when the piece is hot, 0..31, of flesh what is bone.
 * The last number of `aLook` is then how hot the piece is and the share that a fire has eaten.
 *
 * With HEAP too it draws many different pieces at once, see `PieceHeap`: what others have as numbers of their instance then lies in `uHeap`,
 * in five texels from the part on that the last number of `position` names.
 *
 * With IRON it draws things below a shell of iron, see `IronShell`: `aIron` and `aRipple` tell how far that has closed. With COAT
 * as well it draws marks on such things, which are hidden wherever there is iron.
 *
 * With PHASE it draws things on their way through time, see `Phase`.
 *
 * With CLOSED it draws the shadow of what has no holes: nothing but the place of a corner counts.
 *
 * Whatever goes from the corners to the pixels costs as much as reading a picture, so all that is the same for a whole part
 * travels in `vMarks`, a byte for each, lowest first:
 * x  rust, soot, mud, flash
 * y  half of the snow, ice, water, dust
 * z  material, row of the player's colour, number for the outline, 1 has power + 2 stands upright + 4 is not finished yet + 8 * how sick it is
 * w  the directions in the world of what is x and y on the part, folded to two bytes each
 */
export const MODEL_VERTEX_SHADER = `
in uvec4 aPart;
in vec3 aNormal;
in vec2 aTexel;
#ifdef HEAP
in vec4 position;
uniform highp sampler2D uHeap;
vec4 aPlace, aTurn, aWear, aLook, aMore;
const vec4 aSway = vec4(0.0);
#else
in vec3 position;
in vec4 aPlace;
in vec4 aTurn;
in vec4 aWear;
in vec4 aLook;
in vec4 aMore;
#ifdef PHASE
const vec4 aSway = vec4(0.0);
#else
in vec4 aSway;
#endif
uniform highp sampler2D uPoses;
#endif
uniform float uTime;
uniform vec4 uWind;
uniform vec4 uClimate;
uniform vec2 uFrost;
/** Width of the largest picture in texels of the full one. */
uniform float uShrink;
#ifdef PHASE
${PHASE_VERTEX}
#endif
#ifndef CLOSED
out vec2 vTexel;
/** Place on the part in world units, and the height in the model. */
out vec4 vPlace;
/** Place in the world, seen from above. */
out vec2 vGround;
out vec3 vNormal;
flat out uvec4 vMarks;
#endif
#ifdef SITE${SITE_VERTEX.declare}
#endif
#ifdef PIECE
/** What it shows there, half of its heat, and the share that a fire has eaten, a byte for each. */
flat out uint vPiece;
#elif !defined(CLOSED)
/** Share of crystals in the ore that it carries, 0..31. */
flat out uint vHold;
#endif
#ifdef IRON
${IRON_VERTEX}
#endif
/** Two shares in one number, or what lies on everything that has always stood here. */
vec2 unpack(float both, vec2 around) {
    return both < 0.0 ? around : vec2(floor(both) / 128.0, fract(both) * 64.0 / 63.0);
}
vec3 turned(vec4 q, vec3 v) {
    return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
${PLANT_SWAY}
uint four(vec4 shares) {
    uvec4 b = uvec4(clamp(shares, 0.0, 1.0) * 255.0 + 0.5);
    return b.x | b.y << 8 | b.z << 16 | b.w << 24;
}
#ifndef PIECE
${LOOSE_SHADER}
#endif
/** A direction as two shares: the faces of an octahedron, laid out flat. */
vec2 folded(vec3 n) {
    n /= max(abs(n.x) + abs(n.y) + abs(n.z), 0.0001);
    vec2 e = n.y >= 0.0 ? n.xz : (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0);
    return (e * 127.0 + 128.0) / 255.0;
}
/** A great fire has blackened the sides towards it, and the roofs a little less. */
float sootOn(vec3 normal) {
    if (aWear.y < 2.0) {
        return aWear.y;
    }
    int steps = int(aWear.y) - 2;
    float from = float(steps / ${FIRE_SHADES}) * ${((Math.PI * 2) / FIRE_WAYS).toFixed(6)};
    float facing = smoothstep(-0.2, 0.55, dot(normal, vec3(cos(from), 0.3, sin(from))));
    return max(fract(aWear.y) / ${EVEN_SOOT}, float(steps % ${FIRE_SHADES}) / ${FIRE_SHADES - 1}.0 * facing);
}
void main() {
#ifdef HEAP
    int row = int(position.w);
    ivec2 at = ivec2((row & 255) * 3, row >> 8);
    aPlace = texelFetch(uHeap, at, 0);
    aTurn = texelFetch(uHeap, at + ivec2(1, 0), 0);
    aWear = texelFetch(uHeap, at + ivec2(2, 0), 0);
    aLook = texelFetch(uHeap, at + ivec2(3, 0), 0);
    aMore = texelFetch(uHeap, at + ivec2(4, 0), 0);
    // Pieces have no parts that move. One without a size cannot be seen now.
    vec4 a = vec4(aPlace.w > 0.0 ? 1.0 : 0.0, 0.0, 0.0, 0.0), b = vec4(0.0, 1.0, 0.0, 0.0), c = vec4(0.0, 0.0, 1.0, 0.0);
#else
    int part = int(aMore.z + 0.5) + int(aPart.x);
    ivec2 at = ivec2((part & 255) * 3, part >> 8);
    vec4 a = texelFetch(uPoses, at, 0);
    vec4 b = texelFetch(uPoses, at + ivec2(1, 0), 0);
    vec4 c = texelFetch(uPoses, at + ivec2(2, 0), 0);
#endif
    vec4 own = vec4(position.xyz * ${POSITION_STEP.toFixed(1)}, 1.0);
    vec3 local = vec3(dot(a, own), dot(b, own), dot(c, own));
    vec3 offset = turned(aTurn, local * aPlace.w), place = offset + aPlace.xyz;
    float sway = float(aPart.z) / 255.0;
    if (aSway.w > 0.0) {
        place += swayPlant(local, offset, sway);
    }
    // Flags follow the wind: long waves that run across the map, and a flutter of their own.
    else if (sway > 0.0) {
        float wave = sin(uTime * 1.7 + dot(place.xz, uWind.xy) * 0.006) * 0.6 + sin(uTime * 4.3 + place.x * 0.021 + place.z * 0.017) * 0.25 + 0.55;
        place.xz += uWind.xy * wave * sway * (6.0 + 34.0 * uWind.z);
        place.y += sin(uTime * 5.1 + place.x * 0.05 + place.z * 0.04) * sway * 3.0 * uWind.z;
    }
#ifndef PIECE
    if (aSway.w < 0.0 && sway > 0.0) {
        place = moveLoose(local, vec3(a.x, b.x, c.x), sway);
    }
#endif
#ifndef CLOSED
    vTexel = aTexel * uShrink;
#ifdef PHASE
${PHASE_CORNER}
#endif
    // Patterns move with the part that they are on.
    vPlace = vec4(own.xyz * aPlace.w, local.y);
    vGround = place.xz;
    // Snow piles up around the feet of what stands. What was thrown over has none, and neither has what swims or flies: signTurn has marked it.
    uint held = uint(aMore.y + 0.002), bits = (held & 1u) | (aTurn.x * aTurn.x + aTurn.z * aTurn.z < 0.1 && aTurn.w > 0.0 ? 2u : 0u);
#ifdef PIECE
    vec2 fire = unpack(aLook.w, vec2(0.0));
    vPiece = four(vec4(float(aPart.w) / 255.0, fire.x * 0.5, fire.y, 0.0));
#elif defined(SITE)${SITE_VERTEX.main}
#else
    bits |= aLook.w < 1.0 ? 4u : 0u;
#endif
#ifndef PIECE
    vHold = held >> 1;
#endif
    bits |= uint(fract(aMore.y) * 64.0 + 0.5) << 3;
    // The shadow has the holes of what withers too.
    vMarks = uvec4(four(aWear.xxxx), 0u, aPart.y | uint(aLook.x + 0.5) << 8 | uint(aLook.y + 0.5) << 16 | bits << 24, 0u);
#ifdef SHADOW
    vNormal = vec3(0.0, 1.0, 0.0);
#else
    vNormal = turned(aTurn, normalize(vec3(dot(a.xyz, aNormal), dot(b.xyz, aNormal), dot(c.xyz, aNormal))));
#ifndef PIECE
    vNormal = flagNormal == vec3(0.0) ? vNormal : flagNormal;
#endif
    vMarks.x = four(vec4(aWear.x, sootOn(vNormal), aWear.z / ${MOST_MUD.toFixed(1)}, aLook.z));
    vNormal = aSway.w > 0.0 ? tiltPlant(vNormal) : vNormal;
    vMarks.y = four(vec4(unpack(aWear.w, vec2(uClimate.x, uFrost.x)) * vec2(0.5, 1.0), unpack(aMore.w, vec2(uClimate.y, uFrost.y))));
    vMarks.w = four(vec4(folded(turned(aTurn, vec3(a.x, b.x, c.x))), folded(turned(aTurn, vec3(a.y, b.y, c.y)))));
#endif
#ifdef IRON
${IRON_CORNER}
#endif
#endif
    // A part that is switched off has an empty matrix.
    gl_Position = dot(a.xyz, a.xyz) < 0.001 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
export const MODEL_FRAGMENT_SHADER = `
in vec2 vTexel;
in vec4 vPlace;
in vec2 vGround;
in vec3 vNormal;
flat in uvec4 vMarks;
uniform sampler2D uPicture;
uniform sampler2D uPalette;
/** Number of the smallest picture: every one is half as large as the one before. */
uniform int uCoarsest;
/** World units per pixel. */
uniform vec2 uPixel3;
uniform float uTime;
uniform vec4 uWind;
uniform vec4 uClimate;
/** From this many texels per pixel on, the finer one of two pictures has more in a pixel than four samples can catch. */
const float COARSER = 1.8;
#ifdef SITE${SITE_FRAGMENT.declare}
#endif
vec4 bytes(uint four) {
    return vec4((uvec4(four) >> uvec4(0u, 8u, 16u, 24u)) & 255u) / 255.0;
}
#ifdef PHASE
${PHASE_LOOK}
#endif
#ifdef PIECE
flat in uint vPiece;
#else
flat in uint vHold;
#endif
float corner(vec3 cell) {
    return fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
/** Soft lumps in all three directions, 0..1: what was inside shows on every cut. */
float body(vec3 p) {
    vec3 cell = floor(p), part = p - cell;
    part *= part * (3.0 - 2.0 * part);
    vec2 near = vec2(0.0, 1.0);
    vec4 low = vec4(corner(cell), corner(cell + near.yxx), corner(cell + near.xyx), corner(cell + near.yyx));
    vec4 high = vec4(corner(cell + near.xxy), corner(cell + near.yxy), corner(cell + near.xyy), corner(cell + near.yyy));
    vec4 level = mix(low, high, part.z);
    vec2 row = mix(level.xz, level.yw, part.x);
    return mix(row.x, row.y, part.y);
}
/** The fire eats holes that grow, 0 = whole for longest .. 1 = gone first. */
float weakness(vec3 p) {
    return clamp((body(p / 17.0) * 0.62 + body(p / 6.0 + 9.0) * 0.38 - 0.5) * 1.45 + 0.5, 0.02, 1.0);
}
${WITHERING}
#ifdef IRON
${IRON_RUST}
#endif
#ifndef SHADOW
${WEATHERING}
${SURFACE_DETAIL}
${STAINS}
const int SURFACE_CAST = ${SURFACE_NUMBER.cast}, SURFACE_GRAIN = ${SURFACE_NUMBER.grain}, SURFACE_ROUGH = ${SURFACE_NUMBER.rough}, SURFACE_BRICK = ${SURFACE_NUMBER.brick}, SURFACE_CLOTH = ${SURFACE_NUMBER.cloth}, SURFACE_SKIN = ${SURFACE_NUMBER.skin}, MORTAR = ${RAMP_START.stone};
#ifdef PIECE
const int BREAK_METAL = ${RAMP_START.steel}, BREAK_STONE = ${RAMP_START.stone}, BREAK_WOOD = ${RAMP_START.timber}, FLESH = ${RAMP_START.red}, BONE = ${RAMP_START.cream};
#endif
#ifndef PIECE
${GEM_RAMPS}
const int ORE = ${RAMP_START.gold >> 3};
#endif
const vec3 SUN = vec3(${SUN_DIRECTION.toArray().map((part) => part.toFixed(4)).join(', ')});
/** World units per pixel from which on nothing of the fine structure is left, and below which all of it is there. */
const float TOO_FINE = 2.6, ALL_FINE = 1.8;
/** World units per pixel from which on nobody sees a crack. */
const float OUT_OF_REACH = 5.0;
const int FOLIAGE = ${RAMP_START.field}, CONIFER = ${RAMP_START.conifer};
vec3 unfolded(vec2 shares) {
    vec2 e = (shares * 255.0 - 128.0) / 127.0;
    float y = 1.0 - abs(e.x) - abs(e.y);
    vec2 h = y >= 0.0 ? e : (1.0 - abs(e.yx)) * vec2(e.x >= 0.0 ? 1.0 : -1.0, e.y >= 0.0 ? 1.0 : -1.0);
    return normalize(vec3(h.x, y, h.y));
}
${POISON_COLOR}
${SICKNESS}
#ifndef PIECE
/** Ore in a hold with crystals in between: leaning pieces of the colours that a field of gems has, each with a light side and dark gaps around it. */
vec3 crystals(vec3 ore, vec3 p, float share) {
    // Every clump of them lies in another direction.
    vec3 clump = floor(vec3(p.x + 0.4 * p.z, p.y, p.z - 0.35 * p.x) / 21.0);
    float way = 6.2832 * fract(sin(dot(clump, vec3(26.651, 4.137, 61.733))) * 9743.137);
    vec2 level = mat2(cos(way), -sin(way), sin(way), cos(way)) * p.xz;
    vec3 q = vec3(level.x + p.y * 0.5, p.y - level.x * 0.3, level.y + p.y * 0.35) / vec3(8.0, 13.0, 15.0);
    q.z += 0.5 * mod(floor(q.x), 2.0);
    vec3 cell = floor(q), inside = q - cell;
    cell += clump * 7.0;
    vec2 dice = fract(sin(vec2(dot(cell, vec3(12.9898, 78.233, 37.719)), dot(cell, vec3(39.346, 11.135, 83.155)))) * 43758.5453);
    float light = clamp(dot(ore, vec3(0.45, 0.45, 0.1)) * 1.5 - 0.15, 0.0, 1.0);
    float tone = clamp(light * 1.6 + (inside.x > 0.35 + 0.3 * dice.y ? 0.55 : -0.25) - 0.9 * step(0.86, max(inside.x, inside.z)), 0.0, 2.0);
    int hue = int(dice.y * 3.999) * 4;
    return dice.x < share ? mix(mix(TONES[hue], TONES[hue + 1], min(tone, 1.0)), TONES[hue + 2], max(tone - 1.0, 0.0)) : ore;
}
#endif
/** Weights of four texels for a place between them. */
vec4 weigh(vec2 share) {
    return vec4(1.0 - share.x, share.x, 1.0 - share.x, share.x) * vec4(1.0 - share.yy, share.yy);
}
#ifdef IRON
${IRON_SHELL}
#endif
#endif
void main() {
    // Texels that a pixel covers along both edges of the picture.
    vec2 spread = max(abs(dFdx(vTexel)), abs(dFdy(vTexel)));
    int level = clamp(int(floor(log2(max(max(spread.x, spread.y), 0.001) / COARSER) + 1.0)), 0, uCoarsest);
    float size = float(1 << level);
    // The pixel lies between four texels, on the nearest of them.
    vec2 at = vTexel / size - 0.5, first = floor(at), between = at - first;
    ivec2 texel = ivec2(first);
#ifdef SHADOW
    int index = int(texelFetch(uPicture, texel + ivec2(step(0.5, between)), level).r * 255.0 + 0.5);
#else
    vec2 a = texelFetch(uPicture, texel, level).rg, b = texelFetch(uPicture, texel + ivec2(1, 0), level).rg;
    vec2 c = texelFetch(uPicture, texel + ivec2(0, 1), level).rg, d = texelFetch(uPicture, texel + 1, level).rg;
    ivec4 indices = ivec4(vec4(a.x, b.x, c.x, d.x) * 255.0 + 0.5);
    int index = between.y < 0.5 ? (between.x < 0.5 ? indices.x : indices.y) : (between.x < 0.5 ? indices.z : indices.w);
#endif
#ifdef PHASE
    vec3 cube = floor(vWhole / vPhase.y);
    float stays = stayOf(cube, vPhase.y, vSpan, vPhase.z);
#ifdef SHADOW
    bool isAway = vPhase.w > 0.0 || stays < vPhase.x;
#else
    bool isAway = vPhase.w > 0.0 ? !isEchoed() : stays < vPhase.x;
#endif
    if (isAway) {
        discard;
    }
#endif
    uint bits = vMarks.z >> 24;
#ifdef SITE${SITE_FRAGMENT.leaveOut}
#endif
    // What is still below the ground during construction stays invisible.
    if (index == 0 || ((bits & 4u) != 0u && vPlace.w < -1.0)) {
        discard;
    }
#ifdef IRON
    if (isCrumbled(vPlace)) {
        discard;
    }
#endif
#ifdef PIECE
    // What it shows, its heat, and the share that a fire has eaten.
    vec4 piece = bytes(vPiece);
    float hold = piece.z > 0.0 ? 1.0 - weakness(vPlace.xyz) - piece.z : 1.0;
    if (hold < 0.0) {
        discard;
    }
#endif
    uint sick = bits >> 3;
    float withered = sick > 7u && sick != STILL && sick != TURNING ? bytes(vMarks.x).x : 0.0, left = withered > 0.0 ? remaining(vPlace.xyz + float(vMarks.z >> 16 & 255u) * vec3(3.7, 0.0, 2.3), sick, withered, kindOf(index, vMarks.z)) : 1.0;
    if (left < 0.0) {
        discard;
    }
#ifndef SHADOW
    int team = int(vMarks.z >> 8 & 255u), number = int(vMarks.z >> 16 & 255u), made = int(vMarks.z & 255u);
    // Holes are cut out, nothing of them shines through.
    vec4 solid = vec4(greaterThan(indices, ivec4(0)));
    // Texels stay even areas with crisp borders, whatever their size: the border is one pixel wide.
    vec4 crisp = weigh(clamp((between - 0.5) / clamp(spread / size, 0.0001, 1.0) + 0.5, 0.0, 1.0)) * solid;
    crisp /= dot(crisp, vec4(1.0));
    mat4x3 paints = mat4x3(paintOf(indices.x, team), paintOf(indices.y, team), paintOf(indices.z, team), paintOf(indices.w, team));
    vec3 color = paints * crisp;
    // What the weather does to them goes over softly from one to the next.
    vec4 soft = weigh(between) * solid, spots = floor(vec4(a.y, b.y, c.y, d.y) * 255.0 + 0.5), orders = floor(spots / 16.0);
    soft /= dot(soft, vec4(1.0));
    float order = dot(orders, soft), open = dot(spots - orders * 16.0, soft) / 15.0;
    vec3 normal = normalize(gl_FrontFacing ? vNormal : -vNormal);
    // Material: what the weather does to it, and what it looks like from close by.
    vec4 more = texelFetch(uPalette, ivec2(index, 1), 0);
    int usual = int(more.b * 255.0 + 0.5), kind = (made & 7) == 0 ? usual & 7 : made & 7, fabric = made >> 3;
    // Copper weathers as copper, though it is a metal.
    kind = kind == 1 && (usual & 7) == 5 ? 5 : kind;
    if (fabric == 0) {
        fabric = usual >> 3;
        if (kind != (usual & 7)) {
            // It is made of something else than its colour stands for.
            vec4 others = texelFetch(uPalette, ivec2(index, 2), 0);
            fabric = int((kind == 2 ? others.b : kind == 1 || kind > 4 ? others.g : others.a) * 255.0 + 0.5);
            // The same paint is on cloth and on boards, and boards have no folds.
            fabric = kind == 3 && fabric == SURFACE_CLOTH ? SURFACE_GRAIN : fabric;
        }
    }
#ifndef PIECE
    // Soft and golden is only the ore of the miners.
    color = vHold > 0u && (made & 7) == 4 && index >> 3 == ORE ? crystals(color, vPlace.xyz, float(vHold) / 31.0) : color;
#endif
    // Neither old bronze nor what a fire has left has borders between its colours.
    color = kind == 6 || (kind == 5 && fabric == SURFACE_CAST) ? paints * soft : color;
#ifdef PIECE
    int mark = int(piece.x * 255.0 + 0.5), surface = (mark >> 5) & 3;
    if (surface == 3) {
        bool isBone = (mark & 31) > 15;
        float raw = body(vPlace.xyz / 3.0);
        color = isBone ? mix(toneOf(BONE, 4.6), toneOf(FLESH, 2.0), raw * 0.55) : toneOf(FLESH, 0.5 + 2.6 * raw);
        index = isBone ? BONE : FLESH;
        kind = 4;
        fabric = 0;
    }
    else if (kind == 4 && surface != 1) {
        // Leaves and cloth are the same on both sides, only darker within a crown.
        color *= gl_FrontFacing ? 1.0 : 0.62;
    }
    else if (surface == 1 || !gl_FrontFacing) {
        // Raw material: bare steel, concrete with stones in it, splintered wood. Inside it is dirty and dark.
        float stone = body(vPlace.xyz / 7.0), fine = body(vPlace.xyz / 2.6 + 5.0);
        bool isWood = kind == 3, isStone = kind == 2;
        int first = isWood ? BREAK_WOOD : isStone ? BREAK_STONE : BREAK_METAL;
        float tone = isWood ? 3.4 + 2.0 * body(vec3(vPlace.x / 2.6, vPlace.y / 18.0, vPlace.z / 2.6)) : isStone ? 3.0 + 1.8 * smoothstep(0.58, 0.68, stone) + fine : 2.0 + 1.6 * stone;
        color = toneOf(first, surface == 1 ? tone + 0.6 : tone - 1.4);
        index = first;
        fabric = isWood ? SURFACE_GRAIN : SURFACE_ROUGH;
    }
    if (surface == 2 && (kind == 1 || kind == 5)) {
        kind = 6;
        color = vec3(0.13);
    }
    more = texelFetch(uPalette, ivec2(index, 1), 0);
#endif
    vec4 wear = bytes(vMarks.x);
    float bitten = sick == TURNING ? wear.x : 0.0;
    wear.x = sick == TURNING ? 0.0 : wear.x;
    wear.z *= ${MOST_MUD.toFixed(1)};
#ifdef IRON
    if (isBall(index)) {
#ifdef COAT
        discard;
#else
        writeSurface(ballOf(normal), normal, 0.0, 0.9, number);
        return;
#endif
    }
    vec4 turnedAxes = bytes(vMarks.w);
    vec3 ironX = unfolded(turnedAxes.xy), ironY = unfolded(turnedAxes.zw), ironZ = cross(ironX, ironY);
    vec3 facing = vec3(dot(normal, ironX), dot(normal, ironY), dot(normal, ironZ));
    float plateSize = floor(vIron.w);
    Plate plate = plateAt(vPlace.xyz, facing, vPlace.w, plateSize);
    if (closedBy(plate, plateSize) > 0.0 && plate.second > vIron.y) {
#ifdef COAT
        discard;
#else
        // Neither snow nor mud nor the marks of older hits show through it.
        Iron iron = ironOf(color, index >= 16 && index < 32, plate, plateSize, normal, facing, ironX, ironY, ironZ, open, float(number), isHollow() ? wear.x : 0.0);
        vec3 ironColor = mix(iron.color, vec3(1.0, 0.98, 0.92), wear.w);
        if (max(iron.glow, wear.w) > 0.04) {
            writeSurface(ironColor, normal, iron.gloss, max(iron.glow, wear.w * 0.8), number);
        }
        else {
            writeSeams(ironColor, normal, iron.gloss, iron.seams, number);
        }
        return;
#endif
    }
#endif
    // No two things have the same marks on them.
    vec3 own = vPlace.xyz + vec3(float(number) * 37.0, 0.0, float(number) * 23.0);
    vec4 cover = bytes(vMarks.y) * vec4(2.0, 1.0, 1.0, 1.0);
    Detail fine = Detail(0.0, vec3(0.0), 0.0);
    if (fabric > 0 && uPixel3.x < TOO_FINE) {
        vec4 axes = bytes(vMarks.w);
        vec3 x = unfolded(axes.xy), y = unfolded(axes.zw), z = cross(x, y);
        fine = detailOf(fabric, isCounted(fabric) ? vPlace.xyz : own, vec3(dot(normal, x), dot(normal, y), dot(normal, z)), smoothstep(TOO_FINE, ALL_FINE, uPixel3.x), 0.7 + 0.8 * wear.x);
        // Where the sun only grazes it or stays away, a surface has less light to show its structure with, and needs more of it.
        float away = smoothstep(0.35, -0.05, dot(normal, SUN));
        fine.lean = (x * fine.lean.x + y * fine.lean.y + z * fine.lean.z) * (1.0 + 1.2 * away);
        fine.tone *= 1.0 + 0.9 * away;
        if (fabric == SURFACE_BRICK) {
            color = mix(color, toneOf(MORTAR, 4.6), max(fine.gloss, 0.0) * 0.85);
            fine.gloss = 0.0;
        }
    }
    vec3 face = cross(dFdx(vPlace.xyz), dFdy(vPlace.xyz));
    if (wear.x > 0.03 && canStain(kind, fabric)) {
        vec4 marks = marksAt(own, face);
        // Whose it is must stay clear.
        color = mix(color, stained(color, kind, fabric, normal, marks, open, wear.x), index >= 16 && index < 32 ? 0.45 : 1.0);
        if (kind == 2 && uPixel3.x < OUT_OF_REACH && canCrack(fabric)) {
            color *= 1.0 - 0.52 * smoothstep(OUT_OF_REACH, 3.0, uPixel3.x) * crackAt(marks, wear.x, uPixel3.x);
        }
    }
    // Earth gathers at the foot of walls. On a yard, a ramp or a platform it only lies in patches.
    float trodden = smoothstep(0.4, 0.8, normal.y) * (kind == 2 ? 1.0 : kind == 4 ? 0.0 : smoothstep(20.0, 14.0, vPlace.w));
    float height = mix(vPlace.w, max(vPlace.w + 20.0, wear.z * 46.0), trodden);
    // Steep as a conifer is, each of its twigs is a small shelf.
    bool isNeedle = kind == 4 && index >= CONIFER && index < CONIFER + 8;
    vec3 holding = isNeedle ? normalize(normal + vec3(0.0, 0.6 * smoothstep(0.05, 0.3, normal.y), 0.0)) : normal;
    if (cover.x > 0.0 && kind == 4 && index >= FOLIAGE && index < CONIFER) {
        // So is each bunch of leaves, even on a poplar that is as steep as a wall.
        holding = normalize(normal + vec3(0.0, 0.9 * smoothstep(0.45, 0.72, lumps(own / 9.0 + 31.0)) * smoothstep(-0.2, 0.1, normal.y), 0.0));
    }
    if (cover.x > 0.0 && wear.y > 0.0) {
        // Fires and hits leave holes in the snow, some metres wide, the rest of a roof stays white. Much new snow closes them.
        float spared = lumps(own / 120.0 + 17.0) * 0.55 + lumps(own / 34.0) * 0.3 + lumps(own / 11.0 + 5.0) * 0.15;
        float burnt = smoothstep(-0.04, 0.06, wear.y * (1.0 - 0.45 * wear.y) - spared);
        cover.x *= 1.0 - 0.92 * (1.0 - 0.6 * min(1.0, cover.x)) * burnt;
    }
    // Snow piles up against what stands. On what is level it only lies, or a bridge and a yard would be white long before the land is.
    float rise = (bits & 2u) != 0u ? vPlace.w + 90.0 * smoothstep(0.6, 0.9, normal.y) : 1000.0;
    Weathered seen = weather(index, more, color, kind, fabric, order, open, holding, own, height, rise, wear, cover, (bits & 1u) != 0u, fine.tone);
    seen.color *= 1.0 + fine.tone * seen.bare;
    seen.gloss = clamp(seen.gloss * (1.0 + fine.gloss * seen.bare), 0.0, 1.0);
    normal = normalize(normal + fine.lean * seen.bare);
#ifdef SITE${SITE_FRAGMENT.paint}
#endif
#ifdef PIECE
    if (surface == 2 && kind != 6) {
        seen.color = mix(seen.color, vec3(0.075, 0.065, 0.08), 0.88);
        seen.gloss = 0.0;
    }
    if (surface == 3) {
        seen.gloss = max(seen.gloss, 0.5);
    }
    float heat = max((surface == 3 ? 0.0 : float(mark & 31) / 31.0) * piece.y * 2.0 * (0.55 + 0.45 * body(vPlace.xyz / 6.0)), hold < 0.06 ? 0.75 : 0.0);
    if (heat > 0.12) {
        vec3 ember = heat < 0.35 ? vec3(0.42, 0.07, 0.03) : heat < 0.6 ? vec3(0.88, 0.27, 0.05) : heat < 0.82 ? vec3(1.0, 0.58, 0.14) : vec3(1.0, 0.86, 0.5);
        seen = Weathered(mix(seen.color, ember, smoothstep(0.12, 0.3, heat)), 0.0, max(seen.glow, heat), 0.0);
    }
#endif
    if (sick == TURNING) {
        turn(seen, fabric == SURFACE_SKIN, bitten, own);
    }
    else if (sick > 0u) {
        sicken(seen, normal, kind, sick, withered, left, own);
    }
#ifdef PHASE
    phaseSurface(cube, stays, uPixel3.x, !gl_FrontFacing, seen.color, seen.gloss, seen.glow);
#endif
    seen.color = mix(seen.color, vec3(1.0, 0.98, 0.92), wear.w);
#ifdef IRON
    if (vIron.x < BARE && max(seen.glow, wear.w) <= 0.04) {
        writeSeams(seen.color, normal, seen.gloss, 5.0 * vIron.z * (0.4 + 0.7 * wandering(float(number))), number);
        return;
    }
#endif
    writeSurface(seen.color, normal, seen.gloss, max(seen.glow, wear.w * 0.8), number);
#endif
}`;
