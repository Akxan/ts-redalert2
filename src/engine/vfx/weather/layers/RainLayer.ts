import * as THREE from "three";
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
/** Seconds from one drop to the next at the same number, and how long rings and crowns last. */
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
const VERTEX_SHADER = `
uniform float uTime;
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
in vec2 corner;
out vec2 vAt;
flat out vec4 vShape;
flat out vec4 vColor;
${MAP_PIXELS}
${MAP_PLACES}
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
void main() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (!enterCell(gl_InstanceID)) {
        return;
    }
    float clock = uTime + float(scatter(uvec3(own, 5u, 9u)).x >> 12u) / 1048576.0;
    float cycle = mod(floor(clock), ${CYCLES}.0);
    float seconds = fract(clock) * ${PERIOD};
    uvec3 dice = scatter(uvec3(own, uint(cycle), 3u));
    vec3 chance = vec3(dice >> 12u) / 1048576.0;
    vec2 place = cell.xy + chance.xy * uCrowd.z;
    vec2 at = fromTile(place);
    ivec2 tile = ivec2(floor(place));
    if (tile.x < 0 || tile.y < 0 || tile.x >= int(uTileCount.x) || tile.y >= int(uTileCount.y)) {
        return;
    }
    vec4 map = texelFetch(uTiles, tile, 0);
    float landing = floor(map.g * 255.0 + 0.5);
    float height = map.r * ${HEIGHT_RANGE.toFixed(1)};
    // A gust drives the rain together, it comes in waves then.
    float gust = gustAt(place);
    if (landing < 0.5 || fract(chance.z * 61.0) > 1.0 - uGustiness * ${GAPS} * (1.0 - smoothstep(0.08, 0.5, gust))) {
        return;
    }
    vec2 wind = uWind * (1.0 + uGustiness * (gust - 0.2));
    vec2 spot = floor(toClassic(at) / vec2(${PUDDLE_CELL_WIDTH}.0, ${PUDDLE_CELL_HEIGHT}.0));
    bool isKnown = spot == clamp(spot, uPuddleCorner, uPuddleCorner + ${PUDDLE_CELLS - 1}.0);
    if (isKnown && landing < 2.5 && map.r <= map.a + 0.02) {
        vec2 dug = texelFetch(uPuddles, ivec2(spot) & ${PUDDLE_CELLS - 1}, 0).rg;
        landing = dug.r > ${RING_DEPTH.toFixed(4)} ? ${Landing.Water}.0 : landing;
        height += uSolid * min(0.0, dug.g * 255.0 - ${BARE}.0) / ${PIXEL_RISE.toFixed(5)};
    }
    // One in twelve falls close to the eye, a third is fine drizzle far behind the rest.
    bool isNear = own % 12u == 0u;
    bool isFar = !isNear && own % 3u == 1u;
    float speed = uSpeed * (isNear ? 1.35 : isFar ? 0.8 : 1.0) * (0.92 + 0.16 * chance.z);
    float falling = ${FALL_HEIGHT}.0 / speed;
    vec2 pixel;
    float nearer = 4.0;
    if (seconds < falling) {
        float left = falling - seconds;
        at -= wind * left;
        height += speed * left + (isNear ? 140.0 : 0.0);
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
            age /= isAwash ? ${SPLASH_SECONDS.toFixed(3)} : isSwallowed ? ${SHIVER_SECONDS.toFixed(3)} : ${CROWN_SECONDS.toFixed(3)};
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
                uWind: { value: new THREE.Vector2() },
                uGustiness: { value: 0 },
                uSpeed: { value: 1 },
                uGlitter: { value: 0 },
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
        this.time = (this.time + seconds / PERIOD) % CYCLES;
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
        const { uRise: { value: rise }, uSolid: { value: isSolid } } = viewFrame.uniforms, longest = (FALL_HEIGHT / speed / SLOWEST) * (1 + gusts);
        cells.begin();
        cells.add({
            left: view.centerX - view.halfWidth - MARGIN + Math.min(0, windX * longest),
            right: view.centerX + view.halfWidth + MARGIN + Math.max(0, windX * longest),
            top: view.centerY - view.halfHeight - MARGIN + Math.min(0, windY * longest),
            bottom: view.centerY + view.halfHeight + MARGIN + (FALL_HEIGHT + this.highest) * rise + Math.max(0, windY * longest),
        });
        this.show(cells.end(isSolid ? drops * FINER : drops));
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
