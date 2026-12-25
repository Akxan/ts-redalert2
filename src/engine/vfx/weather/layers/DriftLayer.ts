import * as THREE from "three";
import { VEIL_INPUT, type Veil } from "@/engine/view3d/pipeline/Veil";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { FIELD_SIZE } from "../FogField";
import { GUST_FRONTS } from "../GustFront";
import { BlanketLayer } from "./BlanketLayer";
import { BAYER, MAP_PLANE, toGlsl, type Tone, type Uniforms } from "./WeatherLayer";
/** Pixels until the pattern of the gusts, the broad and the fine streaks repeats, along the wind and across it. */
const GUSTS = [2300, 1500] as const;
const BROAD = [2100, 900] as const;
const FINE = [1300, 250] as const;
/**
 * The same for the 3D view, where pixels are 12 cm of ground: how the wind bends, clouds of dust, their lumps, and the
 * streamers that wind between them. Each with the share of the wind it runs with, so that no cloud keeps its shape.
 */
const BENDS = [900, 760, 0.5] as const;
const CLOUDS = [640, 380, 0.62] as const;
const CLUMPS = [230, 150, 0.8] as const;
const STREAMERS = [820, 460, 1] as const;
/** Pixels the wind bends to both sides, in long and in short waves. Every bend is a smooth one, or the streamers would curl like marble. */
const BEND_WIDTH = [17, 5] as const;
/** What a storm tears off the crests of the sea. */
const SPRAY: Tone = [0.74, 0.85, 0.9];
const SPRAY_COVER = 0.3;
/** Cosine of the angle the wind can turn before the streaks follow. */
const SAME_WAY = 0.94;
/** Change of the amount per second. */
const FADE_RATE = 0.8;
/** Below this amount the streaks get fainter too, single bright lines would look like scratches. */
const FAINT_AMOUNT = 0.25;
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform sampler2D uHoles;
uniform vec2 uHoleShift;
uniform vec2 uTileCount;
uniform vec3 uLight;
uniform vec4 uAxis;
uniform vec3 uTravel;
uniform float uAmount;
uniform vec2 uCover;
uniform vec4 uRun;
uniform float uSpray;
uniform highp sampler2D uDepth;
${VEIL_INPUT}
in vec2 vMap;
in vec2 vTile;
in float vGather;
out vec4 fragColor;
const vec3 TONES[3] = vec3[3](TONE_LIST);
${BAYER}
${MAP_PLANE}
#ifdef LOOSE_LIST
uniform highp sampler2D uFaces;
const float LOOSE[7] = float[7](LOOSE_LIST);
${GUST_FRONTS}
int faceAt(ivec2 tile) {
    return min(6, int(texelFetch(uFaces, clamp(tile, ivec2(0), ivec2(uTileCount) - 1), 0).a * 255.0 + 0.5) & 7);
}
float looseAt(ivec2 tile) {
    return LOOSE[faceAt(tile)];
}
/** What the wind can take there, and whether it is water. */
vec2 groundAt(ivec2 tile) {
    int face = faceAt(tile);
    return vec2(LOOSE[face], face == 6 ? 1.0 : 0.0);
}
#endif
/**
 * The 3D view: clouds of dust that roll low over the ground, and streamers that wind through them like snakes. All of it
 * is soft and thin enough to see through, over the sea it is spray.
 */
void driftSolid() {
    // Whatever sticks out of it hides it, a veil has no depth of its own.
    if (gl_FragCoord.z > texelFetch(uDepth, seenAt(), 0).r) {
        discard;
    }
    vec2 place = toPlaneOf(vMap, vTile);
    vec2 run = vec2(dot(place, uAxis.xy), dot(place, uAxis.zw));
    vec2 loose = vec2(1.0, 0.0);
#ifdef LOOSE_LIST
    // Tiles are squares, what lies on them is not.
    vec2 spot = vTile + (textureLod(uNoise, vTile / 9.0, 0.0).rg - 0.5) * 1.5 - 0.5, part = fract(spot);
    ivec2 corner = ivec2(floor(spot));
    loose = mix(mix(groundAt(corner), groundAt(corner + ivec2(1, 0)), part.x), mix(groundAt(corner + ivec2(0, 1)), groundAt(corner + 1), part.x), part.y);
    float gust = gustAt(vTile);
#else
    float gust = textureLod(uNoise, run / vec2(${GUSTS.map((size) => `${size}.0`).join(", ")}) - vec2(uTravel.x, 0.0), 0.0).r;
#endif
    float holes = textureLod(uHoles, (vTile - uHoleShift) / ${FIELD_SIZE}.0, 0.0).r * 1.3;
    float force = clamp(uAmount - 0.5 + gust - holes, 0.0, 1.0) * loose.x, spray = clamp(uSpray * (0.35 + gust) - holes, 0.0, 1.0) * loose.y;
    if (force + spray < 0.01) {
        discard;
    }
    float turn = (run.x / ${BENDS[0]}.0 - uRun.x) * 6.2832, beside = run.y / ${BENDS[1]}.0 * 6.2832;
    run.y += sin(turn * 2.0 + sin(beside * 2.0) * 1.4) * ${BEND_WIDTH[0].toFixed(1)} + sin(turn * 7.0 + beside * 5.0) * ${BEND_WIDTH[1].toFixed(1)};
    float cloud = textureLod(uNoise, run / vec2(${CLOUDS[0]}.0, ${CLOUDS[1]}.0) - vec2(uRun.y, 0.0), 0.0).r;
    float clump = textureLod(uNoise, run / vec2(${CLUMPS[0]}.0, ${CLUMPS[1]}.0) - vec2(uRun.z, 0.43), 0.0).r;
    float thread = textureLod(uNoise, run / vec2(${STREAMERS[0]}.0, ${STREAMERS[1]}.0) - vec2(uRun.w, 0.17), 0.0).a;
    float full = cloud * 0.62 + clump * 0.38, least = mix(0.9, 0.24, force);
    float dust = smoothstep(least, least + 0.5, full) * min(1.0, force * 3.0);
    float stream = smoothstep(0.5, 1.05, thread * 0.72 + clump * 0.4);
    float thick = dust * uCover.x * 1.7 + stream * uCover.y * force * (0.35 + 0.65 * dust);
    // The sun is in it: what is thick is light.
    vec3 color = mix(TONES[1], TONES[2], clamp(0.15 + 0.5 * clump + 0.4 * stream, 0.0, 1.0));
    float foam = smoothstep(0.55, 1.05, thread * 0.62 + clump * 0.5) * spray * ${SPRAY_COVER.toFixed(2)};
    fragColor = vec4((color * thick + vec3(${SPRAY.join(", ")}) * foam) * uLight, 1.0 - min(1.0, thick + foam));
}
void main() {
    if (uSolid > 0.5) {
        driftSolid();
        return;
    }
    vec2 pixel = floor(vMap);
    vec2 block = floor(vMap * 0.5);
    vec2 wide = toPlaneOf(block * 2.0, vTile);
    vec2 sharp = toPlaneOf(pixel, vTile);
    vec2 along = vec2(dot(wide, uAxis.xy), dot(wide, uAxis.zw));
    float gust = texture(uNoise, along / vec2(${GUSTS.map((size) => `${size}.0`).join(", ")}) - vec2(uTravel.x, 0.0)).r;
#ifdef LOOSE_LIST
    gust = gustAt(vTile);
#endif
    float share = uAmount - 0.5 + gust - texture(uHoles, (vTile - uHoleShift) / ${FIELD_SIZE}.0).r * 1.3;
#ifdef LOOSE_LIST
    // Tiles are squares, what lies on them is not.
    vec2 spot = vTile + (texture(uNoise, vTile / 9.0).rg - 0.5) * 1.5 - 0.5;
    ivec2 corner = ivec2(floor(spot));
    vec2 part = fract(spot);
    float loose = mix(mix(looseAt(corner), looseAt(corner + ivec2(1, 0)), part.x), mix(looseAt(corner + ivec2(0, 1)), looseAt(corner + 1), part.x), part.y);
    share = min(share, 1.0) - (1.0 - loose);
#endif
    float broad = texture(uNoise, along / vec2(${BROAD.map((size) => `${size}.0`).join(", ")}) - vec2(uTravel.y, 0.37)).a;
    along = vec2(dot(sharp, uAxis.xy), dot(sharp, uAxis.zw) + (gust - 0.5) * 16.0);
#ifdef LOOSE_LIST
    // Snakes: they wind while they run.
    along.y += sin((along.x / ${FINE[0]}.0 - uTravel.z) * 62.8319 + broad * 9.0) * 4.0;
#endif
    float fine = texture(uNoise, along / vec2(${FINE.map((size) => `${size}.0`).join(", ")}) - vec2(uTravel.z, 0.0)).a;
    // A veil in two steps with a narrow dithered seam, and on it the streaks: a light core with a thin edge.
    float veil = clamp((share + (broad - 0.5) * 0.9 - 0.25) * 3.0, 0.0, 2.0);
    float step2 = floor(veil);
    step2 += step(bayer4(block) + 0.03, (veil - step2 - 0.5) * 3.0 + 0.5);
    float streak = (fine * 0.74 + broad * 0.26 - 1.0 + clamp(share, 0.0, 1.0) * 0.4) * 14.0;
    float line = step(0.0, streak) + step(1.0, streak);
    float cover = step2 * uCover.x + line * uCover.y;
    vec3 color = line > 0.5 ? TONES[int(line)] : TONES[0];
    fragColor = vec4(color * uLight * cover, 1.0 - cover);
}`;
/** Tiles around one that its edges are blurred with, see `spot` in the shader. */
const BLURRED = 2;
/** Over what the wind takes nothing from there is nothing to draw: often that is all the land, and only the sea sprays. */
const IS_BARE = `
#ifdef LOOSE_LIST
uniform highp sampler2D uFaces;
uniform float uAmount;
uniform float uSpray;
const float LOOSE[7] = float[7](LOOSE_LIST);
bool isBare(ivec2 tile) {
    for (int i = 0; i < ${(BLURRED * 2 + 1) ** 2}; i++) {
        // The tile itself comes first.
        int number = (i + ${((BLURRED * 2 + 1) ** 2 - 1) / 2}) % ${(BLURRED * 2 + 1) ** 2};
        ivec2 at = tile + ivec2(number % ${BLURRED * 2 + 1}, number / ${BLURRED * 2 + 1}) - ${BLURRED};
        int face = min(6, int(texelFetch(uFaces, clamp(at, ivec2(0), ivec2(uTileCount) - 1), 0).a * 255.0 + 0.5) & 7);
        if (uSolid < 0.5 || LOOSE[face] * uAmount > 0.0 || (face == ${Surface.Water} && uSpray > 0.0)) {
            return false;
        }
    }
    return true;
}
#else
bool isBare(ivec2 tile) {
    return false;
}
#endif`;
export interface DriftStyle {
    rise: number;
    /** Dark to light: the veil, the edge and the core of a streak. */
    tones: readonly [Tone, Tone, Tone];
    /** How much a step of the veil and a step of a streak cover. */
    cover: readonly [veil: number, streak: number];
    /** The same for the clouds and the streamers of the 3D view, if they need more or less. */
    softCover?: readonly [clouds: number, streamers: number];
    /** How easily the wind takes something from each `Surface` but water, 0 to 1. It is lifted by the gusts that travel over the map then. */
    loose?: readonly number[];
}
/**
 * Sheets of sand or loose snow that the wind chases over the ground. Streaks cannot turn while
 * they are seen, that would sweep them sideways: they fade away and come back in the new direction.
 */
export class DriftLayer extends BlanketLayer {
    private amount = 0;
    private spray = 0;
    private travelled = 0;
    private axisX = 1;
    private axisY = 0;
    /** @param veil What it is drawn into in the 3D view */
    constructor(view: ViewWindow, highest: number, private style: DriftStyle, shared: Uniforms, renderOrder: number, veil: Veil) {
        super(view, highest, style.rise, {
            fragmentShader: FRAGMENT_SHADER,
            isBare: IS_BARE,
            defines: {
                TONE_LIST: toGlsl(style.tones),
                ...(style.loose ? { LOOSE_LIST: [...style.loose, 0].map((share) => share.toFixed(2)).join(", ") } : {}),
            },
            uniforms: {
                ...shared,
                uAxis: { value: new THREE.Vector4(1, 0, 0, 1) },
                uTravel: { value: new THREE.Vector3() },
                uAmount: { value: 0 },
                uCover: { value: new THREE.Vector2() },
                uRun: { value: new THREE.Vector4() },
                uSpray: { value: 0 },
            },
            renderOrder,
            veil,
        });
    }
    /**
     * @param windX Pixels per second, seen from straight above
     * @param spray 0 to 1, what it tears off the sea in the 3D view
     */
    update(seconds: number, amount: number, windX: number, windY: number, spray: number = 0): void {
        const { uniforms, style: { cover, softCover = cover } } = this;
        const [veil, streak] = viewFrame.isSolid ? softCover : cover;
        const speed = Math.hypot(windX, windY) || 1;
        if (!this.count) {
            this.axisX = windX / speed;
            this.axisY = windY / speed;
            // The ground looks half as deep as it is, this keeps the streaks equally thin in all directions.
            const thinner = 1 / Math.hypot(this.axisX, this.axisY / 2);
            uniforms.uAxis.value.set(this.axisX, this.axisY, -this.axisY * thinner, this.axisX * thinner);
        }
        const forward = windX * this.axisX + windY * this.axisY;
        const isSameWay = forward > speed * SAME_WAY, most = seconds * FADE_RATE;
        this.amount = approach(this.amount, isSameWay ? amount : 0, most);
        this.spray = approach(this.spray, isSameWay && viewFrame.isSolid ? spray : 0, most);
        this.travelled += forward * seconds;
        const far = this.travelled;
        const strength = Math.min(1, this.amount / FAINT_AMOUNT);
        uniforms.uAmount.value = this.amount;
        uniforms.uCover.value.set(veil * strength, streak * strength);
        uniforms.uTravel.value.set((far * 0.6 / GUSTS[0]) % 1, (far * 0.8 / BROAD[0]) % 1, (far / FINE[0]) % 1);
        uniforms.uRun.value.fromArray([BENDS, CLOUDS, CLUMPS, STREAMERS].map(([length, , share]) => (far * share / length) % 1));
        uniforms.uSpray.value = this.spray;
        this.cover(this.amount > 0.01 || this.spray > 0.01);
    }
}
function approach(value: number, target: number, most: number): number {
    return value + Math.sign(target - value) * Math.min(Math.abs(target - value), most);
}
