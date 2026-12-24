import * as THREE from "three";
import { viewFrame } from "../../core/ViewFrame";
import { MAX_PUFFS } from "../TornadoSkirt";
import { MAP_PIXELS, MAP_PLACES, QuadLayer, toGlsl, type Tone, type Uniforms } from "./WeatherLayer";
/** Pixels from the ground to the cloud, half the width of the picture, and how far it reaches in front of its foot. */
export const FUNNEL_HEIGHT = 390;
const HALF_WIDTH = 300;
const FRONT = 58;
const CAP_RISE = 104;
/** The shader multiplies both by hundredths and thousandths, so that nothing jumps when they start again. */
const TURNS_PERIOD = 100;
const SECONDS_PERIOD = 1000;
const CLOUD: readonly Tone[] = [[0.16, 0.185, 0.21], [0.26, 0.3, 0.335], [0.38, 0.43, 0.465], [0.53, 0.58, 0.6], [0.7, 0.745, 0.75]];
const VERTEX_SHADER = `
uniform vec2 uFoot;
uniform float uFootHeight;
/** Turn of the ground, and how deep a round thing on the ground looks. */
uniform vec2 uGround;
in vec2 corner;
out vec2 vAt;
${MAP_PIXELS}
${MAP_PLACES}
void main() {
    // Above its foot it stands upright, the part below lies on the ground in front of it.
    bool isFront = gl_InstanceID == 1;
    vAt.x = (corner.x * 2.0 - 1.0) * ${HALF_WIDTH}.0;
    vAt.y = isFront ? (corner.y - 1.0) * ${FRONT}.0 : corner.y * ${FUNNEL_HEIGHT + CAP_RISE}.0;
    vec2 at = uFoot + vec2(vAt.x, isFront ? -vAt.y * uGround.y * 2.0 : 0.0);
    float height = uFootHeight + (isFront ? 0.0 : vAt.y);
    gl_Position = vec4(toClip(lift(at, height)), toDepth(at, height, isFront ? 12.0 : 6.0), 1.0);
}`;
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform vec3 uLight;
uniform float uRise;
uniform float uSolid;
uniform vec2 uGround;
uniform vec3 uDust[3];
/** How far it has come down, its strength, its lean in pixels, and how much of it is seen, all but the lean 0 to 1. */
uniform vec4 uShape;
/** Turns so far, and seconds. */
uniform vec2 uSpin;
uniform float uFlash;
uniform float uCap;
uniform vec4 uPuffs[${MAX_PUFFS}];
/** All of them, and those behind the funnel. */
uniform ivec2 uPuffCount;
in vec2 vAt;
out vec4 fragColor;
const vec3 CLOUD[5] = vec3[5](${toGlsl(CLOUD)});
const float TURN = 6.2831853;
vec4 cloth(vec2 at) {
    return textureLod(uNoise, at, 0.0);
}
/** A colour from the dust below or the cloud above, in clear steps. @param dust 0 to 1 */
vec3 paint(float tone, float dust) {
    vec3 cloud = CLOUD[int(clamp(floor(tone * 5.0), 0.0, 4.0))];
    vec3 earth = uDust[int(clamp(floor(tone * 3.4), 0.0, 2.0))] * (tone < 0.12 ? 0.8 : 1.0);
    return mix(cloud, earth, floor(clamp(dust, 0.0, 1.0) * 4.0 + 0.5) / 4.0);
}
/** Lays a colour over what has been drawn so far. */
void add(vec3 color, float cover) {
    cover = floor(cover * 12.0 + 0.5) / 12.0;
    fragColor = vec4(fragColor.rgb * (1.0 - cover) + color * cover, fragColor.a * (1.0 - cover));
}
/** The turning cloud it hangs from. */
void cap(vec2 at) {
    float size = 120.0 + 170.0 * uShape.y;
    vec2 disc = (at - vec2(uShape.z, ${FUNNEL_HEIGHT}.0)) / vec2(size, size * 0.36);
    float far = length(disc);
    if (far > 1.0) {
        return;
    }
    float angle = atan(disc.y, disc.x) / TURN;
    vec4 swirl = cloth(vec2(angle - uSpin.x * 0.09 + far * 0.42, far * 0.8 - uSpin.y * 0.012));
    vec4 rags = cloth(vec2(angle * 2.0 - uSpin.x * 0.16 + far * 0.7, far * 1.7));
    float density = swirl.g * 0.65 + rags.r * 0.45 - far * far * 0.72 - 0.12;
    if (density < 0.0) {
        return;
    }
    float tone = 0.3 + (swirl.b - 0.5) * 1.5 + (rags.b - 0.5) * 0.7 - disc.x * 0.12 + disc.y * 0.16;
    tone += uFlash * (0.75 - far * 0.6) * (0.5 + rags.r);
    add(paint(tone, 0.0), min(0.42, density * 1.1) * uCap);
}
void funnel(vec2 at) {
    float rise = at.y / ${FUNNEL_HEIGHT}.0;
    float tip = 1.0 - uShape.x;
    if (rise < 0.0 || rise > 1.06) {
        return;
    }
    float strength = uShape.y;
    float loose = mix(2.6, 0.75, strength);
    float middle = uShape.z * pow(rise, 1.25) + loose * rise * (1.15 - rise) * (sin(rise * 5.2 + uSpin.y * 0.55) * 26.0 + sin(rise * 12.0 - uSpin.y * 0.9) * 7.0);
    float radius = mix(5.0 + 9.0 * rise + 30.0 * rise * rise * rise, 19.0 + 34.0 * rise + 78.0 * pow(rise, 2.7), strength);
    radius *= smoothstep(tip - 0.02, tip + 0.16, rise);
    float across = (at.x - middle) / max(radius, 0.5);
    float rough = cloth(vec2(at.y / 190.0 - uSpin.y * 0.5, uSpin.y * 0.23)).r;
    if (abs(across) > 0.93 + rough * 0.14 || radius < 1.0) {
        return;
    }
    // Once around the funnel is once through the noise, so that it can turn for ever. The bands climb as they turn.
    float side = asin(clamp(across, -1.0, 1.0)) / TURN;
    float climb = rise * 1.15 - uSpin.y * 0.06;
    vec4 broad = cloth(vec2(side - uSpin.x + rise * 1.5, climb * 0.8));
    vec4 fine = cloth(vec2(side - uSpin.x * 1.0 + rise * 2.6, climb * 2.6));
    float tone = 0.5 - across * 0.3 - across * across * 0.1 + (broad.g - 0.5) * 0.42 + (broad.b - 0.5) * 0.7 + (fine.a - 0.5) * 0.4;
    tone += uFlash * smoothstep(0.45, 1.0, rise) * 0.4;
    float dust = 1.12 - rise * (2.5 - strength) + (broad.r - 0.5) * 0.5;
    float cover = mix(0.96, 0.56, smoothstep(0.1, 0.72, rise)) * (0.82 + 0.3 * broad.g) * (1.0 - smoothstep(0.78, 1.04, rise + (rough - 0.5) * 0.14));
    // Through the wall in front one sees the one behind.
    cover *= 0.84 + 0.16 * smoothstep(0.2, 0.9, abs(across));
    add(paint(tone, dust), min(0.94, cover));
}
/** Streaks of dust on the ground that run around the foot, seen from above at an angle. */
void swirl(vec2 at, float strength) {
    vec2 disc = vec2(at.x, at.y * (at.y > 0.0 ? uRise / uGround.y : 2.0)) / (40.0 + 104.0 * strength);
    float far = length(disc);
    if (far > 1.1) {
        return;
    }
    float angle = atan(disc.y, disc.x) / TURN;
    vec4 bands = cloth(vec2(angle - uSpin.x * 0.62 + far * 0.55, far * 0.8 - uSpin.y * 0.12));
    vec4 crumbs = cloth(vec2(angle * 2.0 - uSpin.x * 0.9 + far * 0.9, far * 1.4 - uSpin.y * 0.2));
    float density = bands.g * 0.85 + crumbs.r * 0.4 - 0.34 - far * 0.62;
    if (density > 0.0) {
        add(paint(0.4 + (crumbs.b - 0.5) * 0.9 + (0.5 - far) * 0.3, 1.0), min(0.4, density * 1.3) * min(1.0, strength * 3.0));
    }
}
/** Clouds of dust that roll around the foot, from the back to the front. */
void skirt(vec2 at, int from, int to) {
    for (int i = from; i < to; i++) {
        vec4 puff = uPuffs[i];
        vec2 away = (at - puff.xy) / puff.z;
        float far = dot(away, away);
        if (far > 1.9) {
            continue;
        }
        float number = floor(puff.w);
        float age = fract(puff.w);
        vec4 lumps = cloth((at - puff.xy) / 135.0 + vec2(number * 0.37, number * 0.61 + age * 0.06));
        // It frays out as it gets old.
        float body = 0.92 + (lumps.g - 0.5) * 2.7 - far - age * age * 0.9;
        if (body < 0.0) {
            continue;
        }
        float tone = 0.45 + (away.y - away.x) * 0.23 + (lumps.b - 0.5) * 1.25 + (0.4 - body) * 0.12;
        add(paint(clamp(tone, 0.13, 0.98), 1.0), mix(0.93, 0.34, age) * smoothstep(0.0, 0.16, body + 0.08));
    }
}
void main() {
    vec2 at = uSolid > 0.5 ? vAt : floor(vAt);
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    if (uCap > 0.0) {
        cap(uSolid > 0.5 ? at : floor(at * 0.5) * 2.0);
    }
    // Dust rises where it will touch down, before the rope is there.
    float strength = uShape.y * smoothstep(0.55, 1.0, uShape.x) + 0.12 * smoothstep(0.1, 0.8, uShape.x);
    swirl(at, strength);
    skirt(at, 0, uPuffCount.y);
    funnel(at);
    skirt(at, uPuffCount.y, uPuffCount.x);
    if (fragColor.a > 0.99) {
        discard;
    }
    float cover = (1.0 - fragColor.a) * uShape.w;
    fragColor = vec4(fragColor.rgb * uLight * uShape.w, 1.0 - cover);
}`;
export interface FunnelShape {
    reach: number;
    strength: number;
    /** Pixels the top is ahead of the foot. */
    lean: number;
    /** 0 to 1, how much of it is seen. */
    shown: number;
    /** Times it has turned. */
    turns: number;
    /** 0 to 1, lightning in the cloud. */
    flash: number;
    /** How many `puffs` there are, and how many of them are behind it. */
    puffCount: readonly [all: number, behind: number];
}
/** One tornado: the funnel with its turning bands, the dust around its foot and the cloud it hangs from. */
export class FunnelLayer extends QuadLayer {
    /** Colours of the dust, dark to light. */
    readonly dust = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
    /** Clouds of dust around the foot, see `TornadoSkirt`. */
    readonly puffs = Array.from({ length: MAX_PUFFS }, () => new THREE.Vector4());
    constructor(shared: Uniforms, renderOrder: number) {
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                ...shared, uFoot: { value: new THREE.Vector2() }, uFootHeight: { value: 0 }, uDust: { value: null }, uShape: { value: new THREE.Vector4() },
                uSpin: { value: new THREE.Vector2() }, uFlash: { value: 0 }, uCap: { value: 1 },
                uPuffs: { value: null }, uPuffCount: { value: [0, 0] },
            },
            renderOrder,
        });
        this.uniforms.uDust.value = this.dust;
        this.uniforms.uPuffs.value = this.puffs;
    }
    /**
     * @param x Foot in map pixels on the plane of height 0
     * @param ground Height of the ground there in pixels
     */
    update(time: number, x: number, y: number, ground: number, { reach, strength, lean, shown, turns, flash, puffCount }: FunnelShape, hasCloud: boolean): void {
        const { uFoot, uFootHeight, uShape, uSpin, uFlash, uCap, uPuffCount } = this.uniforms;
        uFoot.value.set(viewFrame.isSolid ? x : Math.round(x), viewFrame.isSolid ? y : Math.round(y));
        uFootHeight.value = viewFrame.isSolid ? ground : Math.round(ground);
        uShape.value.set(reach, strength, lean, shown);
        uSpin.value.set(turns % TURNS_PERIOD, time % SECONDS_PERIOD);
        uFlash.value = flash;
        uPuffCount.value = puffCount;
        uCap.value = hasCloud ? Math.min(1, reach * 3) : 0;
        this.show(shown > 0.01 ? 2 : 0);
    }
}
