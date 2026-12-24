import * as THREE from "three";
import type { VfxRandom } from "../../core/VfxRandom";
import { MAP_PIXELS, QuadLayer } from "./WeatherLayer";
/** The trunk always gets as many strokes as it needs to reach the ground, the branches share the rest. */
const TRUNK_STROKES = 100;
const BRANCH_STROKES = 120;
const MAX_STROKES = TRUNK_STROKES + BRANCH_STROKES;
/** Pixels around the channel in which the 3D view shows its glow. */
const HALO = 34;
/** Branches of branches of the trunk. */
const MAX_FORKS = 2;
const VERTEX_SHADER = `
uniform vec2 uFoot;
uniform float uGlow;
in vec2 corner;
in vec4 aStroke;
in vec2 aShape;
out vec2 vAt;
/** Pixels above the ground. */
out float vUp;
flat out vec4 vShape;
${MAP_PIXELS}
void main() {
    vec2 from = aStroke.xy;
    vec2 to = aStroke.zw;
    float slope = (to.x - from.x) / max(1.0, to.y - from.y);
    float glow = floor(uGlow * aShape.y + 0.5);
    float reach = uSolid > 0.5 ? ${HALO}.0 * (0.3 + 0.7 * aShape.y) : max(aShape.x, abs(slope)) * 0.5 + glow + 1.0;
    vec2 at = vec2(mix(min(from.x, to.x) - reach, max(from.x, to.x) + reach, corner.x), mix(from.y, to.y, corner.y));
    vAt = at - from;
    vUp = -at.y;
    vShape = vec4(slope, aShape.x, uSolid > 0.5 ? reach : glow, aShape.y);
    gl_Position = vec4(toClip(toGrid(uFoot) + at), 0.0, 1.0);
}`;
const FRAGMENT_SHADER = `
uniform float uStrength;
uniform float uSolid;
uniform float uPixel;
in vec2 vAt;
in float vUp;
flat in vec4 vShape;
out vec4 fragColor;
/** The 3D view: a thin channel as bright as the sun, and air that glows around it, less and less. */
vec3 glowSoftly() {
    float away = abs(vAt.x - vShape.x * vAt.y), near = away / sqrt(1.0 + vShape.x * vShape.x), power = vShape.w;
    float core = (vShape.y > 2.0 ? 0.52 : 0.26) * (0.4 + 0.6 * power), soft = 0.6 / uPixel + 0.1;
    float channel = smoothstep(core + soft, max(core - soft, 0.0), near) * min(1.0, power * 1.4);
    float halo = (exp(-away / 1.4) * 0.6 + exp(-away / 6.0) * 0.2 + exp(-away / 17.0) * 0.1) * power * smoothstep(vShape.z, vShape.z * 0.4, away);
    return vec3(1.0, 0.98, 1.0) * channel + vec3(0.6, 0.71, 1.0) * halo * smoothstep(-4.0, 36.0, vUp);
}
void main() {
    if (uSolid > 0.5) {
        fragColor = vec4(glowSoftly() * uStrength, 1.0);
        return;
    }
    vec2 at = floor(vAt) + 0.5;
    float away = abs(at.x - vShape.x * at.y);
    float core = max(vShape.y, abs(vShape.x)) * 0.5;
    vec3 color;
    if (away <= core) {
        color = vShape.w > 0.7 ? vec3(1.0) : vShape.w > 0.4 ? vec3(0.663, 0.871, 0.969) : vec3(0.361, 0.671, 0.902) * 0.8;
    }
    else if (away <= core + vShape.z * 0.4) {
        color = vec3(0.361, 0.671, 0.902) * 0.7 * vShape.w;
    }
    else if (away <= core + vShape.z) {
        color = vec3(0.184, 0.463, 0.741) * 0.35 * vShape.w;
    }
    else {
        discard;
    }
    fragColor = vec4(color * uStrength, 1.0);
}`;
/** A jagged bolt with side branches that fade out in the air, new for every strike. */
export class BoltLayer extends QuadLayer {
    private strokes = new Float32Array(MAX_STROKES * 4);
    /** Width of the core in pixels, and light from 0 to 1. */
    private shapes = new Float32Array(MAX_STROKES * 2);
    private filled = 0;
    private branched = 0;
    private isFine = false;
    private strokeAttribute = new THREE.InstancedBufferAttribute(this.strokes, 4);
    private shapeAttribute = new THREE.InstancedBufferAttribute(this.shapes, 2);
    constructor(renderOrder: number) {
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { uFoot: { value: new THREE.Vector2() }, uGlow: { value: 0 }, uStrength: { value: 1 } },
            renderOrder,
            blendDst: THREE.OneFactor,
            depthTest: false,
        });
        this.geometry.setAttribute("aStroke", this.strokeAttribute);
        this.geometry.setAttribute("aShape", this.shapeAttribute);
    }
    /**
     * Builds a bolt from the sky down to a place.
     * @param x Map pixels
     * @param height How far up it reaches, in pixels
     * @param isFine Many small bends and slow large ones, as the 3D view shows it
     */
    grow(random: VfxRandom, x: number, y: number, height: number, isFine = false): void {
        this.move(x, y);
        this.isFine = isFine;
        this.filled = this.branched = 0;
        this.addPath(random, Math.round(height * random.spread(0.25)), -Math.round(height), 0, 0, 0);
        this.strokeAttribute.needsUpdate = this.shapeAttribute.needsUpdate = true;
    }
    /** Its foot is somewhere else on the screen now. */
    move(x: number, y: number): void {
        this.uniforms.uFoot.value.set(x, y);
    }
    /**
     * @param reached Share of the way down that is drawn already
     * @param glow Pixels of light on both sides
     */
    draw(reached: number, glow: number, strength: number): void {
        this.uniforms.uGlow.value = glow;
        this.uniforms.uStrength.value = strength;
        this.show(strength > 0 ? Math.round(this.filled * reached) : 0);
    }
    /** From top to bottom, so that the first strokes are the highest ones. */
    private addPath(random: VfxRandom, x0: number, y0: number, x1: number, y1: number, fork: number): void {
        const tall = y1 - y0, { isFine } = this;
        let wander = 0;
        let x = x0;
        let y = y0;
        let side = random.sign();
        while (y < y1 && (!fork || this.branched++ < BRANCH_STROKES)) {
            const rest = y1 - y;
            const step = Math.ceil(fork ? random.range(5, isFine ? 9 : 13) : Math.max(tall / (TRUNK_STROKES - 4), isFine ? random.range(4, 11) : random.range(7, 22)));
            const isLast = step >= rest;
            const nextY = isLast ? y1 : y + step;
            side = random.chance(0.75) ? -side : side;
            wander = isFine ? wander * 0.86 + random.spread(1.5) : 0;
            const bend = isFine ? (side * (fork ? random.range(0.5, 3.4) : random.range(0.6, 5.5)) + wander) * Math.min(1, rest / 40)
                : side * (fork ? random.range(2, 6) : random.range(3, 13) * Math.min(1, rest / 40));
            const nextX = isLast ? x1 : Math.round(x + ((x1 - x) * step) / rest + bend);
            this.add(x, y, nextX, nextY, fork ? 1 : 3, fork ? (0.85 - fork * 0.2) * (rest / tall) + 0.1 : 1);
            if (fork < MAX_FORKS && rest > 60 && random.chance(fork ? 0.12 : 0.2)) {
                const reach = random.range(0.35, 1) * (fork ? tall * 0.5 : Math.min(150, rest * 0.45));
                this.addPath(random, nextX, nextY, Math.round(nextX + side * reach * random.range(0.6, 1.3)), Math.round(nextY + reach), fork + 1);
            }
            x = nextX;
            y = nextY;
        }
    }
    private add(x0: number, y0: number, x1: number, y1: number, width: number, light: number): void {
        this.strokes.set([x0, y0, x1, y1], this.filled * 4);
        this.shapes.set([width, light], this.filled++ * 2);
    }
}
