import { LAG_SHADER } from '@/engine/vfx/core/GroundMotion';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { LAND_KINDS } from '@/engine/vfx/terrain/paint/landKinds';
import { LAND_PAINTER } from '@/engine/vfx/terrain/paint/landPainter';
import { CRACK_SHADER } from '../crackShader';
import { PAGES } from '../landShader';
import { Face } from './FaceBuffer';
import { LOOSE_STONES } from './rimShader';
import { FRINGE_DOWN, FRINGE_UP } from './WallBuilder';
/** The number of rock in the picture of the shapes, and of the stones in front of it: a line is drawn where one stands before the other. */
const ROCK_ID = 251, STONE_ID = 252;
/** World units that the ground before a wall still has to sink when the blades along its new edge begin to stand up. */
const LAST_SINKING = 150;
export const ROCK_VERTEX_SHADER = `
in vec3 position;
/** Openness, number of the facet, kind of surface, height between foot and edge. For the fringe the first is its height, 0..1. */
in vec4 aMark;
/** Way out of the wall along x and z, how much of it has broken in the match. */
in vec4 aSide;
in vec2 aCell;
/**
 * World units that the match has taken the ground down from under this old wall, 0 if it stands.
 * At a gap: units from here to the ground of the next cell when all lies still.
 */
in float aDrop;
out vec3 vPoint;
/** Openness, height between foot and edge, how much is broken. */
out vec3 vState;
/** Height at which it was painted, and how far it has gone down: 0..1, less than 0 if it stands. */
out vec2 vRest;
/** Way out of the wall, number of the facet, kind of surface. */
flat out vec4 vFace;
flat out vec2 vCell;
uniform sampler2D uRock;
uniform vec2 uRockScale;
${LAG_SHADER}
void main() {
    vec3 at = position;
    vec2 way = aSide.xy;
    float above = lagAt(aCell, at.xz), below = lagAt(aCell + way, at.xz + way * 2.0);
    // Before it falls the rock works loose, block by block. Its rim, its foot and its ends stay where the next piece has them.
    vec2 beside = way.x != 0.0 ? vec2(aCell.x + 0.5, at.z / 256.0) : vec2(at.x / 256.0, aCell.y + 0.5);
    float crack = aDrop > 0.0 ? 1.0 : textureLod(uRock, beside * uRockScale, 0.0).r;
    if (crack > 0.01) {
        float end = 2.0 * abs(fract(way.x != 0.0 ? beside.y : beside.x) - 0.5);
        at.xz += way * (crack * crack * 26.0 * (aMark.y - 0.35) * (1.0 - end * end) * smoothstep(0.0, 0.2, aMark.w) * smoothstep(1.0, 0.8, aMark.w));
    }
    vRest = vec2(position.y + aDrop, -1.0);
    int kind = int(aMark.z * 255.0 + 0.5);
    if (kind == ${Face.Gap}) {
        // From the cell above down to where the next one is right now. If that is not lower there is no gap and nothing to see.
        at.y += aMark.w > 0.5 ? above : min(above, below + aDrop);
        vRest.x = at.y - above;
    }
    else if (aDrop > 0.0) {
        at.y += above;
        vRest.y = 1.0 - clamp(above / aDrop, 0.0, 1.0);
    }
    else {
        // The edge goes with the ground above, the foot with rubble that rises before it. Ground that sinks there only bares the wall.
        at.y += aMark.w * above + (1.0 - aMark.w) * min(0.0, below);
        at.y -= kind == ${Face.Fringe} ? max(0.0, aMark.x * ${(FRINGE_UP + FRINGE_DOWN).toFixed(1)} - ${FRINGE_DOWN.toFixed(1)}) * smoothstep(0.0, ${LAST_SINKING.toFixed(1)}, below) : 0.0;
    }
    vPoint = at;
    vState = vec3(aMark.x, aMark.w, aSide.z);
    vFace = vec4(way, aMark.y, aMark.z * 255.0);
    vCell = aCell;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
/** Walls of rock in relief: layers, blocks, ledges with moss or snow, earth and turf along the edge, stones at the foot. */
export const ROCK_FRAGMENT_SHADER = `
#define GRADUAL
in vec3 vPoint;
in vec3 vState;
in vec2 vRest;
flat in vec4 vFace;
flat in vec2 vCell;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
${LAND_KINDS}
${LAND_PAINTER}
${PAGES}
${CRACK_SHADER}
${LOOSE_STONES}
/** How far the fringe reaches: blades above the edge, tongues of turf and roots below it. Less than 0 where there is none. */
float fringeAt(float along, float up, int upper) {
    float slow = textureLod(uNoise, vec2(along / 900.0, 0.31), 0.0).g, quick = textureLod(uNoise, vec2(along / 170.0, 0.77), 0.0).r;
    if (up > 0.0) {
        if (upper != ${Surface.Grass}) {
            return -1.0;
        }
        // Blades side by side, each with a tip.
        float at = along / 5.2, blade = floor(at), own = fract(sin(blade * 12.9898) * 43758.5453), side = abs(fract(at + (own - 0.5) * up * 0.03) - 0.5) * 2.0;
        // They vanish in snow as it gets deeper, like those of the meadow.
        return (5.0 + 19.0 * own * own * (0.4 + slow)) * (1.0 - side * side) * (1.0 - smoothstep(0.1, 0.6, uWeather.y)) - up;
    }
    float tongue = upper == ${Surface.Snow} ? 9.0 + 26.0 * smoothstep(0.35, 0.7, slow) : 5.0 + 20.0 * quick + 62.0 * smoothstep(0.52, 0.85, slow) * (0.25 + 0.75 * smoothstep(0.3, 0.7, quick));
    // Single roots hang lower than the turf.
    float at = along / 23.0, root = floor(at), own = fract(sin(root * 78.233) * 43758.5453), side = abs(fract(at + 0.16 * sin(up * 0.11 + own * 40.0)) - 0.5) * 23.0;
    float hair = upper == ${Surface.Grass} && own > 0.55 && side < 1.7 ? 14.0 + 48.0 * fract(own * 7.3) : 0.0;
    return max(tongue, hair) + up;
}
/** Blocks of broken rock. x: units to the nearest joint, y: number of the block, zw: way from its middle, 1 at its rim. */
vec4 blockAt(vec2 p, vec2 size) {
    vec2 q = p / size;
    ivec2 base = ivec2(floor(q));
    float first = 9.0, second = 9.0;
    vec3 found = vec3(0.0);
    for (int i = 0; i < 9; i++) {
        ivec2 cell = base + ivec2(i % 3, i / 3) - 1;
        vec4 r = dice(cell + 611);
        vec2 way = q - vec2(cell) - 0.14 - 0.72 * r.xy;
        // Corners instead of bubbles.
        vec2 turned = vec2(way.x + way.y * (r.z - 0.5), way.y - way.x * (r.w - 0.5) * 0.8);
        float far = max(abs(turned.x), abs(turned.y)) + 0.35 * min(abs(turned.x), abs(turned.y));
        if (far < first) {
            second = first;
            first = far;
            found = vec3(r.z, way);
        }
        else {
            second = min(second, far);
        }
    }
    return vec4((second - first) * 0.5 * min(size.x, size.y), found);
}
void main() {
    int face = int(vFace.w + 0.5);
    // What moves keeps its painting.
    float along = vPoint.x * abs(vFace.y) + vPoint.z * abs(vFace.x), high = vRest.x;
    int upper = tileCode(ivec2(vCell + 0.5)) & 7;
    upper = upper == ${Surface.Rock} ? ${Surface.Grass} : upper;
    float up = vState.x * ${(FRINGE_UP + FRINGE_DOWN).toFixed(1)} - ${FRINGE_DOWN.toFixed(1)};
    // Nothing grows on ground that has come down itself.
    bool isLoose = textureLod(uRock, (vCell + 0.5) * uRockScale, 0.0).b > 0.1;
    bool isTorn = vRest.y > 0.0 && dice(ivec2(floor(vec2(along, high) / vec2(37.0, 400.0))) + 977).x < vRest.y * 1.35 - 0.2;
    if (face == ${Face.Fringe} && (isLoose || isTorn || fringeAt(along, up, upper) < 0.0)) {
        discard;
    }
#ifndef SHADOW
    landPlain = true;
    vec2 out2 = vFace.xy, p = vec2(along, high - 0.035 * vPoint.x + 0.022 * vPoint.z);
    float open = face == ${Face.Fringe} ? 1.0 : vState.x, rise = vState.y, tint = vFace.z;
    vec3 normal = normalize(cross(dFdx(vPoint), dFdy(vPoint)));
    // Thin triangles seen from their edge have no way of their own.
    normal = normal == normal ? normal : vec3(out2.x, 0.0, out2.y);
    vec2 rock = rockAt(vCell, vec3(out2.x, 0.0, out2.y), vPoint);
    rock.x = vRest.y < 0.0 ? rock.x : 1.0;
    float broken = clamp(vState.z, 0.0, 1.0), fresh = max(rock.y, 0.0) * broken, wet = uClimate.y;
    vec4 broad = noiseAt(p, 2900.0), fine = noiseAt(p * vec2(1.0, 1.7), 710.0), stroke = noiseAt(p * vec2(1.0, 2.6) + 77.0, 390.0);
    float grain = smoothstep(0.12, 0.88, noiseAt(p + p.yx * vec2(0.31, -0.31), 640.0).a), level = smoothstep(0.5, 0.85, normal.y);
    vec3 color;
    float gloss = 0.0, snows = 0.0;
    int id = ${ROCK_ID};
    // A wall that goes down loses one block after the other. What is behind them has crumbled: there is never a hole to look through.
    if (face == ${Face.Gap} || vRest.y > 0.0 && face != ${Face.Fringe} && dice(ivec2(floor(vec2(along + 0.4 * high, high) / vec2(54.0, 40.0))) + 977).x < vRest.y * 1.35 - 0.2) {
        float tone = 2.3 + (fine.g - 0.5) * 1.8 + (grain - 0.5) * 1.6;
        color = mix(ink(EARTH, tone), ink(STONE, tone + 0.6), 0.55 * smoothstep(0.35, 0.7, fine.r));
#if DETAIL > 0
        Pebble stone = pileAt(p + (fine.rb - 0.5) * 9.0, 0.75);
        color = stone.edge > 0.0 ? ink(STONE, 3.3 + toneOf(stone, vec2(0.25, 0.95)) + (grain - 0.5) * 0.7) : color;
#endif
        id = 0;
    }
    else if (face == ${Face.Turf} || face == ${Face.Fringe}) {
        survey(vPoint.xz);
        if (isLoose) {
            color = mix(ink(EARTH, 2.6 + (grain - 0.5) * 1.6 + (fine.g - 0.5) * 1.4), ink(STONE, 2.8 + (grain - 0.5)), 0.4 * fine.r);
        }
        else if (upper == ${Surface.Snow}) {
            Ground white = paintSnow(vPoint.xz, 1.0, 0.0, 0.0);
            color = white.color * (face == ${Face.Fringe} ? mix(0.8, 1.0, clamp(1.0 + up / 26.0, 0.0, 1.0)) : 1.0);
        }
        else {
            Meadow m = meadowAt(vPoint.xz, 0.12, 0.0);
            float tone = m.tone + (grain - 0.5) * 1.6 + (face == ${Face.Fringe} ? up > 0.0 ? 0.3 + up * 0.09 : -0.3 + up * 0.03 : 0.0);
            color = grassColor(m, max(0.8, tone), grain);
            // Earth between the roots.
            float earth = face == ${Face.Fringe} ? smoothstep(-6.0, -20.0, up + (fine.g - 0.5) * 22.0) : 0.35 * smoothstep(0.5, 0.8, fine.r);
            color = mix(color, ink(EARTH, 2.2 + (grain - 0.5) * 1.6 + up * 0.012), earth);
            if (uWeather.y > 0.0) {
                // As white as the meadow behind it, only what hangs down stays clear.
                float white = smoothstep(0.0, 0.12, uWeather.y * 1.1 - snowNeed(vPoint.xz)) * (face == ${Face.Fringe} ? smoothstep(-16.0, -2.0, up + (fine.g - 0.5) * 12.0) : 1.0);
                color = mix(color, ink(SNOW, 5.0 + (grain - 0.5) * 1.2), white);
            }
        }
        normal = face == ${Face.Fringe} ? normalize(vec3(out2.x, 0.7, out2.y)) : vec3(0.0, 1.0, 0.0);
        id = face == ${Face.Fringe} ? id : 0;
    }
    else if (face == ${Face.Soil}) {
        float tone = 2.5 + (fine.g - 0.5) * 2.0 + (stroke.g - 0.5) * 1.3 + (grain - 0.5) * 1.1 - (1.0 - open) * 1.6 + 0.5 * broken;
        color = ink(EARTH, tone - 0.8 * wet);
        // Stones and roots in it.
        vec4 stone = blockAt(p, vec2(26.0, 20.0));
        color = stone.y > 0.78 && stone.x > 3.0 ? ink(ROCK, 3.4 + stone.w * 3.0 + (grain - 0.5)) : color;
        float root = abs(noiseAt(p * vec2(1.0, 0.35), 520.0).g - 0.5);
        color *= root < 0.02 ? 0.6 : 1.0;
    }
    else {
        // Broad bands of harder and softer rock, strokes along the layers, darker and lighter facets.
        float band = (textureLod(uNoise, vec2(0.37, p.y / 2300.0), 0.0).r - 0.5) * 1.5 + broken * (textureLod(uNoise, vec2(0.71, p.y / 820.0), 0.0).g - 0.5) * 1.7;
        float tone = 3.25 + band + (tint - 0.5) * 0.9 + (stroke.g - 0.5) * 1.5 + (grain - 0.5) * 0.8 + (broad.g - 0.5) * 1.2 + 0.55 * level;
        float edge = 40.0, own = tint, grit = 0.0;
#if DETAIL > 0
        if (face == ${Face.Scree}) {
            // Stones of all sizes on fine grit.
            Pebble stone = pileAt(vec2(along, high * 1.25 - dot(vPoint.xz, out2) * 0.95) + (fine.rb - 0.5) * 9.0, 0.6 + 0.3 * fine.b + 0.15 * broken);
            tone = stone.edge > 0.0 ? 3.5 + toneOf(stone, vec2(0.25, 0.95)) + (grain - 0.5) * 0.7 : 2.3 + (fine.g - 0.5) * 1.8 + (grain - 0.5) * 1.4 + 0.8 * broken;
            grit = stone.edge > 0.0 ? 0.0 : 1.0;
            id = 0;
        }
        else {
            // Joints that the weather has opened, sharper and more of them where it has just broken.
            vec4 block = blockAt(p + (fine.rg - 0.5) * 30.0, mix(vec2(82.0, 58.0), vec2(58.0, 40.0), broken));
            edge = block.x;
            own = block.y;
            float sharp = face == ${Face.Stone} ? 0.0 : mix(0.5 * smoothstep(0.45, 0.75, broad.r), 1.0, broken);
            tone += ((own - 0.5) * 1.5 + (block.w - 0.5 * block.z) * 0.9) * sharp;
            tone -= 1.9 * smoothstep(3.2, 0.8, edge) * sharp * (0.4 + 0.6 * fine.b);
        }
#endif
        tone -= (1.0 - open) * 2.7;
        // Fresh rock has never seen the sun or the rain: lighter, cleaner, dusty.
        float bright = broken * mix(0.42, 1.0, fresh) * (0.68 + 0.5 * own);
        color = mix(ink(ROCK, tone), ink(STONE, tone - 0.35 + 0.5 * bright), bright);
        color = grit > 0.0 ? mix(color, ink(EARTH, tone), 0.55 * (1.0 - 0.7 * bright)) : color;
        float dust = fresh * smoothstep(0.35, 0.75, fine.r + 0.35 * level + 0.25 * (1.0 - rise));
        color = mix(color, vec3(0.86, 0.82, 0.72), 0.34 * dust);
        // Old rock: dirt runs down from every ledge, lichen in patches.
        float old = 1.0 - max(fresh, 0.75 * broken), streak = noiseAt(vec2(along, high * 0.17), 560.0).g;
        color *= 1.0 - 0.26 * old * smoothstep(0.56, 0.86, streak) * (1.0 - level);
        color = mix(color, color * vec3(1.1, 1.04, 0.86) + 0.02, 0.6 * old * smoothstep(0.7, 0.85, noiseAt(p + 1700.0, 1100.0).g));
        color = paintCracks(color, rock, along, high, edge, own, fine);
#ifndef WINTER
        float green = noiseAt(vPoint.xz + high * 0.6, 1500.0).g * 0.75 + noiseAt(p, 330.0).g * 0.25 + (grain - 0.5) * 0.16;
        green -= mix(0.83, 0.42, level * smoothstep(0.0, 0.1, rise)) + 0.08 * (1.0 - open);
        if (green * old > 0.0 && face != ${Face.Scree} && broken < 0.5) {
            color = mix(color, inkPlant(MOSS, 2.0 + grain * 1.5 + 0.8 * level + (stroke.b - 0.5) * 1.6), smoothstep(0.0, 0.05, green) * 0.9);
        }
#endif
        // Soot of the shells that hit the edge or the foot.
        page = vec2(-1.0);
        float burnt = max(ground(vPoint.xz - out2 * 26.0).a * smoothstep(0.35, 0.95, rise), ground(vPoint.xz + out2 * 34.0).a * smoothstep(0.75, 0.1, rise));
        color = mix(color, vec3(0.05, 0.042, 0.04), min(0.85, burnt * (0.55 + 0.7 * fine.g)));
        color *= mix(0.72, 1.0, open);
    }
    id = face == ${Face.Stone} ? ${STONE_ID} : id;
    if (face != ${Face.Fringe} && face != ${Face.Turf}) {
        if (wet > 0.0) {
            float runs = noiseAt(vec2(along, high * 0.1), 420.0).g;
            color *= 1.0 - wet * (0.16 + 0.24 * smoothstep(0.45, 0.8, runs)) * (1.0 - 0.4 * level);
            gloss = wet * (0.18 + 0.3 * smoothstep(0.5, 0.85, runs));
            // In hard rain small falls run over the edge.
            float thread = noiseAt(vec2(along, high * 0.03), 260.0).g, fall = uClimate.z * smoothstep(0.86, 0.97, thread) * (1.0 - level);
            float drops = noiseAt(vec2(along * 3.0, high * 0.9 + uTime * 620.0), 520.0).g;
            color = mix(color, vec3(0.72, 0.8, 0.86), fall * (0.25 + 0.55 * smoothstep(0.5, 0.8, drops)));
        }
        // Snow stays on every ledge that is wide enough, and in some of the cracks.
#ifdef WINTER
        float lies = 1.0;
#else
        // The snow of the land and that of the walls come and go together.
        float lies = uWeather.y;
#endif
        if (lies > 0.0) {
            float holds = smoothstep(0.2, 0.5, normal.y + (fine.r - 0.5) * 0.45 + (stroke.g - 0.5) * 0.2) * (1.0 - 0.75 * fresh);
            float need = noiseAt(vPoint.xz + high, 1800.0).g * 0.7 + 0.06 + (grain - 0.5) * 0.06;
            snows = holds * smoothstep(0.0, 0.12, lies * 1.05 - need);
            color = mix(color, ink(SNOW, 4.6 + 1.4 * normal.y + (fine.b - 0.5) * 1.6), snows);
            gloss *= 1.0 - snows;
        }
    }
    // The light that the map has here.
    vec3 light = mix(texelFetch(uTiles, clamp(ivec2(vCell + out2 + 0.5), ivec2(0), textureSize(uTiles, 0) - 1), 0).rgb, texelFetch(uTiles, ivec2(vCell + 0.5), 0).rgb, rise) * 1.99;
    writeSurface(color * light, normal, gloss, 0.0, id);
#endif
}`;
