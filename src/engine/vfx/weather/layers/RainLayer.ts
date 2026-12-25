import * as THREE from "three";
import { RAIN_AIR, rainAir } from "../../air/wet/RainAir";
import { createSquallShader, squall } from "../../air/wet/Squall";
import { DROP_BURST } from "../../core/dropShader";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { GUST_FRONTS } from "../GustFront";
import { BARE, PUDDLE_CELL_HEIGHT, PUDDLE_CELL_WIDTH, PUDDLE_CELLS, RING_DEPTH } from "../PuddleMap";
import { forSplashPixels, SPLASH_CENTER, SPLASH_FRAMES, SPLASH_HEIGHT, SPLASH_WIDTH } from "../splashArt";
import { HEIGHT_RANGE, Landing } from "../TileMap";
import { CELLS, CellTable } from "./CellTable";
import { MAP_PIXELS, MAP_PLACES, QuadLayer, STROKE, STROKE_SHAPE, type Uniforms } from "./WeatherLayer";
/** Seconds from one drop to the next at the same number, at most, and how long rings and crowns last. */
const PERIOD = 0.72;
const SPLASH_SECONDS = 0.4;
/** Seconds of a frame of the crowns on the ground. */
const CROWN_FRAME = 0.05;
const RING_FRAME = SPLASH_SECONDS / SPLASH_FRAMES;
/** How long the droplets of the 3D view fly, and a blade of grass shines that was hit. */
const CROWN_SECONDS = 0.26;
const SHIVER_SECONDS = 0.17;
/** Pixels above the ground where a drop hits the grass, and share of the drops that also spray there. */
const BLADES = [1, 4] as const;
const SPRAYING = 0.22;
/** What a drop falls on in the 3D view, next to the numbers of `Landing`. */
const ON_GRASS = 0;
/** Pixels a drop can be seen falling. */
const FALL_HEIGHT = 230;
/** Compared to the others, how fast the slowest drops fall. */
const SLOWEST = 0.8 * 0.92;
const MARGIN = 40;
/** Tiles along the edge of a cell. */
const CELL = 4;
/** More drops in the 3D view, where they are thinner. */
const FINER = 1.35;
/** Time starts again after this many periods, so that it stays exact. */
const CYCLES = 1024;
/** Share of the drops that is missing between the gusts of the strongest wind. */
const GAPS = 0.6;
/** The same between the sheets that a gale drives over the land. */
const SHEET_GAPS = 0.72;
/** Tiles against the wind where something can keep the rain off a place, and tiles that it has to come along for one tile down before that is looked at. */
const SHADOWS = [0.7, 1.5, 2.6] as const;
const SLANTING = 0.3;
/** Pixels that those close to the eye are higher than the others. */
const NEAR_HEIGHT = 140;
/** The strongest wind at a place, compared with the usual one: see `windShare` and the gusts. Pixels around a drop for its stroke, its crown and its rings, and those that rotors and explosions carry it further. */
const MOST_BLOWN = 2.8;
const STROKE_ROOM = 60;
const STIRRED_ROOM = 90;
/** Pixels of height that make a tile. */
const TILE_HEIGHT = 256 / PIXEL_RISE;
const VERTEX_SHADER = `
uniform float uTime;
uniform float uPeriod;
uniform vec2 uWind;
uniform vec2 uGround;
uniform float uGustiness;
uniform float uSpeed;
uniform float uGlitter;
uniform vec3 uLight;
uniform sampler2D uNoise;
uniform sampler2D uPuddles;
uniform highp sampler2D uFaces;
uniform vec2 uPuddleCorner;
uniform sampler2D uLandNoise;
in vec2 corner;
out vec2 vAt;
flat out vec4 vShape;
flat out vec4 vColor;
${MAP_PIXELS}
${MAP_PLACES}
${RAIN_AIR}
${createSquallShader("uLandNoise")}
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
/** Whether any of it can be in the picture so many seconds before it lands, whatever the wind there is and whatever stirs the air. */
bool canBeSeen(vec2 at, float height, float left, float speed) {
    if (uTwister.w > 0.0) {
        return true;
    }
    vec2 blown = uWind * left * ${(MOST_BLOWN / 2).toFixed(2)};
    vec2 reach = abs(blown) + ${STROKE_ROOM}.0 + length(uWind) * 0.1 + uStirred * ${STIRRED_ROOM}.0;
    return all(lessThan(abs(toClip(lift(at - blown, height + speed * left))), 1.0 + reach * uPixel * 2.0 / uViewport));
}
void main() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (!enterCell(gl_InstanceID)) {
        return;
    }
    float clock = uTime + float(scatter(uvec3(own, 5u, 9u)).x >> 12u) / 1048576.0;
    float cycle = mod(floor(clock), ${CYCLES}.0);
    float seconds = fract(clock) * uPeriod;
    uvec3 dice = scatter(uvec3(own, uint(cycle), 3u));
    vec3 chance = vec3(dice >> 12u) / 1048576.0;
    // One in twelve falls close to the eye, a third is fine drizzle far behind the rest.
    bool isNear = own % 12u == 0u;
    bool isFar = !isNear && own % 3u == 1u;
    float speed = uSpeed * (isNear ? 1.35 : isFar ? 0.8 : 1.0) * (0.92 + 0.16 * chance.z);
    float falling = ${FALL_HEIGHT}.0 / speed;
    // Nine of ten drops are not to be seen at a moment. Whoever finds that out first saves all the rest: here it is spent already, further down it is beside the picture.
    if (seconds > falling + (isNear ? 0.0 : ${SPLASH_SECONDS.toFixed(3)})) {
        return;
    }
    vec2 place = cell.xy + chance.xy * uCrowd.z;
    vec2 at = fromTile(place);
    ivec2 tile = ivec2(floor(place));
    if (tile.x < 0 || tile.y < 0 || tile.x >= int(uTileCount.x) || tile.y >= int(uTileCount.y)) {
        return;
    }
    vec4 map = texelFetch(uTiles, tile, 0);
    float landing = floor(map.g * 255.0 + 0.5);
    float height = map.r * ${HEIGHT_RANGE.toFixed(1)};
    if (landing < 0.5 || !canBeSeen(at, height + (isNear ? ${NEAR_HEIGHT}.0 : 0.0), max(0.0, falling - seconds), speed)) {
        return;
    }
    vec2 spot = floor(toClassic(at) / vec2(${PUDDLE_CELL_WIDTH}.0, ${PUDDLE_CELL_HEIGHT}.0));
    bool isKnown = spot == clamp(spot, uPuddleCorner, uPuddleCorner + ${PUDDLE_CELLS - 1}.0);
    if (isKnown && landing < 2.5 && map.r <= map.a + 0.02) {
        vec2 dug = texelFetch(uPuddles, ivec2(spot) & ${PUDDLE_CELLS - 1}, 0).rg;
        landing = dug.r > ${RING_DEPTH.toFixed(4)} ? ${Landing.Water}.0 : landing;
        height += uSolid * min(0.0, dug.g * 255.0 - ${BARE}.0) / ${PIXEL_RISE.toFixed(5)};
    }
    // Rings on water last longest. Everywhere else a drop is gone sooner.
    if (uSolid > 0.5 && landing < 2.5 && seconds > falling + (uStirred > 0.5 ? SKIM_SECONDS : ${CROWN_SECONDS.toFixed(3)})) {
        return;
    }
    // A gust drives the rain together, it comes in waves then.
    float gust = gustAt(place);
    float sheet = uSquall.w > 0.0 ? sheetAt(place * 256.0) : 0.5;
    if (fract(chance.z * 61.0) > (1.0 - uGustiness * ${GAPS} * (1.0 - smoothstep(0.08, 0.5, gust))) * (1.0 - uSquall.w * ${SHEET_GAPS} * (1.0 - sheet))) {
        return;
    }
    vec2 wind = uWind * ((uSolid > 0.5 ? windShare(place * 256.0) : 1.0 + uGustiness * (gust - 0.2)) + 0.5 * uSquall.w * (sheet - 0.4));
    // Slanting rain does not get to the ground behind a house or below a cliff that stands in its way.
    vec2 lean = toTile(uWind) * ${TILE_HEIGHT.toFixed(3)} / uSpeed;
    float slant = length(lean);
    if (uSolid > 0.5 && slant > ${SLANTING}) {
        for (int i = 0; i < 3; i++) {
            float way = i == 0 ? ${SHADOWS[0]} : i == 1 ? ${SHADOWS[1]} : ${SHADOWS[2]};
            ivec2 upwind = ivec2(floor(place - lean / slant * way));
            if (upwind.x >= 0 && upwind.y >= 0 && upwind.x < int(uTileCount.x) && upwind.y < int(uTileCount.y)
                && texelFetch(uTiles, upwind, 0).r * ${HEIGHT_RANGE.toFixed(1)} > height + 3.0 + way / slant * ${TILE_HEIGHT.toFixed(3)}) {
                return;
            }
        }
    }
    vec2 pixel;
    float nearer = 4.0;
    if (seconds < falling) {
        float left = falling - seconds;
        at -= wind * left;
        height += speed * left + (isNear ? ${NEAR_HEIGHT}.0 : 0.0);
        vec2 flight = vec2(wind.x, speed * uRise + wind.y);
        float size = floor((isNear ? 26.0 : isFar ? 8.0 : 15.0) * uSpeed / 760.0);
        float width = isNear ? 2.0 : 1.0;
        float slope = flight.x / flight.y;
        vColor = isNear ? vec4(0.859, 0.91, 0.933, 0.72) : isFar ? vec4(0.561, 0.655, 0.72, 0.6) : vec4(0.737, 0.82, 0.867, 0.8);
        if (fract(chance.z * 17.0) < uGlitter * 0.45) {
            // Drops in the sun light up for a moment.
            vColor = mix(vColor, vec4(1.0, 0.96, 0.78, 1.0), step(0.4, fract(chance.x * 31.0 + seconds * 9.0)));
        }
        nearer = isNear ? 400.0 : 4.0;
        if (uSolid > 0.5 && uStirred > 0.5) {
            // Its way is no straight line here: it is drawn from where it was a moment ago.
            float shown = 1.0, before = 1.0, moment = size / speed;
            vec3 now = carryDrop(toWorld(at, height), left, 0.0, chance, shown);
            vec2 seen = toSeen(now);
            vec2 back = toSeen(carryDrop(toWorld(at - wind * moment, height + speed * moment), left + moment, moment, chance, before)) - seen;
            if (shown < 0.04) {
                return;
            }
            width *= clamp(1.3 / uPixel, 0.28, 1.0);
            back *= min(1.0, 4.0 * size / max(length(back), 0.001));
            pixel = toStroke(corner, back, width, vAt);
            vShape = vec4(0.0, length(back), width, -2.0);
            vColor = vec4(vColor.rgb * uLight, min(1.0, vColor.a * shown));
            gl_Position = vec4(toClip(seen + pixel), toDepth(fromTile(now.xz / 256.0), now.y / ${PIXEL_RISE.toFixed(5)}, nearer), 1.0);
            return;
        }
        if (uSolid > 0.5) {
            vec2 back = -flight * size / speed;
            width *= clamp(1.3 / uPixel, 0.28, 1.0);
            pixel = toStroke(corner, back, width, vAt);
            vShape = vec4(0.0, length(back), width, -2.0);
            vColor.rgb *= uLight;
            gl_Position = vec4(toClip(lift(at, height) + pixel), toDepth(at, height, nearer), 1.0);
            return;
        }
        pixel = vec2(
            corner.x * (abs(slope) * (size + 1.0) + width + 1.0) - max(slope, 0.0) * size,
            corner.y * size);
        vShape = vec4(slope, size, width, -1.0);
        vAt = pixel;
        pixel = vec2(floor(pixel.x), -pixel.y);
    }
    else {
        float age = seconds - falling;
        if (uSolid > 0.5 && uStirred > 0.5) {
            float shown = 1.0;
            vec3 place3 = toWorld(at, height);
            carryDrop(place3, 0.0, 0.0, chance, shown);
            vec2 skim = skimAt(place3.xz);
            float rush = length(skim);
            if (shown < 0.5) {
                return;
            }
            if (rush > 260.0) {
                // The wash of a rotor does not let it land: it runs over the ground, a hand above it, until it is spent.
                float spent = age / min(SKIM_SECONDS, uPeriod - falling);
                if (spent >= 1.0 || isNear) {
                    return;
                }
                float gone = SKIM_SECONDS * (1.0 - exp(-2.2 * spent)) / 2.2;
                vec3 now = place3 + vec3(skim.x * gone, 7.0 + 60.0 * chance.y * spent * (1.0 - 0.6 * spent), skim.y * gone);
                vec2 seen = toSeen(now), back = toSeen(now - vec3(skim.x, 14.0, skim.y) * 0.026 * (1.0 - 0.6 * spent)) - seen;
                float width = clamp(1.3 / uPixel, 0.28, 1.0);
                pixel = toStroke(corner, back, width, vAt);
                vShape = vec4(0.0, length(back), width, -2.0);
                vColor = vec4(vec3(0.8, 0.87, 0.91) * uLight, 0.75 * min(1.0, rush / 700.0) * (1.0 - spent * spent));
                gl_Position = vec4(toClip(seen + pixel), toDepth(fromTile(now.xz / 256.0), now.y / ${PIXEL_RISE.toFixed(5)}, nearer), 1.0);
                return;
            }
        }
        if (uSolid > 0.5) {
            float seed = chance.x * 97.0 + chance.y * 31.0;
            if (landing < 1.5) {
                int face = int(texelFetch(uFaces, tile, 0).a * 255.0 + 0.5) & 7;
                if (face == ${Surface.Snow}) {
                    return;
                }
                if (face == ${Surface.Grass}) {
                    landing = ${ON_GRASS}.0;
                    height += mix(${BLADES[0]}.0, ${BLADES[1]}.0, fract(seed * 0.173));
                }
            }
            bool isAwash = landing > 2.5, isSwallowed = landing < 0.5 && fract(seed * 0.377) > ${SPRAYING};
            age /= isAwash ? min(${SPLASH_SECONDS.toFixed(3)}, uPeriod - falling) : isSwallowed ? ${SHIVER_SECONDS.toFixed(3)} : ${CROWN_SECONDS.toFixed(3)};
            if (isNear || age >= 1.0 || (isFar && isAwash)) {
                return;
            }
            vAt = (corner * 2.0 - 1.0) * (isAwash ? vec2(6.2, 6.2 * uGround.y + 1.6) : isSwallowed ? vec2(1.6) : vec2(3.2, 2.5)) - vec2(0.0, isAwash || isSwallowed ? 0.0 : 0.7);
            vShape = vec4(age, isSwallowed ? -1.0 : landing, seed, -3.0);
            // Earth and grass keep most of the water.
            vColor = vec4((landing < 0.5 ? vec3(0.83, 0.93, 0.8) : vec3(0.84, 0.9, 0.93)) * uLight, landing > 1.5 ? 0.95 : isSwallowed ? 0.62 : 0.6);
            gl_Position = vec4(toClip(lift(at, height) + vAt), toDepth(at, height, nearer), 1.0);
            return;
        }
        float frame = floor(age / (landing > 2.5 ? ${RING_FRAME.toFixed(3)} : ${CROWN_FRAME.toFixed(3)}));
        if (isNear || frame > ${SPLASH_FRAMES - 1}.5 || (isFar && frame > 1.5)) {
            return;
        }
        vAt = corner * vec2(${SPLASH_WIDTH}.0, ${SPLASH_HEIGHT}.0);
        vShape = vec4(frame * ${SPLASH_WIDTH}.0, (landing - 1.0) * ${SPLASH_HEIGHT}.0, 0.0, 1.0);
        vColor = landing > 2.5 ? vec4(0.663, 0.871, 0.969, 0.8) : vec4(0.859, 0.91, 0.933, landing > 1.5 ? 0.75 : 0.6);
        // Rings are round on the ground, crowns stand on it.
        pixel = (vAt - vec2(${Math.floor(SPLASH_WIDTH / 2)}.0, ${SPLASH_CENTER}.0)) * vec2(1.0, landing > 2.5 ? uGround.y * 2.0 : uRise) * pointSize();
    }
    vColor.rgb *= uLight;
    gl_Position = vec4(toClip(toGrid(lift(at, height)) + pixel), toDepth(at, height, nearer), 1.0);
}`;
const FRAGMENT_SHADER = `
uniform sampler2D uSplashes;
uniform float uPixel;
uniform vec2 uGround;
in vec2 vAt;
flat in vec4 vShape;
flat in vec4 vColor;
out vec4 fragColor;
${STROKE}
${DROP_BURST}
void main() {
    float strength;
    vec2 at = floor(vAt);
    if (vShape.w < -2.5) {
        float soft = 0.45 / uPixel;
        if (vShape.y < -0.5) {
            strength = shiverAt(vAt, vShape.x, vShape.z, soft);
        }
        else {
            // Deep water shows wide rings, the film on a road a small quick one, earth none.
            strength = vShape.y > 2.5 ? 0.6 * ringAt(vAt, vShape.x, uGround.y, soft) : vShape.y > 1.5 ? 0.85 * ringAt(vAt * 2.4, vShape.x, uGround.y, soft * 2.4) : 0.0;
            strength = max(strength, vShape.y > 1.5 ? crownAt(vAt, min(vShape.x * (vShape.y > 2.5 ? 1.6 : 1.0), 1.0), vShape.z, uGround.y, soft * 1.25)
                : crownAt(vAt * 1.5, vShape.x, vShape.z, uGround.y, soft * 1.5));
        }
        if (strength < 0.02) {
            discard;
        }
    }
    else if (vShape.w < -1.5) {
        strength = strokeAt(vAt, vShape.z, vShape.y) * mix(1.0, 0.3, clamp(vAt.y / vShape.y, 0.0, 1.0));
    }
    else if (vShape.w < 0.0) {
        float column = at.x - floor(-vShape.x * at.y + 0.5);
        if (column < 0.0 || column >= max(vShape.z, abs(vShape.x))) {
            discard;
        }
        float along = at.y / vShape.y;
        strength = along < 0.3 ? 1.0 : along < 0.65 ? 0.7 : 0.4;
    }
    else {
        strength = texelFetch(uSplashes, ivec2(vShape.xy + at), 0).r;
        if (strength < 0.1) {
            discard;
        }
    }
    strength *= vColor.a;
    fragColor = vec4(vColor.rgb * strength, 1.0 - strength);
}`;
/** Falling drops and what they do where they land. All of it runs on the GPU, one instance is one drop. */
export class RainLayer extends QuadLayer {
    private splashes: THREE.DataTexture;
    private cells: CellTable;
    private time = 0;
    constructor(private view: ViewWindow, private highest: number, shared: Uniforms, renderOrder: number) {
        const splashes = createSplashTexture(), cells = new CellTable(shared.uTileCount, CELL);
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                ...shared,
                ...cells.uniforms,
                uSplashes: { value: splashes },
                uTime: { value: 0 },
                uPeriod: { value: PERIOD },
                uWind: { value: new THREE.Vector2() },
                uGustiness: { value: 0 },
                uSpeed: { value: 1 },
                uGlitter: { value: 0 },
                ...rainAir.uniforms,
                ...squall.uniforms,
            },
            renderOrder,
        });
        this.splashes = splashes;
        this.cells = cells;
    }
    /**
     * @param drops Number of drops for a million pixels of the map
     * @param speed Pixels per second
     * @param windX Pixels per second along the plane of the ground, as it is seen, without gusts
     * @param gusts How much stronger the wind gets in a gust, 0 to 1
     * @param glitter 0 to 1, sun on the drops
     */
    update(seconds: number, drops: number, speed: number, windX: number, windY: number, gusts: number, glitter: number): void {
        const { view, cells, uniforms } = this;
        const { uRise: { value: rise }, uSolid: { value: isSolid } } = viewFrame.uniforms;
        // As soon as the slowest one is gone, the next may fall: a number that waits costs as much as one that is seen.
        const period = uniforms.uPeriod.value = isSolid ? Math.min(PERIOD, FALL_HEIGHT / speed / SLOWEST + CROWN_SECONDS) : PERIOD;
        this.time = (this.time + seconds / period) % CYCLES;
        uniforms.uTime.value = this.time;
        uniforms.uWind.value.set(windX, windY);
        uniforms.uGustiness.value = gusts;
        uniforms.uSpeed.value = speed;
        uniforms.uGlitter.value = glitter;
        if (drops <= 0) {
            this.show(0);
            return;
        }
        // What is seen falling lands further down and further along with the wind.
        const longest = (FALL_HEIGHT / speed / SLOWEST) * (1 + gusts);
        cells.begin();
        cells.add({
            left: view.centerX - view.halfWidth - MARGIN + Math.min(0, windX * longest),
            right: view.centerX + view.halfWidth + MARGIN + Math.max(0, windX * longest),
            top: view.centerY - view.halfHeight - MARGIN + Math.min(0, windY * longest),
            bottom: view.centerY + view.halfHeight + MARGIN + (FALL_HEIGHT + this.highest) * rise + Math.max(0, windY * longest),
        });
        this.show(cells.end((isSolid ? drops * FINER : drops) * period / PERIOD));
    }
    dispose(): void {
        super.dispose();
        this.cells.dispose();
        this.splashes.dispose();
    }
}
/** The pictures of `splashArt` below each other, in the order of `Landing`. */
function createSplashTexture(): THREE.DataTexture {
    const width = SPLASH_WIDTH * SPLASH_FRAMES;
    const height = SPLASH_HEIGHT * 3;
    const data = new Uint8Array(width * height);
    for (const landing of [Landing.Soft, Landing.Hard, Landing.Water] as const) {
        forSplashPixels(landing, (frame, x, y, light) => {
            data[frame * SPLASH_WIDTH + x + ((landing - 1) * SPLASH_HEIGHT + y) * width] = 40 + 72 * light;
        });
    }
    const texture = new THREE.DataTexture(data, width, height, THREE.RedFormat, THREE.UnsignedByteType);
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
}
