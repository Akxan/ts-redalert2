import * as THREE from "three";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { shade } from "./Ejecta";
/** Marks that a hit leaves on hard ground, where nothing can be dug. */
export enum Scar {
    /** Cracks that run to all sides, joined by rings. */
    Star = 0,
    /** A bright furrow where something scraped along. */
    Scrape = 1,
    /** Burnt branches of a bolt that ran through the ground. */
    Bolt = 2
}
interface ScarOptions {
    kind: Scar;
    x: number;
    y: number;
    z: number;
    /** Half its width in world units. */
    size: number;
    /** Radians on the map, for what has a direction. */
    heading?: number;
    /** 0xRRGGBB */
    color: number;
    /** Share of the size in which nothing is drawn, because there is a hole. */
    hole?: number;
    strength?: number;
    seconds: number;
}
const NUMBERS = 16;
/** Seconds in which it fades, and in which a new hole swallows it. */
const FADE = 8;
const SWALLOWED = 0.12;
/** Above the ground (depth of the land), below what stands on it. */
const RENDER_ORDER = -0.45;
const VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform float uTime;
in vec2 corner;
in vec4 aPlace;
/** Half its width, direction, seconds until it is gone, kind and a number of its own */
in vec4 aForm;
/** Slope of the ground, hole, strength */
in vec4 aLie;
in vec4 aColor;
out vec2 vPlace;
flat out vec4 vForm;
flat out vec4 vColor;
void main() {
    float age = uTime - aPlace.w;
    if (age < 0.0 || age > aForm.z) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    vec2 way = vec2(cos(aForm.y), sin(aForm.y)), at = (way * corner.x + vec2(-way.y, way.x) * corner.y) * aForm.x;
    vec4 seen = modelViewMatrix * vec4(aPlace.xyz + vec3(at.x, dot(at, aLie.xy) + 1.0, at.y), 1.0);
    seen.z += 5.0;
    gl_Position = projectionMatrix * seen;
    vPlace = corner;
    vForm = vec4(mod(aForm.w, 8.0), floor(aForm.w / 8.0) / 255.0, aLie.z, aForm.x);
    float color = aColor.x;
    vColor = vec4(vec3(floor(color / 65536.0), floor(mod(color / 256.0, 256.0)), mod(color, 256.0)) / 255.0,
        aLie.w * smoothstep(0.0, 0.05, age) * smoothstep(0.0, ${FADE.toFixed(1)}, aForm.z - age));
}`;
const FRAGMENT_SHADER = `
precision highp float;
uniform float uPixel;
in vec2 vPlace;
flat in vec4 vForm;
flat in vec4 vColor;
out vec4 fragColor;
float scatter(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
float noise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(scatter(cell), scatter(cell + vec2(1.0, 0.0)), f.x), mix(scatter(cell + vec2(0.0, 1.0)), scatter(cell + vec2(1.0, 1.0)), f.x), f.y);
}
/** A line @param away from it, in shares of the size */
float line(float away, float width) {
    float soft = uPixel / vForm.w;
    return 1.0 - smoothstep(width, width + soft, away);
}
/** Rays that wander, each ends somewhere else. */
float rays(float r, float angle, float count, float seed, float wander, float width) {
    float bent = angle + wander * (noise(vec2(r * 4.0, floor(angle * 0.5) + seed * 90.0)) - 0.5) + wander * 0.4 * (noise(vec2(r * 11.0, seed * 50.0)) - 0.5);
    float place = bent / 6.2831853 * count, ray = floor(place), own = scatter(vec2(mod(ray, count), seed * 77.0));
    float away = abs(place - ray - 0.28 - 0.44 * own) / count * 6.2831853 * r;
    float reach = 0.42 + 0.58 * scatter(vec2(mod(ray, count) + 31.0, seed * 13.0));
    // Where it turns sharply, the way across it is shorter than the way around.
    away /= clamp(length(vec2(dFdx(away), dFdy(away))) * vForm.w / uPixel, 1.0, 2.0);
    return line(away, width * (1.0 - r / reach) + 0.002) * step(r, reach);
}
/** Cracks around plates that get larger with the distance. */
float plates(float r, float angle, float count, float seed) {
    float size = 6.2831853 / count;
    vec2 p = vec2(angle, log(max(r, 0.02))) / size, cell = floor(p);
    float first = 9.0, second = 9.0;
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 at = cell + vec2(float(i), float(j)), own = vec2(mod(at.x, count), at.y + seed * 90.0);
            vec2 way = at + 0.12 + 0.76 * vec2(scatter(own), scatter(own + 37.0)) - p;
            float away = length(way);
            second = min(second, max(first, away));
            first = min(first, away);
        }
    }
    return line((second - first) * 0.5 * size * r, 0.004);
}
void main() {
    vec2 p = vPlace;
    float r = length(p), angle = atan(p.y, p.x) + 3.1415927, seed = vForm.y, alpha;
    if (r > 1.0 || r < vForm.z) {
        discard;
    }
    vec3 color = vColor.rgb;
    int kind = int(vForm.x + 0.5);
    if (kind == ${Scar.Star}) {
        float count = 7.0 + floor(seed * 5.0);
        // Near the hole everything is broken into plates, further out only some long cracks go on.
        float broken = smoothstep(0.24, -0.02, r - vForm.z - 0.3 * noise(vec2(p * 4.0 + seed * 60.0)));
        alpha = max(rays(r, angle, count, seed, 0.5, 0.02), plates(r, angle, count + 4.0, seed) * broken * 0.85);
        alpha = max(alpha, (1.0 - smoothstep(0.05, 0.13, r)) * 0.75);
    }
    else if (kind == ${Scar.Scrape}) {
        // It gets wider while the shell digs in, and frays out where that flies on.
        float grooves = noise(vec2(p.x * 1.6 + seed * 9.0, p.y * 60.0 + seed * 70.0)), end = 0.35 + 0.65 * noise(vec2(p.y * 26.0 + seed * 30.0, seed * 50.0));
        float width = 0.15 * smoothstep(-1.0, 0.2, p.x) * (0.7 + 0.6 * noise(vec2(p.x * 5.0, seed * 60.0)));
        alpha = (1.0 - smoothstep(width * 0.6, width + 0.01, abs(p.y))) * (1.0 - smoothstep(end - 0.25, end, p.x)) * (0.4 + 0.6 * step(0.42, grooves));
        color *= mix(0.72, 1.12, step(0.0, p.y));
    }
    else {
        float bolt = max(rays(r, angle, 5.0, seed, 1.5, 0.03), rays(r, angle + 0.5, 12.0, seed + 0.21, 1.8, 0.013) * step(0.16, r));
        alpha = max(bolt, (1.0 - smoothstep(0.04, 0.2, r)) * 0.8);
    }
    alpha *= vColor.a;
    if (alpha < 0.02) {
        discard;
    }
    fragColor = vec4(color * alpha, alpha);
}`;
const viewport = new THREE.Vector4();
/** Cracks, scrapes and burns on ground that nothing digs. They lie on it as sharp as the screen is, no two are the same. Only for the 3D view. */
export class ScarLayer {
    private readonly mesh: THREE.Mesh;
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly material: THREE.RawShaderMaterial;
    private data = new Float32Array(0);
    private buffer?: THREE.InstancedInterleavedBuffer;
    private limit = 0;
    private next = 0;
    private time = 0;
    private lastEnd = 0;
    private slope = { x: 0, y: 0 };
    constructor(private ctx: VfxContext) {
        this.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
        this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER,
            uniforms: { uTime: { value: 0 }, uPixel: { value: 1 } }, side: THREE.DoubleSide,
            transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = (this.mesh = new THREE.Mesh(this.geometry, this.material));
        mesh.renderOrder = RENDER_ORDER;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (renderer, _scene, camera) => {
            renderer.getCurrentViewport(viewport);
            this.material.uniforms.uPixel.value = 2 / Math.max(1e-6, viewport.z * camera.projectionMatrix.elements[0]);
            this.material.uniformsNeedUpdate = true;
        };
        Object.defineProperty(mesh, "visible", { get: () => viewFrame.isSolid && this.lastEnd > this.time });
        ctx.root.add(mesh);
    }
    setLimit(limit: number): void {
        if (limit === this.limit) {
            return;
        }
        this.limit = limit;
        this.next = this.lastEnd = 0;
        this.data = new Float32Array(limit * NUMBERS);
        this.geometry.dispose();
        this.buffer = new THREE.InstancedInterleavedBuffer(this.data, NUMBERS, 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
        ["aPlace", "aForm", "aLie", "aColor"].forEach((name, i) =>
            this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer!, 4, i * 4)));
        this.geometry.instanceCount = limit;
    }
    add({ kind, x, y, z, size, heading, color, hole = 0, strength = 1, seconds }: ScarOptions): void {
        const { ctx: { random, ground, light }, data, slope } = this;
        if (!this.limit) {
            return;
        }
        const i = this.next * NUMBERS;
        this.next = (this.next + 1) % this.limit;
        ground.slope(x, z, slope);
        const isFlat = ground.floorY(x, z, y) > ground.groundY(x, z) + 8;
        const values = [x, y, z, this.time, size, heading ?? random.next() * Math.PI * 2, seconds, kind + 8 * random.int(0, 255),
            isFlat ? 0 : slope.x, isFlat ? 0 : slope.y, hole, strength, shade(color, light.tintAt(x, z)), 0, 0, 0];
        data.set(values, i);
        this.lastEnd = Math.max(this.lastEnd, this.time + seconds);
        this.upload(i, NUMBERS);
    }
    /** The ground was torn up here. */
    clear(x: number, z: number, radius: number): void {
        const { data } = this;
        for (let i = 0; i < data.length; i += NUMBERS) {
            const left = data[i + 3] + data[i + 6] - this.time;
            if (left > SWALLOWED && Math.hypot(data[i] - x, data[i + 2] - z) < radius) {
                data[i + 6] = this.time - data[i + 3] + SWALLOWED;
                this.upload(i, NUMBERS);
            }
        }
    }
    update(dt: number): void {
        this.time += dt;
        this.material.uniforms.uTime.value = this.time;
    }
    dispose(): void {
        this.ctx.root.remove(this.mesh);
        this.geometry.dispose();
        this.material.dispose();
    }
    private upload(start: number, count: number): void {
        const { buffer } = this;
        if (buffer) {
            if (buffer.updateRanges.length > 32) {
                buffer.clearUpdateRanges();
                buffer.addUpdateRange(0, this.data.length);
            }
            else {
                buffer.addUpdateRange(start, count);
            }
            buffer.needsUpdate = true;
        }
    }
}
