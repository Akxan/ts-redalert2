import * as THREE from "three";
import { RAIN_AIR, rainAir } from "../../air/wet/RainAir";
import { DROP_BURST } from "../../core/dropShader";
import { Surface } from "../../core/GroundModel";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { GUST_FRONTS } from "../GustFront";
import { BARE, PUDDLE_CELL_HEIGHT, PUDDLE_CELL_WIDTH, PUDDLE_CELLS, RING_DEPTH } from "../PuddleMap";
import { HEIGHT_RANGE, Landing } from "../TileMap";
import { CELLS, CellTable } from "./CellTable";
import { MAP_PIXELS, MAP_PLACES, QuadLayer, STROKE_SHAPE, type Uniforms } from "./WeatherLayer";
/** Seconds from one stone to the next at the same number: it falls, jumps two or three times and lies there. */
const PERIOD = 1.7;
/** Pixels a stone can be seen falling, and the pixels per second of the slowest. */
const FALL_HEIGHT = 300;
const SLOWEST = 760;
const MARGIN = 40;
/** Tiles along the edge of a cell. */
const CELL = 4;
/** Pixels along the ground that make a tile, for how far things jump. */
const TILE_WAY = 34;
/** Pixels per second squared. */
const GRAVITY = 560;
const CYCLES = 1024;
/** What is drawn for each: the stone, three splinters of what it hits, and its shadow. */
const PARTS = 5;
/** Share of the stones that is missing between the gusts: hail comes down in curtains. */
const GAPS = 0.65;
/** Seconds a splinter flies, and the flash of a hit lasts. */
const SPLINTER_SECONDS = 0.36;
const FLASH_SECONDS = 0.07;
/**
 * The 3D view has more and finer stones. They fall a little slower there, and jump under the gravity of its world: ten
 * metres per second squared are so many pixels.
 */
const FINER = 1.7;
const SOLID_PACE = 0.7;
/** How much further than usual a gust carries them there. */
const GUSTY = 1.8;
const SOLID_GRAVITY = 72;
/** Seconds of its flight that are seen at once, that a puff of ice dust hangs over the hit, and that rings run over the water. */
const BLUR = 0.011;
const PUFF_SECONDS = 0.3;
const RING_SECONDS = 0.55;
enum Shape {
    Stone = 0,
    Splinter = 1,
    Ring = 2,
    Shadow = 3,
    Flash = 4,
    /** From here on in the 3D view: a falling stone, one that jumps or lies, a crumb, a puff, its shadow and what water does. */
    Stroke = 5,
    Pellet = 6,
    Crumb = 7,
    Puff = 8,
    Shade = 9,
    Burst = 10
}
const VERTEX_SHADER = `
uniform float uTime;
uniform float uGentle;
uniform vec2 uWind;
uniform vec2 uGround;
uniform vec3 uLight;
uniform sampler2D uNoise;
uniform sampler2D uPuddles;
uniform vec2 uPuddleCorner;
uniform highp sampler2D uFaces;
in vec2 corner;
out vec2 vAt;
/** Size, length and slope of the trail, and the number of the shape. */
flat out vec4 vShape;
flat out vec4 vColor;
${MAP_PIXELS}
${MAP_PLACES}
${RAIN_AIR}
${CELLS}
${STROKE_SHAPE}
${GUST_FRONTS}
uvec3 scatter(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
}
/**
 * A stone of the 3D view: round, some centimetres large, as fast as the eye believes it. It knocks a puff of ice dust and
 * some crumbs out of what it hits, hops a few times and lies there until it melts away. Water swallows it.
 */
void hailSolid(int part, float seconds, vec2 at, float height, float landing, float size, float speed, bool isSnow, vec3 more) {
    // They grow less than the picture does when one comes closer.
    float point = sqrt(uPixel * 0.25) / uPixel;
    float radius = (0.75 + 0.36 * size) * point;
    float falling = ${FALL_HEIGHT}.0 / speed;
    vec3 ice = uLight * vec3(0.95, 0.98, 1.0);
    vec2 wind = uWind * windShare(toTile(at) * 256.0);
    if (uStirred > 0.5) {
        // Rotors and explosions push the stones aside, but less than drops: they are heavy.
        float shown = 1.0, high = max(0.0, falling - seconds);
        vec3 still = toWorld(at - wind * high, height + speed * high), moved = (carryDrop(still, high, 0.0, more, shown) - still) * 0.45;
        if (shown < 0.5) {
            return;
        }
        at += fromTile(moved.xz / 256.0);
        height += high > 0.0 ? moved.y / ${PIXEL_RISE.toFixed(5)} : 0.0;
    }
    if (seconds < falling) {
        if (part > 0) {
            return;
        }
        float left = falling - seconds;
        at -= wind * left;
        height += speed * left;
        vec2 back = -vec2(wind.x, speed * uRise + wind.y) * ${BLUR.toFixed(4)};
        radius *= 0.8;
        vec2 pixel = toStroke(corner, back, radius * 2.0, vAt);
        vShape = vec4(radius, length(back), 0.0, ${Shape.Stroke}.0);
        vColor = vec4(ice, min(1.0, seconds * 9.0));
        gl_Position = vec4(toClip(lift(at, height) + pixel), toDepth(at, height, 4.0), 1.0);
        return;
    }
    float age = seconds - falling;
    bool isSoft = landing < 1.5;
    vec2 extent;
    float nearer = 4.0;
    if (landing > 2.5) {
        // The bigger it is, the higher the water jumps.
        float grown = 0.75 + size * 0.22;
        age /= ${RING_SECONDS.toFixed(2)};
        if (part > 0 || age >= 1.0) {
            return;
        }
        vAt = (corner * 2.0 - 1.0) * vec2(6.2, 6.2 * uGround.y + 2.4) - vec2(0.0, 1.0);
        vShape = vec4(age, more.x * 97.0 + more.y * 31.0, grown, ${Shape.Burst}.0);
        vColor = vec4(uLight * vec3(0.84, 0.92, 0.95), 0.9);
        gl_Position = vec4(toClip(lift(at, height) + vAt * grown), toDepth(at, height, nearer), 1.0);
        return;
    }
    vec3 dirt = isSnow || !isSoft ? vec3(0.9, 0.94, 0.98) : vec3(0.34, 0.27, 0.17);
    if (part == 1) {
        float grown = age / ${PUFF_SECONDS.toFixed(2)};
        if (grown >= 1.0) {
            return;
        }
        extent = vec2(1.0 + size * 0.45) * (0.45 + 0.55 * sqrt(grown));
        vAt = corner * 2.0 - 1.0;
        vShape = vec4(1.0, 0.0, 0.0, ${Shape.Puff}.0);
        vColor = vec4(uLight * dirt, (isSnow ? 0.6 : isSoft ? 0.34 : 0.4) * (1.0 - grown) * (1.0 - grown));
        gl_Position = vec4(toClip(lift(at, height + extent.y * 0.6) + vAt * extent), toDepth(at, height, nearer), 1.0);
        return;
    }
    if (part < ${PARTS - 1}) {
        // Crumbs of ice, of earth or of snow.
        float turn = more.x * 6.2832 + float(part) * 2.6, up = 13.0 + fract(more.y * float(part * 7)) * 20.0;
        float rise = up * age - ${(SOLID_GRAVITY / 2).toFixed(1)} * age * age;
        if (rise < 0.0 || (part == 3 && size < 3.0)) {
            return;
        }
        at += fromTile(vec2(cos(turn), sin(turn)) / ${TILE_WAY}.0 * (7.0 + more.z * 16.0) * age);
        radius *= 0.5;
        vAt = (corner * 2.0 - 1.0) * (radius + 1.0 / uPixel);
        vShape = vec4(radius, 0.0, 0.0, ${Shape.Crumb}.0);
        vColor = vec4(uLight * dirt, 0.85);
        gl_Position = vec4(toClip(lift(at, height + rise + radius) + vAt), toDepth(at, height, nearer), 1.0);
        return;
    }
    // Grass and earth swallow most of its force, roads and roofs throw it up again and again.
    float up = isSnow ? 0.0 : isSoft ? 9.0 + 9.0 * more.y : 18.0 + 17.0 * more.y;
    float along = isSoft ? 5.0 + more.z * 6.0 : 8.0 + more.z * 15.0;
    float way = 0.0, rise = 0.0, rest = age;
    for (int i = 0; i < 4; i++) {
        float time = 2.0 * up / ${SOLID_GRAVITY}.0;
        if (rest < time) {
            way += along * rest;
            rise = up * rest - ${(SOLID_GRAVITY / 2).toFixed(1)} * rest * rest;
            rest = 0.0;
            break;
        }
        way += along * time;
        rest -= time;
        up *= isSoft ? 0.3 : 0.5;
        along *= 0.62;
    }
    float heading = more.x * 6.2832;
    at += fromTile(vec2(cos(heading), sin(heading)) / ${TILE_WAY}.0 * way) + wind * 0.012 * min(age, 0.7);
    // It melts away, in the grass it is gone at once.
    float left = min((${PERIOD.toFixed(2)} - seconds) * 3.5, isSoft ? 1.0 - rest * (1.0 + 6.0 * more.y) : 1.0);
    if (left <= 0.0) {
        return;
    }
    if (part > 0) {
        // Its shadow stays on the ground and tells how high it is.
        float wide = radius * (1.25 + rise * 0.06);
        vAt = corner * 2.0 - 1.0;
        vShape = vec4(1.0, 0.0, 0.0, ${Shape.Shade}.0);
        vColor = vec4(0.0, 0.0, 0.0, min(1.0, left) * 0.5 / (1.0 + rise * 0.3));
        gl_Position = vec4(toClip(lift(at, height) + vAt * wide * vec2(1.0, uGround.y) + vec2(0.3, 0.3) * radius), toDepth(at, height, 2.0), 1.0);
        return;
    }
    vAt = (corner * 2.0 - 1.0) * (radius + 1.0 / uPixel);
    vShape = vec4(radius, 0.0, 0.0, ${Shape.Pellet}.0);
    vColor = vec4(ice, min(1.0, left));
    gl_Position = vec4(toClip(lift(at, height + rise + radius) + vAt), toDepth(at, height, nearer), 1.0);
}
void main() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (!enterCell(gl_InstanceID / ${PARTS})) {
        return;
    }
    int part = gl_InstanceID % ${PARTS};
    float clock = uTime + float(scatter(uvec3(own, 5u, 19u)).x >> 12u) / 1048576.0;
    float cycle = mod(floor(clock), ${CYCLES}.0);
    float seconds = fract(clock) * ${PERIOD.toFixed(2)};
    uvec3 dice = scatter(uvec3(own, uint(cycle), 13u));
    vec3 chance = vec3(dice >> 12u) / 1048576.0;
    vec3 more = vec3(scatter(dice) >> 12u) / 1048576.0;
    vec2 place = cell.xy + chance.xy * uCrowd.z;
    vec2 at = fromTile(place);
    ivec2 tile = ivec2(floor(place));
    if (tile.x < 0 || tile.y < 0 || tile.x >= int(uTileCount.x) || tile.y >= int(uTileCount.y)) {
        return;
    }
    vec4 map = texelFetch(uTiles, tile, 0);
    float landing = floor(map.g * 255.0 + 0.5);
    float height = map.r * ${HEIGHT_RANGE.toFixed(1)};
    if (landing < 0.5 || fract(chance.z * 61.0) < ${GAPS} * (1.0 - smoothstep(0.08, 0.5, gustAt(place)))) {
        return;
    }
    vec2 spot = floor(toClassic(at) / vec2(${PUDDLE_CELL_WIDTH}.0, ${PUDDLE_CELL_HEIGHT}.0));
    bool isKnown = spot == clamp(spot, uPuddleCorner, uPuddleCorner + ${PUDDLE_CELLS - 1}.0);
    if (isKnown && landing < 2.5 && map.r <= map.a + 0.02) {
        vec2 dug = texelFetch(uPuddles, ivec2(spot) & ${PUDDLE_CELLS - 1}, 0).rg;
        landing = dug.r > ${RING_DEPTH.toFixed(4)} ? ${Landing.Water}.0 : landing;
        height += uSolid * min(0.0, dug.g * 255.0 - ${BARE}.0) / ${PIXEL_RISE.toFixed(5)};
    }
    // Mostly peas, some cherries, one in ten a real chunk of ice.
    float size = chance.z < 0.58 ? 2.0 : chance.z < 0.9 ? 3.0 : 4.0;
    float speed = 560.0 + size * 100.0 + more.x * 80.0;
    bool isSnow = (int(texelFetch(uFaces, tile, 0).a * 255.0 + 0.5) & 7) == ${Surface.Snow};
    if (uSolid > 0.5) {
        hailSolid(part, seconds, at, height, landing, size, speed * ${SOLID_PACE.toFixed(2)}, isSnow, more);
        return;
    }
    float falling = ${FALL_HEIGHT}.0 / speed;
    vec2 extent;
    if (seconds < falling) {
        if (part > 0) {
            return;
        }
        float left = falling - seconds;
        at -= uWind * left;
        height += speed * left;
        float trail = 6.0 + size * 5.0;
        float slope = uWind.x / (speed + uWind.y);
        extent = vec2(abs(slope) * trail + size + 1.0, trail + size);
        vAt = vec2(corner.x * extent.x - max(slope, 0.0) * trail, corner.y * extent.y);
        vShape = vec4(size, trail, slope, ${Shape.Stone}.0);
        vec2 pixel = vec2(floor(vAt.x), -vAt.y);
        vAt.y = extent.y - vAt.y;
        vColor = vec4(uLight * vec3(0.93, 0.97, 1.0), 1.0);
        gl_Position = vec4(toClip(floor(lift(at, height)) + pixel), toDepth(at, height, 4.0), 1.0);
        return;
    }
    float age = seconds - falling;
    bool isSoft = landing < 1.5;
    if (part > 0 && part < ${PARTS - 1}) {
        if (part == 1 && age < ${FLASH_SECONDS} && landing < 2.5 && uGentle < 0.5) {
            // One sees the hit itself for a moment.
            extent = vec2(size + 5.0);
            vAt = (corner - 0.5) * extent;
            vShape = vec4(size, 0.0, 0.0, ${Shape.Flash}.0);
            vColor = vec4(uLight, 0.85);
            gl_Position = vec4(toClip(floor(lift(at, height)) + vAt), toDepth(at, height, 5.0), 1.0);
            return;
        }
        // Splinters of mud, crumbs of ice and snow, drops.
        if (age > ${SPLINTER_SECONDS} || (part == 3 && size < 3.0)) {
            return;
        }
        float side = part == 1 ? -1.0 : part == 2 ? 1.0 : more.z - 0.5;
        float up = 80.0 + fract(more.y * float(part * 7)) * 90.0;
        at += vec2(side * (26.0 + more.z * 44.0), (fract(more.x * float(part * 5)) - 0.5) * 30.0) * age;
        height += up * age - ${GRAVITY / 2}.0 * age * age;
        vShape = vec4(1.0, 0.0, 0.0, ${Shape.Splinter}.0);
        vColor = landing > 2.5 ? vec4(0.8, 0.93, 0.98, 0.9) : isSnow ? vec4(0.78, 0.86, 0.95, 0.95) : isSoft ? vec4(0.24, 0.17, 0.09, 1.0) : vec4(0.9, 0.95, 0.98, 0.95);
        vColor.rgb *= uLight;
        extent = vec2(size > 2.5 ? 2.0 : 1.0);
        vAt = corner * extent;
        gl_Position = vec4(toClip(floor(lift(at, height)) + vAt), toDepth(at, height, 5.0), 1.0);
        return;
    }
    if (landing > 2.5) {
        // A ring on the water, the stone is gone.
        float ring = floor(age / 0.09);
        if (ring > 4.5 || part > 0) {
            return;
        }
        float radius = 1.0 + ring * (1.0 + size * 0.45);
        extent = vec2(radius * 2.0 + 1.0, radius + 1.0);
        vAt = (corner - 0.5) * extent;
        vShape = vec4(radius, 0.0, 0.0, ${Shape.Ring}.0);
        vColor = vec4(uLight * vec3(0.8, 0.92, 0.98), 0.85 - ring * 0.16);
        gl_Position = vec4(toClip(floor(lift(at, height)) + vAt * vec2(1.0, uGround.y * 2.0)), toDepth(at, height, 3.0), 1.0);
        return;
    }
    // Grass and snow swallow them after one hop, roads and roofs throw them up again and again.
    float up = isSoft ? 78.0 + 34.0 * more.y : 140.0 + 62.0 * more.y;
    float keep = isSoft ? 0.3 : 0.55;
    float way = 0.0;
    float rise = 0.0;
    float along = (more.z - 0.5) * (isSoft ? 36.0 : 90.0) + uWind.x * 0.12;
    float hop = 0.0;
    for (int i = 0; i < 3; i++) {
        float time = 2.0 * up / ${GRAVITY}.0;
        if (age < hop + time) {
            float now = age - hop;
            way += along * now;
            rise = up * now - ${GRAVITY / 2}.0 * now * now;
            hop = 1e6;
            break;
        }
        way += along * time;
        hop += time;
        up *= keep;
        along *= 0.6;
    }
    float left = ${PERIOD.toFixed(2)} - seconds;
    if (left < 0.25 * more.x || (isSoft && rise <= 0.0 && hop < 1e5 && more.x > 0.6)) {
        return;
    }
    at += vec2(way, way * (more.y - 0.5) * 0.5);
    if (part > 0) {
        // Its shadow stays on the ground and tells how high it is.
        if (rise < 1.5) {
            return;
        }
        extent = vec2(size + 1.0, 2.0);
        vAt = corner * extent;
        vShape = vec4(size, 0.0, 0.0, ${Shape.Shadow}.0);
        vColor = vec4(0.0, 0.0, 0.0, 0.42 - min(0.24, rise * 0.01));
        gl_Position = vec4(toClip(floor(lift(at, height)) + vAt), toDepth(at, height, 2.0), 1.0);
        return;
    }
    height += rise;
    // One more on the right and below for its dark edge.
    extent = vec2(size + 1.0);
    vAt = vec2(corner.x, 1.0 - corner.y) * extent;
    vShape = vec4(size, 0.0, 0.0, ${Shape.Stone}.0);
    vColor = vec4(uLight * vec3(0.97, 0.99, 1.0), 1.0);
    gl_Position = vec4(toClip(floor(lift(at, height)) + vec2(corner.x, -corner.y) * extent + vec2(0.0, 1.0)), toDepth(at, height, 3.0), 1.0);
}`;
const FRAGMENT_SHADER = `
uniform float uPixel;
uniform vec2 uGround;
in vec2 vAt;
flat in vec4 vShape;
flat in vec4 vColor;
out vec4 fragColor;
${DROP_BURST}
/** How much of a point of the screen lies within something round. */
float roundAt(vec2 at, float radius) {
    return clamp((radius - length(at)) * uPixel + 0.5, 0.0, 1.0);
}
void main() {
    vec2 at = floor(vAt);
    float cover = vColor.a;
    vec3 color = vColor.rgb;
    float size = vShape.x;
    int shape = int(vShape.w + 0.5);
    if (shape == ${Shape.Stroke}) {
        // The stone itself, and behind it the way it has come while one looks.
        float behind = clamp(vAt.y / vShape.y, 0.0, 1.0), thin = clamp((size * (1.0 - 0.6 * behind) - abs(vAt.x)) * uPixel + 0.5, 0.0, 1.0);
        cover *= max(roundAt(vAt - vec2(0.0, size), size) * 0.9, thin * clamp(vAt.y * uPixel, 0.0, 1.0) * (1.0 - behind) * (1.0 - behind) * 0.55);
    }
    else if (shape == ${Shape.Pellet}) {
        cover *= roundAt(vAt, size);
        // Milky ice under a bright sky: its lower side is darker.
        color *= mix(vec3(0.6, 0.69, 0.8), vec3(1.0), smoothstep(0.9, -0.4, (vAt.y + vAt.x * 0.5) / size));
    }
    else if (shape == ${Shape.Crumb}) {
        cover *= roundAt(vAt, size);
    }
    else if (shape == ${Shape.Puff} || shape == ${Shape.Shade}) {
        cover *= smoothstep(1.0, 0.1, length(vAt));
    }
    else if (shape == ${Shape.Burst}) {
        float soft = 0.45 / uPixel / vShape.z;
        cover *= max(0.7 * ringAt(vAt, vShape.x, uGround.y, soft), crownAt(vAt, min(vShape.x * 1.6, 1.0), vShape.y, uGround.y, soft));
    }
    else if (shape == ${Shape.Ring}) {
        vec2 away = abs(floor(vAt + 0.5));
        if (abs(away.x + away.y * 2.0 - size) > 0.8) {
            discard;
        }
    }
    else if (shape == ${Shape.Flash}) {
        vec2 away = abs(floor(vAt + 0.5));
        if (min(away.x, away.y) > 0.5 && away.x + away.y > 2.5) {
            discard;
        }
    }
    else if (shape == ${Shape.Stone}) {
        if (vShape.y > 0.0) {
            // From the top of the trail down to the stone.
            float column = at.x + floor(vShape.z * (vShape.y + size - 1.0 - at.y) + 0.5);
            if (column < 0.0 || column >= size) {
                discard;
            }
            if (at.y < vShape.y) {
                // The trail gets thinner to its end.
                float far = 1.0 - at.y / vShape.y;
                if (column >= max(1.0, ceil(size * (1.0 - far) - 0.6))) {
                    discard;
                }
                cover *= far < 0.35 ? 0.62 : far < 0.7 ? 0.4 : 0.2;
            }
            at = vec2(column, at.y - vShape.y);
        }
        if (at.y >= 0.0) {
            bool isEdge = at.x > size - 0.5 || at.y > size - 0.5;
            vec2 middle = abs(at - (size - 1.0) * 0.5);
            // The bigger ones are round.
            bool isCorner = size > 2.5 && middle.x + middle.y > size - 1.6;
            if (isEdge) {
                if (at.x + at.y < 1.5 || at.x + at.y > size * 2.0 - 0.5) {
                    discard;
                }
                color = vec3(0.04, 0.07, 0.12);
                cover = 0.5;
            }
            else if (isCorner) {
                color *= 0.62;
                cover *= 0.7;
            }
            else {
                // Lit from the upper left.
                color *= at.x + at.y > size - 0.5 ? 0.76 : 1.0;
            }
        }
    }
    fragColor = vec4(color * cover, 1.0 - cover);
}`;
/** Hailstones in three sizes. All of it runs on the GPU: how they fall, jump off what they hit and knock pieces out of it. */
export class HailLayer extends QuadLayer {
    private cells: CellTable;
    private time = 0;
    constructor(private view: ViewWindow, private highest: number, shared: Uniforms, renderOrder: number) {
        const cells = new CellTable(shared.uTileCount, CELL);
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                ...shared,
                ...cells.uniforms,
                uTime: { value: 0 },
                uWind: { value: new THREE.Vector2() },
                ...rainAir.uniforms,
            },
            renderOrder,
        });
        this.cells = cells;
    }
    /**
     * @param stones Number of stones for a million pixels of the map
     * @param windX Pixels per second along the plane of the ground, as it is seen
     */
    update(seconds: number, stones: number, windX: number, windY: number): void {
        const { view, uniforms, cells } = this;
        this.time = (this.time + seconds / PERIOD) % CYCLES;
        if (stones <= 0) {
            this.show(0);
            return;
        }
        uniforms.uTime.value = this.time;
        uniforms.uWind.value.set(windX, windY);
        // What is seen falling lands further down and further along with the wind, in a gust as well.
        const { uSolid: { value: isSolid } } = viewFrame.uniforms, longest = (FALL_HEIGHT / SLOWEST) * (isSolid ? GUSTY / SOLID_PACE : 1);
        cells.begin();
        cells.add({
            left: view.centerX - view.halfWidth - MARGIN + Math.min(0, windX * longest),
            right: view.centerX + view.halfWidth + MARGIN + Math.max(0, windX * longest),
            top: view.centerY - view.halfHeight - MARGIN + Math.min(0, windY * longest),
            bottom: view.centerY + view.halfHeight + MARGIN + (FALL_HEIGHT + this.highest) * viewFrame.uniforms.uRise.value + Math.max(0, windY * longest),
        });
        this.show(cells.end(isSolid ? stones * FINER : stones, 1, PARTS));
    }
    dispose(): void {
        super.dispose();
        this.cells.dispose();
    }
}
