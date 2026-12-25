import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { BILLOWS } from "../../core/cloudShader";
import { getHeaps } from "../../core/heaps";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import { viewFrame } from "../../core/ViewFrame";
import { HEIGHT_RANGE } from "../TileMap";
import { MAP_PIXELS, MAP_PLACES, QuadLayer, toGlsl, type Tone, type Uniforms } from "./WeatherLayer";
enum Part {
    /** A ball of dust in the air. */
    Puff = 0,
    /** The turning column itself. */
    Column = 1,
    /** Dust that runs around its foot on the ground. */
    Floor = 2,
    /** One of the clouds that turn around its top. */
    Cloud = 3
}
/** Columns at the same time, and quads: their floors, caps and everything that flies around them. */
const MAX_COLUMNS = 2;
const MAX_PARTS = 96;
const PIXELS_PER_TILE = Coords.LEPTONS_PER_TILE / PIXEL_IN_WORLD;
/** The shader multiplies both by hundredths and thousandths, so that nothing jumps when they start again. */
const TURNS_PERIOD = 100;
const SECONDS_PERIOD = 1000;
/** Radius of the dust on the ground, compared to the foot. */
const FLOOR_SIZE = 5.4;
/**
 * Rings of clouds that it widens into: how many, how far from its axis and how large compared to its top, how far up, turns per turn of
 * the column, and how much of what is behind them they hide. Together they are one rolling collar with an eye in the middle.
 */
const COLLAR = [
    { count: 6, away: 0.62, size: 0.5, up: 0.86, pace: 0.42, cover: 0.8 },
    { count: 9, away: 1.12, size: 0.58, up: 0.97, pace: 0.24, cover: 0.72 },
    { count: 8, away: 1.75, size: 0.5, up: 1.02, pace: 0.13, cover: 0.42 },
] as const;
const CLOUD: readonly Tone[] = [[0.27, 0.3, 0.33], [0.5, 0.55, 0.58], [0.78, 0.82, 0.83]];
const VERTEX_SHADER = `
uniform vec4 uBody[${MAX_COLUMNS}];
uniform vec4 uMotion[${MAX_COLUMNS}];
uniform vec2 uLean[${MAX_COLUMNS}];
uniform vec2 uGround;
in vec2 corner;
/** Place in tiles, height in pixels, and radius in pixels. */
in vec4 aPlace;
/**
 * What it is, the column it belongs to, a number of its own and its age from 0 to 1. For a ball of dust the number has its height above the ground
 * behind the comma. The last one of a cloud tells how much it hides, that of a column how much cloud there is above it.
 */
in vec4 aLook;
/** A ball: pixels from its middle, y down. The column: pixels from its foot, y up. Flat things: from the middle to the edge. */
out vec2 vAt;
flat out vec4 vLook;
flat out vec4 vSize;
${MAP_PIXELS}
${MAP_PLACES}
void main() {
    int part = int(aLook.x + 0.5), column = int(aLook.y + 0.5);
    vec4 body = uBody[column];
    vec2 side = corner * 2.0 - 1.0, place = fromTile(aPlace.xy), lean = fromTile(uLean[column]), shift = vec2(0.0);
    float height = aPlace.z, deep = aPlace.z, nearer = 3.0, rise = max(uRise, 0.2);
    vSize = vec4(aPlace.w, aPlace.z, lean);
    if (part == ${Part.Puff} || part == ${Part.Cloud}) {
        vAt = shift = side * aPlace.w * 1.5;
        nearer = aPlace.w * 0.4;
    }
    else if (part == ${Part.Column}) {
        float wide = (body.y + body.z + body.w) * 1.7 + uMotion[column].z * 1.4 + 4.0, deepest = body.y * uGround.y + 2.0;
        vAt = vec2(mix(min(0.0, lean.x) - wide, max(0.0, lean.x) + wide, corner.x), mix(-deepest, body.x * rise + max(0.0, -lean.y), corner.y));
        shift = vec2(vAt.x, -vAt.y);
        deep += vAt.y / rise;
        nearer = body.y + 3.0;
    }
    else {
        vAt = side;
        vec2 tile = aPlace.xy + side * aPlace.w / ${PIXELS_PER_TILE.toFixed(4)};
        place = fromTile(tile);
        if (part == ${Part.Floor}) {
            height = deep = textureLod(uTiles, tile / uTileCount, 0.0).a * ${HEIGHT_RANGE.toFixed(1)} + 1.0;
        }
    }
    vLook = aLook;
    gl_Position = vec4(toClip(lift(place, height) + shift), toDepth(place, deep, nearer), 1.0);
}`;
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform vec3 uLight;
uniform vec3 uSunSeen;
uniform float uRise;
uniform vec2 uGround;
/** Height in pixels, and its radius: at the foot, how much wider it gets evenly, and how much at the top. */
uniform vec4 uBody[${MAX_COLUMNS}];
/** Turns so far, seconds, pixels it sways, and the share of it that has not come down yet. */
uniform vec4 uMotion[${MAX_COLUMNS}];
/** How much of it is seen, how far up it is full of dust, its strength, and lightning in the cloud. */
uniform vec4 uAir[${MAX_COLUMNS}];
/** Its dust, dark to light. */
uniform vec3 uTones[${MAX_COLUMNS * 3}];
in vec2 vAt;
flat in vec4 vLook;
flat in vec4 vSize;
out vec4 fragColor;
const vec3 CLOUD[3] = vec3[3](${toGlsl(CLOUD)});
const float TURN = 6.2831853;
${BILLOWS}
vec4 cloth(vec2 at) {
    return textureLod(uNoise, at, 0.0);
}
/** Light of the sun on something that is turned this way: right, up, towards the viewer. */
float shine(vec3 normal) {
    return dot(normal, uSunSeen);
}
vec3 paintDust(int column, float tone) {
    float at = clamp(tone, 0.0, 1.0) * 2.0;
    int first = column * 3;
    return at < 1.0 ? mix(uTones[first], uTones[first + 1], at) : mix(uTones[first + 1], uTones[first + 2], at - 1.0);
}
vec3 paintCloud(float tone) {
    float at = clamp(tone, 0.0, 1.0) * 2.0;
    return at < 1.0 ? mix(CLOUD[0], CLOUD[1], at) : mix(CLOUD[1], CLOUD[2], at - 1.0);
}
/** Dust that rolls, swells and comes apart. */
vec4 ball(int column, vec2 at) {
    float radius = vSize.x, age = vLook.w, number = floor(vLook.z), above = fract(vLook.z) * 256.0;
    vec2 q = at / radius;
    if (dot(q, q) > 2.2) {
        return vec4(0.0);
    }
    // It turns over while it is carried around.
    vec2 p = at / clamp(radius * 0.55, 1.6, 10.0) + number * vec2(3.7, 5.3) + vec2(-age * 2.2, age * 0.9);
    q += (vec2(billow(p * 0.5 + 3.0), billow(p * 0.5 + 29.0)) - 0.5) * 0.8;
    vec3 heap = billows(p);
    float way = dot(q, q), dense = max(1.0 - way + (heap.x - 0.42) * (1.0 + 0.9 * age) - age * 0.45, 0.0);
    float body = (1.0 - exp(-dense * dense * 1.7)) * smoothstep(0.0, 0.1, age) * smoothstep(1.0, 0.45, age);
    // It lies on the ground without a line.
    body *= smoothstep(-0.05, 0.75, (above - at.y / max(uRise, 0.2)) / radius) * 0.8;
    float light = shine(normalize(vec3(q.x * 0.85 - heap.y * 0.25, -q.y * 0.85 + heap.z * 0.25, sqrt(max(1.0 - way, 0.0)) * 0.75 + 0.25)));
    return vec4(paintDust(column, 0.4 + light * 0.42 + (heap.x - 0.4) * 0.4), 1.0) * body;
}
/** A cloud at the top that rolls over while it is carried around, bright where the sun meets it and torn at its edge. */
vec4 cloud(int column, vec2 at) {
    float radius = vSize.x, number = vLook.z, time = uMotion[column].y;
    vec2 q = at / radius;
    if (dot(q, q) > 2.2) {
        return vec4(0.0);
    }
    vec2 p = at / max(radius * 0.42, 2.0) + number * vec2(3.7, 5.3) + vec2(-time * 0.21, time * 0.08);
    q += (vec2(billow(p * 0.5 + 3.0), billow(p * 0.5 + 29.0)) - 0.5) * 0.9;
    vec3 heap = billows(p);
    float way = dot(q, q), dense = max(1.0 - way + (heap.x - 0.42) * 1.5, 0.0);
    float body = (1.0 - exp(-dense * dense * 1.5)) * vLook.w;
    float light = shine(normalize(vec3(q.x * 0.85 - heap.y * 0.3, -q.y * 0.85 + heap.z * 0.3, sqrt(max(1.0 - way, 0.0)) * 0.7 + 0.25)));
    return vec4(paintCloud(0.3 + light * 0.5 + (heap.x - 0.4) * 0.6 + uAir[column].w * 0.6), 1.0) * body;
}
/** Walls of dust one inside the other. Each turns at its own pace and lets the next one show through. */
vec4 pillar(int column, vec2 at) {
    vec4 body = uBody[column], motion = uMotion[column], air = uAir[column];
    vec2 lean = vSize.zw;
    float tall = body.x * max(uRise, 0.2), rise = at.y / tall, time = motion.y;
    for (int i = 0; i < 2; i++) {
        rise = (at.y + lean.y * pow(max(rise, 0.0), 1.25)) / tall;
    }
    float up = max(rise, 0.0);
    if (rise > 1.0) {
        return vec4(0.0);
    }
    // It sways as a whole, and bends.
    float middle = lean.x * pow(up, 1.25) + up * (1.15 - up) * (sin(up * 5.2 + time * 0.55) + 0.27 * sin(up * 12.0 - time * 0.9)) * motion.z;
    float radius = (body.y + body.z * up + body.w * pow(up, 2.7)) * smoothstep(motion.w - 0.17, motion.w + 0.07, up);
    if (radius < 0.4) {
        return vec4(0.0);
    }
    float across = (at.x - middle) / radius;
    // Rags at its edge.
    vec4 torn = cloth(vec2(up * 1.3 * body.x / 390.0 - time * 0.11, across * 0.09 + time * 0.021));
    across *= 1.0 + (torn.r - 0.5) * 0.42 + (torn.g - 0.5) * 0.24;
    float foot = -body.y * uGround.y * sqrt(max(1.0 - across * across, 0.0)), ground = smoothstep(foot - 0.5, foot + body.y * 0.8 + 1.0, at.y);
    // With a cloud above it, it goes on until it is lost in there, in rags and not like a picture that is faded out. A dust devil just ends.
    float open = smoothstep(0.0, 0.3, (1.0 - up) * 1.5 + (torn.r - 0.5) * 0.5 + (torn.g - 0.5) * 0.3);
    float top = mix(1.0 - smoothstep(0.5, 1.0, up), open, vLook.w), thick = mix(0.85, mix(0.42, 0.66, vLook.w), smoothstep(0.05, 0.8, up)), scale = body.x / 390.0;
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 6; i++) {
        bool isBack = i == 5;
        float share = isBack ? 1.0 : 1.0 - float(i) * 0.17, a = across / share;
        if (abs(a) >= 1.0) {
            continue;
        }
        float s = sqrt(1.0 - a * a), turn = asin(a) / TURN, pace = 1.0 + float(i) * 0.1;
        turn = (isBack ? 0.5 - turn : turn) - motion.x * pace;
        // The bands climb as they turn.
        vec4 broad = cloth(vec2(turn + up * 1.5, (up * 0.9 - time * 0.05) * scale + share * 2.7));
        vec4 fine = cloth(vec2(turn * 2.0 + up * 3.4, (up * 2.7 - time * 0.13) * scale + share * 5.1));
        float heap = broad.g * 0.5 + fine.r * 0.32 + fine.g * 0.18;
        float cover = smoothstep(0.0, 0.8, s) * smoothstep(0.18, 0.86, heap + 0.1 - float(i) * 0.015) * thick;
        float tone = 0.42 + shine(vec3(a * 0.95, 0.15, isBack ? -s * 0.3 : s)) * 0.46 + (broad.b - 0.5) * 0.44 + (fine.b - 0.5) * 0.34 - (isBack ? 0.12 : float(i) * 0.02);
        tone += air.w * smoothstep(0.45, 1.0, up) * 0.4;
        float dust = clamp(air.y - up * 1.9 + (broad.r - 0.5) * 0.6, 0.0, 1.0);
        vec3 color = mix(paintCloud(tone), paintDust(column, tone), dust);
        sum += vec4(color, 1.0) * cover * (1.0 - sum.a);
    }
    // Fine dust hangs in the air around it.
    float veil = exp(-across * across * 1.3) * 0.2 * (0.5 + torn.b) * (1.0 - up * 0.7);
    sum += vec4(mix(paintCloud(0.6), paintDust(column, 0.7), clamp(air.y - up * 1.6, 0.0, 1.0)), 1.0) * veil * (1.0 - sum.a);
    return sum * ground * top;
}
/** Streaks of dust that run around the foot, seen from above. */
vec4 disc(int column, vec2 at) {
    float far = length(at);
    if (far > 1.0) {
        return vec4(0.0);
    }
    vec4 motion = uMotion[column];
    float turn = atan(at.y, at.x) / TURN;
    vec4 bands = cloth(vec2(turn + motion.x * 0.62 + far * 0.8, far * 0.7 - motion.y * 0.03));
    vec4 crumbs = cloth(vec2((turn + motion.x * 0.62) * 2.0 + far * 1.44, far * 1.5 - motion.y * 0.07));
    float density = smoothstep(0.1, 0.95, bands.g * 0.75 + crumbs.r * 0.45 - far * 0.35) * smoothstep(1.0, 0.45, far);
    float tone = 0.6 + (bands.b - 0.5) * 0.6 + (crumbs.b - 0.5) * 0.4;
    return vec4(paintDust(column, tone), 1.0) * density * smoothstep(0.0, 0.2, far) * 0.6 * uAir[column].z;
}
void main() {
    int part = int(vLook.x + 0.5), column = int(vLook.y + 0.5);
    vec4 color = part == ${Part.Puff} ? ball(column, vAt) : part == ${Part.Column} ? pillar(column, vAt) : part == ${Part.Cloud} ? cloud(column, vAt) : disc(column, vAt);
    color *= uAir[column].x;
    if (color.a < 0.004) {
        discard;
    }
    fragColor = vec4(color.rgb * uLight, 1.0 - color.a);
}`;
/** A turning column of dust: a tornado or a small dust devil. */
export interface WhirlColumn {
    /** World units. */
    x: number;
    z: number;
    /** Height of the ground and of the column, in pixels. */
    ground: number;
    height: number;
    /** Pixels: at the foot, how much wider it gets evenly on the way up, and how much more at the top. */
    radii: readonly [foot: number, even: number, top: number];
    turns: number;
    seconds: number;
    /** Pixels it sways. */
    sway: number;
    /** 0 to 1, how far it has come down. */
    reach: number;
    /** 0 to 1, how much of it is seen, how far up it is full of dust, and how much dust runs around it on the ground. */
    shown: number;
    dust: number;
    strength: number;
    /** 0 to 1, lightning in the cloud it hangs from, and how much of that cloud there is. */
    flash: number;
    cloud: number;
    /** World units the top is ahead of the foot. */
    leanX: number;
    leanZ: number;
    /** Dark, middle and light. */
    tones: readonly THREE.Vector3[];
}
/** A ball of dust around the first column. */
export interface WhirlPuff {
    /** World units. */
    x: number;
    z: number;
    /** Pixels above the ground at the foot of the column. */
    above: number;
    radius: number;
    /** A whole number of its own, and age from 0 to 1. */
    look: number;
    age: number;
}
/** Tornadoes and dust devils of the 3D view. They stand in the world: whoever walks around them sees them from the other side. */
export class WhirlLayer extends QuadLayer {
    private places = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTS * 4), 4);
    private looks = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTS * 4), 4);
    private filled = 0;
    constructor(shared: Uniforms, renderOrder: number) {
        const list = <T>(count: number, make: () => T) => ({ value: Array.from({ length: count }, make) });
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                uHeaps: { value: getHeaps() },
                ...shared,
                uBody: list(MAX_COLUMNS, () => new THREE.Vector4()), uMotion: list(MAX_COLUMNS, () => new THREE.Vector4()),
                uAir: list(MAX_COLUMNS, () => new THREE.Vector4()), uLean: list(MAX_COLUMNS, () => new THREE.Vector2()),
                uTones: list(MAX_COLUMNS * 3, () => new THREE.Vector3()),
            },
            renderOrder,
        });
        this.geometry.setAttribute("aPlace", this.places.setUsage(THREE.DynamicDrawUsage));
        this.geometry.setAttribute("aLook", this.looks.setUsage(THREE.DynamicDrawUsage));
    }
    /** @param puffs Around the first column */
    update(columns: readonly WhirlColumn[], puffs: readonly WhirlPuff[] = []): void {
        this.filled = 0;
        columns.slice(0, MAX_COLUMNS).forEach((column, i) => this.describe(column, i));
        const [first] = columns;
        if (first) {
            const down = (puff: WhirlPuff) => viewFrame.toScreenY(puff.x - first.x, 0, puff.z - first.z);
            const sorted = [...puffs].sort((a, b) => down(a) - down(b)), front = sorted.findIndex((puff) => down(puff) >= 0);
            columns.slice(0, MAX_COLUMNS).forEach(({ x, z, ground, radii, strength }, i) => strength > 0 && this.add(Part.Floor, i, x, z, ground, radii[0] * FLOOR_SIZE));
            const behind = front < 0 ? sorted.length : front;
            sorted.slice(0, behind).forEach((puff) => this.addPuff(puff, first));
            columns.slice(0, MAX_COLUMNS).forEach((column, i) => this.addCollar(column, i, false));
            columns.slice(0, MAX_COLUMNS).forEach(({ x, z, ground, cloud }, i) => this.add(Part.Column, i, x, z, ground, 0, 0, cloud));
            sorted.slice(behind).forEach((puff) => this.addPuff(puff, first));
            columns.slice(0, MAX_COLUMNS).forEach((column, i) => this.addCollar(column, i, true));
        }
        this.places.needsUpdate = this.looks.needsUpdate = true;
        this.show(this.filled);
    }
    private describe({ height, radii, turns, seconds, sway, reach, shown, dust, strength, flash, leanX, leanZ, tones }: WhirlColumn, i: number): void {
        const { uBody, uMotion, uAir, uLean, uTones } = this.uniforms;
        uBody.value[i].set(height, ...radii);
        uMotion.value[i].set(turns % TURNS_PERIOD, seconds % SECONDS_PERIOD, sway, 1 - reach);
        uAir.value[i].set(shown, dust, strength, flash);
        uLean.value[i].set(leanX, leanZ).divideScalar(Coords.LEPTONS_PER_TILE);
        tones.forEach((tone, k) => uTones.value[i * 3 + k].copy(tone));
    }
    /** @param isFront The half that hides the column, or the one behind it */
    private addCollar({ x, z, ground, height, radii: [foot, even, top], leanX, leanZ, turns, cloud }: WhirlColumn, i: number, isFront: boolean): void {
        if (cloud <= 0) {
            return;
        }
        const wide = foot + even + top;
        let number = 0;
        for (const { count, away, size, up, pace, cover } of COLLAR) {
            for (let k = 0; k < count; k++) {
                number++;
                // Every one has its own size and place, or one would see the ring.
                const chance = (number * 0.618) % 1, other = (number * 0.381) % 1;
                const angle = (k + 0.7 * chance + turns * pace * count) / count * Math.PI * 2, far = wide * away * (0.86 + 0.3 * other) * PIXEL_IN_WORLD;
                const dx = Math.cos(angle) * far, dz = Math.sin(angle) * far;
                if (viewFrame.toScreenY(dx, 0, dz) >= 0 === isFront) {
                    this.add(Part.Cloud, i, x + leanX * up ** 1.25 + dx, z + leanZ * up ** 1.25 + dz, ground + height * up + wide * 0.16 * (chance - 0.5), wide * size * (0.8 + 0.45 * chance), number, cover * cloud);
                }
            }
        }
    }
    private addPuff({ x, z, above, radius, look, age }: WhirlPuff, { ground }: WhirlColumn): void {
        this.add(Part.Puff, 0, x, z, ground + above, radius, Math.floor(look) + Math.min(0.996, Math.max(0, above) / 256), age);
    }
    private add(part: Part, column: number, x: number, z: number, height: number, radius: number, look = 0, age = 0): void {
        if (this.filled < MAX_PARTS) {
            this.places.setXYZW(this.filled, x / Coords.LEPTONS_PER_TILE, z / Coords.LEPTONS_PER_TILE, height, radius);
            this.looks.setXYZW(this.filled++, part, column, look, age);
        }
    }
}
