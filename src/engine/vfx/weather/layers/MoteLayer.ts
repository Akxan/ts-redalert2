import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { FLAKE_AIR } from "../../snow/flakeAir";
import { landAir } from "../../terrain/paint/LandAir";
import { GUST_FRONTS } from "../GustFront";
import { HEIGHT_RANGE } from "../TileMap";
import { CELLS, CellTable } from "./CellTable";
import { MAP_PIXELS, MAP_PLACES, QuadLayer, STROKE_SHAPE, toGlsl, type Tone, type Uniforms } from "./WeatherLayer";
const MARGIN = 30;
/** Every mote has its own pace in steps of 1/8, so that all sums can start again after 8 rounds. */
const PACES = 8;
/**
 * They float in groups, each with its own pace in these steps. The last group is close to the eye, that is every seventh
 * mote, and seems to fly faster.
 */
const GROUPS = [6, 7, 8, 9, 10, 11, 12] as const;
const NEAR_GROUP = GROUPS.length - 1;
/** Slowest pace at which those close to the eye fall, and how many there are above it. */
const NEAR_FALL = [10, 6] as const;
/** Tiles along the edge of a cell. */
const CELL = 8;
/** Tiles after which the drift starts again: all groups have come to a cell with the same number then. */
const DRIFT_ROUND = CELL * 64 * PACES;
/** More of them in the 3D view, where they are finer. */
const FINER = 1.8;
/** Seconds that a flake in fast air is smeared over. */
const SMEARED = 0.045;
/** Pixels around a flake for its soft edge, however it is seen. The strokes of fast ones are longer. */
const BESIDE = 24;
const VERTEX_SHADER = `
uniform float uSunk;
uniform float uSway;
uniform float uCeiling;
uniform vec4 uStyle;
uniform vec2 uDash;
/** Direction in which they are seen to fly. */
uniform vec2 uFlight;
uniform float uWaves;
uniform vec3 uLight;
uniform sampler2D uNoise;
in vec2 corner;
out vec2 vAt;
/**
 * Size, length and slope of a stroke, and whether a flake is seen from the side or a stroke flies to the left. In the 3D
 * view: radius, soft edge and cover of a flake and -1, or width, length and cover of a stroke and -2.
 */
flat out vec4 vShape;
flat out vec3 vColor;
const vec3 TONES[4] = vec3[4](TONE_LIST);
${MAP_PIXELS}
${MAP_PLACES}
${CELLS}
${STROKE_SHAPE}
${GUST_FRONTS}
${FLAKE_AIR}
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
    uint group = uint(cell.w + 0.5);
    vec3 chance = vec3(scatter(uvec3(own, 11u + group, 3u)) >> 12u) / 1048576.0;
    vec2 dice = vec2(scatter(uvec3(own, 7u + group, 5u)).xy >> 12u) / 1048576.0;
    bool isNear = group == ${NEAR_GROUP}u;
    bool isBig = fract(dice.y * 37.0) < 0.5;
    float pace = (cell.w + ${GROUPS[0]}.0) / ${PACES}.0;
    float fall = isNear ? floor(${NEAR_FALL[0]}.0 + dice.x * ${NEAR_FALL[1]}.0) / ${PACES}.0 : pace;
    // They swing along the map and not along the screen.
    float swing = sin((uSway * pace + dice.y) * 6.2832) * uStyle.x / 60.0;
    float nod = sin((uSway * pace * 2.0 + dice.x) * 6.2832) * uStyle.x * 0.01;
    vec2 place = cell.xy + chance.xy * uCrowd.z + vec2(nod + swing, nod - swing);
    float height = fract(chance.z - uSunk * fall) * uCeiling;
    ivec2 tile = ivec2(floor(place));
    if (tile.x < 0 || tile.y < 0 || tile.x >= int(uTileCount.x) || tile.y >= int(uTileCount.y)) {
        return;
    }
    vec4 map = texelFetch(uTiles, tile, 0);
    // Between the tiles too, so that the wind lifts them smoothly over a cliff.
    float level = textureLod(uTiles, place / uTileCount, 0.0).a * ${HEIGHT_RANGE.toFixed(1)} + height;
    float left = level - map.r * ${HEIGHT_RANGE.toFixed(1)};
    // Those beside the picture need no more than this, unless something carries them into it.
    if (uRushCount == 0 && any(greaterThan(abs(toClip(lift(fromTile(place), level))), 1.0 + (${BESIDE}.0 + uStyle.w * abs(uDash.x)) * uPixel * 2.0 / uViewport))) {
        return;
    }
    // The wind drives them together to waves with clear gaps between.
    float rest = uWaves > 0.0 ? (1.0 - uWaves * (1.0 - smoothstep(0.06, 0.42, gustAt(place))) - fract(dice.x * 7.0)) * 14.0 : 9.0;
    if (map.g == 0.0 || left < 0.0 || rest < 0.0) {
        return;
    }
    // Rotors and explosions take it along.
    float shown = 1.0;
    vec2 blown = vec2(0.0);
    if (uSolid > 0.5 && uRushCount > 0) {
        float before = 1.0;
        vec3 calm = vec3(place.x * 256.0, level * ${PIXEL_RISE.toFixed(5)}, place.y * 256.0);
        vec3 there = flakeAt(calm, dice, 0.0, shown), was = flakeAt(calm, dice, ${SMEARED}, before);
        if (shown < 0.03) {
            return;
        }
        place = there.xz / 256.0;
        level = there.y / ${PIXEL_RISE.toFixed(5)};
        float over = level - textureLod(uTiles, place / uTileCount, 0.0).a * ${HEIGHT_RANGE.toFixed(1)};
        if (over < 0.0) {
            return;
        }
        left = there == calm ? left : max(over, 3.0);
        blown = lift(fromTile(was.xz / 256.0), was.y / ${PIXEL_RISE.toFixed(5)}) - lift(fromTile(place), level);
    }
    vec2 at = fromTile(place);
    float size = isNear ? uStyle.w : isBig ? uStyle.z : uStyle.y;
    // The faster one flies, the longer is the stroke that is seen of it.
    float dash = abs(uDash.x) * (0.55 + 0.45 * pace);
    vColor = uLight * TONES[isNear ? 3 : int(floor(dice.y * 3.0))];
    float depth = toDepth(at, level, isNear ? 60.0 : 3.0);
    if (uSolid > 0.5) {
        // Fine soft dots that grow less than the picture does. They fade in at the top and just before they land.
        float radius = (0.55 + 0.6 * size) * sqrt(uPixel * 0.25) / uPixel;
        float cover = clamp(min(rest, min(left * 0.25, (uCeiling - height) * 0.1)), 0.0, 1.0) * shown;
        vec2 pixel;
        float gone = length(blown);
        if (gone > radius * 1.5) {
            // The air whirls it along: a stroke in the direction in which it flies right here.
            float wide = max(radius * 2.6, 1.2 / uPixel), far = min(gone, radius * 26.0);
            pixel = toStroke(corner, blown / gone * far, wide, vAt);
            vShape = vec4(wide, far, cover * (isNear ? 0.5 : 0.95) * min(1.0, radius * 2.8 / wide), -2.0);
        }
        else if (dash > 0.0) {
            // The air is full of eddies: none flies exactly like the next, and none is smeared as far.
            vec2 way = normalize(uFlight + vec2(-uFlight.y, uFlight.x) * ((dice.x - 0.5) * 0.55 + (chance.y - 0.5) * 0.35));
            float far = radius * 2.0 + size * dash * (0.08 + 0.42 * fract(dice.y * 13.0));
            float wide = max(radius * 2.8, 1.2 / uPixel);
            pixel = toStroke(corner, -way * far, wide, vAt);
            vShape = vec4(wide, far, cover * (isNear ? 0.5 : 0.95) * min(1.0, radius * 2.8 / wide), -2.0);
        }
        else {
            // Those close to the eye are out of focus. All glitter a little while they turn.
            float soft = isNear ? radius * 1.1 : 1.0 / uPixel;
            cover *= (isNear ? 0.66 : 0.95) * (0.82 + 0.18 * sin((uSway * pace * 3.0 + dice.y) * 6.2832));
            pixel = vAt = (corner * 2.0 - 1.0) * (radius + soft * 0.5 + 0.5 / uPixel);
            vShape = vec4(radius, soft, cover, -1.0);
        }
        gl_Position = vec4(toClip(lift(at, level) + pixel), depth, 1.0);
        return;
    }
    // All shrink just before they land.
    size = min(size, 1.0 + floor(min(rest, left / 4.0)));
    vShape = vec4(size, dash, uDash.y, dash > 0.0 ? step(uDash.x, 0.0) : step(0.5, fract(uSway * pace * 3.0 + dice.y)));
    vec2 extent = vec2(size + 1.0 + dash * size, size + 1.0 + abs(uDash.y) * dash * size);
    vAt = corner * extent;
    vec2 pixel = vAt - vec2(0.0, uDash.y < 0.0 ? extent.y - size - 1.0 : 0.0);
    vAt.y = pixel.y;
    gl_Position = vec4(toClip(floor(lift(at, level)) + pixel), depth, 1.0);
}`;
const FRAGMENT_SHADER = `
uniform float uPixel;
in vec2 vAt;
flat in vec4 vShape;
flat in vec3 vColor;
out vec4 fragColor;
float smear(vec2 at, float wide, float far) {
    float margin = 0.5 / uPixel, across = clamp(abs(at.x) / (wide * 0.5 + margin), 0.0, 1.0), along = clamp((at.y + margin) / (far + 2.0 * margin), 0.0, 1.0);
    float body = 1.0 - across * across, ends = min(along / 0.35, (1.0 - along) / 0.5);
    return body * body * smoothstep(0.0, 1.0, ends);
}
void main() {
    if (vShape.w < -0.5) {
        float cover = vShape.z * (vShape.w < -1.5
            // Too fast for the eye: smeared along its way, without an edge anywhere.
            ? smear(vAt, vShape.x, vShape.y)
            : clamp((vShape.x - length(vAt)) / vShape.y + 0.5, 0.0, 1.0));
        fragColor = vec4(vColor * cover, 1.0 - cover);
        return;
    }
    vec2 at = floor(vAt);
    float size = vShape.x;
    if (vShape.y > 0.0) {
        // A grain or flake that is too fast for the eye: a stroke that is brightest at its head.
        float row = at.y - floor(at.x * vShape.z + 0.5);
        float reach = size + vShape.y * size;
        if (row < 0.0 || row >= max(1.0, floor(size * 0.6)) || at.x >= reach) {
            discard;
        }
        float behind = (vShape.w > 0.5 ? at.x : reach - 1.0 - at.x) / reach;
        float strength = behind < 0.4 ? 0.92 : behind < 0.72 ? 0.62 : 0.34;
        fragColor = vec4(vColor * strength, 1.0 - strength);
        return;
    }
    // Flakes turn while they fall, every other moment they are seen from the side.
    vec2 extent = vec2(size > 1.5 ? size - vShape.w : size, size);
    vec2 away = abs(at - (extent - 1.0) * 0.5);
    bool isBody = away.x < extent.x * 0.5 && away.y < extent.y * 0.5 &&
        (extent.x < 2.5 || away.x + away.y < (extent.x + extent.y) * 0.5 - 1.4);
    if (isBody) {
        fragColor = vec4(vColor, 0.0);
    }
    else if (size > 1.5 && at.y >= size && at.x >= 1.0 && at.x <= extent.x - (size > 3.5 ? 1.0 : 0.0)) {
        fragColor = vec4(0.0, 0.0, 0.0, 0.74);
    }
    else {
        discard;
    }
}`;
export interface MoteStyle {
    /** Dark to light, the last one for those close to the eye. */
    tones: readonly [Tone, Tone, Tone, Tone];
    /** Pixels above the ground where they come into view. */
    ceiling: number;
    /** Pixels they swing to both sides. */
    sway: number;
    /** Edge length in pixels: small, middle, close to the eye. */
    sizes: readonly [number, number, number];
}
/**
 * Small things that float with the wind: snow flakes, grains of sand. One instance each, moved by the GPU. They belong to
 * the map: they stay where they are when the camera walks around it.
 */
export class MoteLayer extends QuadLayer {
    private cells: CellTable;
    /** Tiles that the wind has carried them, at pace 1. */
    private driftX = 0;
    private driftZ = 0;
    private sunk = 0;
    private swayed = 0;
    constructor(private view: ViewWindow, private highest: number, private style: MoteStyle, shared: Uniforms, renderOrder: number) {
        const cells = new CellTable(shared.uTileCount, CELL);
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            defines: { TONE_LIST: toGlsl(style.tones) },
            uniforms: {
                ...shared,
                ...cells.uniforms,
                ...landAir.uniforms,
                uSunk: { value: 0 },
                uSway: { value: 0 },
                uCeiling: { value: style.ceiling },
                uStyle: { value: new THREE.Vector4(style.sway, ...style.sizes) },
                uDash: { value: new THREE.Vector2() },
                uFlight: { value: new THREE.Vector2(0, 1) },
                uWaves: { value: 0 },
            },
            renderOrder,
        });
        this.cells = cells;
    }
    /**
     * @param motes Number for a million pixels of the map
     * @param fall Pixels per second
     * @param windX World units per second
     * @param dash Length of a stroke, relative to the size. 0 draws dots.
     * @param waves 0 to 1, how much thinner they fly between the gusts
     */
    update(seconds: number, motes: number, fall: number, windX: number, windZ: number, dash: number, waves: number = 0): void {
        const { view, uniforms, style, cells } = this;
        this.driftX = (this.driftX + (windX * seconds) / Coords.LEPTONS_PER_TILE) % DRIFT_ROUND;
        this.driftZ = (this.driftZ + (windZ * seconds) / Coords.LEPTONS_PER_TILE) % DRIFT_ROUND;
        this.sunk = (this.sunk + (fall * seconds) / style.ceiling) % PACES;
        this.swayed = (this.swayed + seconds * 0.4) % PACES;
        if (motes <= 0) {
            this.show(0);
            return;
        }
        uniforms.uSunk.value = this.sunk;
        uniforms.uWaves.value = waves;
        uniforms.uSway.value = this.swayed;
        const { uRise: { value: rise } } = viewFrame.uniforms;
        const seenX = viewFrame.toScreenX(windX, windZ), seenY = viewFrame.toScreenY(windX, 0, windZ);
        // Without a direction to the side it would be a dot.
        const side = seenX < 0 ? -1 : 1;
        uniforms.uDash.value.set(dash * side, Math.max(-1, Math.min(1, ((seenY + fall) * side) / (Math.abs(seenX) + 1))));
        uniforms.uFlight.value.set(seenX, seenY + fall * rise).normalize();
        const seen = {
            left: view.centerX - view.halfWidth - MARGIN,
            right: view.centerX + view.halfWidth + MARGIN,
            top: view.centerY - view.halfHeight - MARGIN,
            bottom: view.centerY + view.halfHeight + MARGIN + (style.ceiling + this.highest) * rise,
        };
        cells.begin();
        GROUPS.forEach((steps, group) => cells.add(seen, (this.driftX * steps) / PACES, (this.driftZ * steps) / PACES, group));
        this.show(cells.end(viewFrame.isSolid ? motes * FINER : motes, GROUPS.length));
    }
    dispose(): void {
        super.dispose();
        this.cells.dispose();
    }
}
