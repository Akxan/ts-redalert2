import { Vector2, Vector3, Vector4, type DataTexture, type Texture } from "three";
import { mixPoison, RAD_GREEN } from "../../core/poisonColors";
/** World units that the picture of the heights can tell. */
export const FLOOR_RANGE = 2048;
/** Rings of light that can run over the land at the same time, and the seconds that one of them takes. */
const RINGS = 4;
const RING_SECONDS = 1.7;
/** World units around a cell that its poison can be seen in: the painters bend its border, and its light shines on what stands beside it. */
const MARGIN = 850;
/**
 * Land that radiation has killed and the poison that glows in it: a texel per cell for the painters of the ground and of
 * the water in the 3D view.
 */
export class LandPoison {
    readonly uniforms = {
        /** Strength of the glow, how dead the land is, how far it has healed since, a wave of light that runs through. */
        uPoison: { value: null as Texture | null },
        /** One divided by the size of the map in tiles. */
        uPoisonScale: { value: new Vector2(1, 1) },
        /** Whether there is anything on that picture, and a box around all of it: x and z where it begins, x and z where it ends. */
        uPoisoned: { value: 0 },
        uPoisonReach: { value: new Vector4() },
        /** Colours of the glow: its last remains, its body, its core, and the cold shimmer above the strongest places. */
        uPoisonLight: { value: Array.from({ length: 4 }, () => new Vector3()) },
        /** Height of the land, 1 = `FLOOR_RANGE`: its light comes from there. */
        uPoisonFloor: { value: null as Texture | null },
        /** Middle, radius and strength of the rings that run over it. */
        uPoisonRings: { value: Array.from({ length: RINGS }, () => new Vector4()) },
    };
    /** 0xRRGGBB, colour of a lamp that shines like it. */
    lamp = 0;
    /** Some of it glows. What is only dead has gone cold. */
    isHot = false;
    private readonly rings = Array.from({ length: RINGS }, () => ({ age: RING_SECONDS, reach: 0, strength: 0 }));
    constructor() {
        this.setHue(RAD_GREEN);
    }
    /** @param width Of the map, in tiles */
    setPicture(texture: Texture, floor: Texture, width: number, height: number): void {
        this.uniforms.uPoison.value = texture;
        this.uniforms.uPoisonFloor.value = floor;
        this.uniforms.uPoisonScale.value.set(1 / width, 1 / height);
    }
    /** Light in the land there, 0 to 1. */
    glowAt(x: number, z: number): number {
        return this.read(x, z, 0) / 255;
    }
    /** How dead the land is there, 0 to 1. For all that grows on it. */
    deadAt(x: number, z: number): number {
        return this.read(x, z, 1) * (255 - this.read(x, z, 2)) / 65025;
    }
    /** Whether radiation has reached anything on the map. */
    get isPoisoned(): boolean {
        return this.uniforms.uPoisoned.value > 0;
    }
    set isPoisoned(isPoisoned: boolean) {
        this.uniforms.uPoisoned.value = isPoisoned ? 1 : 0;
    }
    /** It has got into another cell. Everywhere else the painters need not look for it. */
    include(x: number, z: number): void {
        const reach = this.uniforms.uPoisonReach.value;
        if (this.isPoisoned) {
            reach.set(Math.min(reach.x, x - MARGIN), Math.min(reach.y, z - MARGIN), Math.max(reach.z, x + MARGIN), Math.max(reach.w, z + MARGIN));
        }
        else {
            reach.set(x - MARGIN, z - MARGIN, x + MARGIN, z + MARGIN);
            this.isPoisoned = true;
        }
    }
    /** @param color 0xRRGGBB, colour of radiation in the rules */
    setHue(color: number): void {
        const { last, body, core, cold } = mixPoison(color);
        [last, body, core, cold].forEach(({ r, g, b }, i) => this.uniforms.uPoisonLight.value[i].set(r, g, b));
        this.lamp = body.clone().lerp(core, 0.3).getHex("");
    }
    /** A ring of light runs out through everything that glows. @param reach World units, @param strength 0 to 1 */
    ring(x: number, z: number, reach: number, strength: number): void {
        const free = this.rings.findIndex(({ age }) => age >= RING_SECONDS);
        if (free >= 0) {
            Object.assign(this.rings[free], { age: 0, reach, strength });
            this.uniforms.uPoisonRings.value[free].set(x, z, 0, 0);
        }
    }
    /** @param dt Match seconds */
    update(dt: number): void {
        this.rings.forEach((ring, i) => {
            if (ring.age < RING_SECONDS) {
                ring.age += dt;
                const share = Math.min(1, ring.age / RING_SECONDS), shown = this.uniforms.uPoisonRings.value[i];
                shown.z = ring.reach * (1 - (1 - share) ** 2);
                shown.w = ring.strength * (1 - share) * Math.min(1, share * 12);
            }
        });
    }
    clear(): void {
        this.rings.forEach((ring) => ring.age = RING_SECONDS);
        this.uniforms.uPoisonRings.value.forEach((ring) => ring.set(0, 0, 0, 0));
        this.uniforms.uPoison.value = this.uniforms.uPoisonFloor.value = null;
        this.isPoisoned = this.isHot = false;
    }
    private read(x: number, z: number, part: number): number {
        const { uPoisoned, uPoison } = this.uniforms, picture = uPoison.value as DataTexture | null;
        if (!uPoisoned.value || !picture) {
            return 0;
        }
        const { data, width, height } = picture.image, rx = Math.floor(x / 256), ry = Math.floor(z / 256);
        return rx < 0 || ry < 0 || rx >= width || ry >= height ? 0 : data![(rx + ry * width) * 4 + part];
    }
}
export const landPoison = new LandPoison();
/** GLSL: the colours of the glow. */
export const POISON_COLOR = `
uniform vec3 uPoisonLight[4];
/** From the last glimmer at 0 over the full colour at 0.6 to the core that is nearly white at 1. */
vec3 poisonColor(float heat) {
    return heat < 0.6 ? mix(uPoisonLight[0], uPoisonLight[1], smoothstep(0.0, 0.6, heat)) : mix(uPoisonLight[1], uPoisonLight[2], smoothstep(0.6, 1.0, heat));
}`;
/** GLSL: `poisonAt(p)`, what is on the picture there. Its border is ragged, nobody sees the cells in it. Needs uNoise. */
export const POISON_UNIFORMS = `
uniform sampler2D uPoison;
uniform vec2 uPoisonScale;
uniform float uPoisoned;
uniform vec4 uPoisonReach;
uniform vec4 uPoisonRings[${RINGS}];
${POISON_COLOR}
/** Rings of light that run over the land, 0..1: a sharp front, and what glows on behind it. */
float ringAt(vec2 p) {
    float most = 0.0;
    for (int i = 0; i < ${RINGS}; i++) {
        vec4 ring = uPoisonRings[i];
        if (ring.w > 0.0) {
            float behind = ring.z - distance(p, ring.xy);
            most = max(most, ring.w * (behind > 0.0 ? exp(-behind / 280.0) : smoothstep(-60.0, 0.0, behind)));
        }
    }
    return most;
}
vec4 poisonAt(vec2 p) {
    if (any(lessThan(p, uPoisonReach.xy)) || any(greaterThan(p, uPoisonReach.zw))) {
        return vec4(0.0);
    }
    vec2 bend = (textureLod(uNoise, (p + 2100.0) / 3300.0, 0.0).rg - 0.5) * 620.0 + (textureLod(uNoise, p / 830.0, 0.0).gb - 0.5) * 170.0;
    return textureLod(uPoison, (p + bend) / 256.0 * uPoisonScale, 0.0);
}
/** The glow breathes, every part of the land in its own time: about -1..1. */
float breathAt(vec2 p) {
    vec4 own = textureLod(uNoise, (p + 4000.0) / 7900.0, 0.0);
    return 0.55 * sin(uTime * 0.79 + own.r * 21.0) + 0.45 * sin(uTime * 1.31 + own.b * 27.0 + 1.9);
}`;
/**
 * GLSL for the light of the 3D view: `poisonShine(place, normal)` is what the land throws on whatever stands in it, from below.
 * Things that are turned to it get most of it, and the higher something is the less.
 */
export const POISON_SHINE = `
uniform sampler2D uPoison;
uniform sampler2D uPoisonFloor;
uniform vec2 uPoisonScale;
uniform float uPoisoned;
uniform vec4 uPoisonReach;
uniform vec3 uPoisonLight[4];
vec3 poisonShine(vec3 place, vec3 normal) {
    if (any(lessThan(place.xz, uPoisonReach.xy)) || any(greaterThan(place.xz, uPoisonReach.zw))) {
        return vec3(0.0);
    }
    vec2 at = place.xz / 256.0 * uPoisonScale, far = 1.3 * uPoisonScale;
    vec4 around = vec4(textureLod(uPoison, at - vec2(far.x, 0.0), 0.0).r, textureLod(uPoison, at + vec2(far.x, 0.0), 0.0).r,
        textureLod(uPoison, at - vec2(0.0, far.y), 0.0).r, textureLod(uPoison, at + vec2(0.0, far.y), 0.0).r);
    float level = 0.4 * textureLod(uPoison, at, 0.0).r + 0.15 * (around.x + around.y + around.z + around.w);
    if (level <= 0.004) {
        return vec3(0.0);
    }
    float above = max(0.0, place.y - textureLod(uPoisonFloor, at, 0.0).r * ${FLOOR_RANGE}.0);
    // At its edge the light comes from one side.
    vec2 way = vec2(around.y - around.x, around.w - around.z);
    float turned = clamp(0.5 - 0.56 * normal.y + 0.4 * dot(normal.xz, way), 0.0, 1.0);
    float breath = 0.9 + 0.1 * sin(uTime * 0.8 + (place.x + place.z) * 0.0021);
    return mix(uPoisonLight[1], uPoisonLight[2], 0.25 * level) * smoothstep(0.0, 0.75, level) * breath * turned * exp(-above / 150.0);
}`;
