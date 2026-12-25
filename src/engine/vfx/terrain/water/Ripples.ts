import * as THREE from "three";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import type { ViewWindow } from "../../core/ViewWindow";
import { AIR_PUSH } from "../paint/waterAir";
/** World units per cell of the field. */
export const RIPPLE_CELL = 17;
/** Things that can move the water in one step. */
const MAX_PUSHES = 32;
const STEP = 1 / 30;
const MAX_STEPS = 2;
/** World units per second that a wave runs. */
const SPEED = 165;
const MAX_SIZE = 768;
/** Steps after the last push until the water is flat again. */
const CALM_STEPS = 360;
const SCREEN = Math.SQRT1_2;
/** A field without a single cell that could be seen. */
const NOTHING = new THREE.Vector4(0, 0, 1, 1);
const FULL_SCREEN = `
in vec3 position;
void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const STEP_SHADER = `
precision highp float;
precision highp int;
/** Height, speed, foam, 1 = water and 0 = land. */
uniform highp sampler2D uState;
uniform highp sampler2D uShore;
uniform vec4 uField;
uniform ivec2 uShift;
uniform ivec2 uCorner;
uniform int uCount;
/** Way of a thing during this step, in cells of the field. */
uniform vec4 uPaths[${MAX_PUSHES}];
/** Radius in cells, height, foam. */
uniform vec3 uPushes[${MAX_PUSHES}];
out vec4 fragColor;
uniform bool uIsBlown;
${AIR_PUSH}
vec4 stateAt(ivec2 cell) {
    ivec2 size = textureSize(uState, 0);
    return cell.x < 0 || cell.y < 0 || cell.x >= size.x || cell.y >= size.y ? vec4(0.0, 0.0, 0.0, 1.0) : texelFetch(uState, cell, 0);
}
void main() {
    ivec2 here = ivec2(gl_FragCoord.xy);
    vec2 cell = vec2(here) + 0.5;
    vec2 turned = (cell + vec2(uCorner)) * ${(RIPPLE_CELL * SCREEN).toFixed(4)};
    vec2 p = vec2(turned.x - turned.y, -turned.x - turned.y);
    if (textureLod(uShore, (p - uField.xy) / uField.zw, 0.0).r <= 0.0) {
        fragColor = vec4(0.0);
        return;
    }
    vec4 own = stateAt(here + uShift);
    vec4 sides[4] = vec4[4](stateAt(here + uShift + ivec2(1, 0)), stateAt(here + uShift - ivec2(1, 0)),
        stateAt(here + uShift + ivec2(0, 1)), stateAt(here + uShift - ivec2(0, 1)));
    float pull = 0.0;
    vec2 mean = vec2(0.0);
    for (int i = 0; i < 4; i++) {
        // Land does not give way: it throws the wave back.
        pull += (sides[i].x - own.x) * sides[i].w;
        mean += mix(own.yz, sides[i].yz, sides[i].w) * 0.25;
    }
    float speed = (mix(own.y, mean.x, 0.12) + pull * ${((SPEED * STEP / RIPPLE_CELL) ** 2).toFixed(5)}) * 0.988;
    float height = (own.x + speed) * 0.996;
    float foam = max(0.0, mix(own.z, mean.y, 0.1) * 0.991 - 0.001);
    for (int i = 0; i < uCount; i++) {
        vec2 way = uPaths[i].zw - uPaths[i].xy;
        vec2 from = cell - uPaths[i].xy;
        float far = length(from - way * clamp(dot(from, way) / max(dot(way, way), 0.0001), 0.0, 1.0)) / uPushes[i].x;
        if (far < 1.0) {
            float share = 1.0 - far * far;
            height += uPushes[i].y * share * share;
            foam = max(foam, uPushes[i].z * share);
        }
    }
    if (uIsBlown) {
        vec2 push = airPush(p);
        height += push.x;
        foam = max(foam, push.y);
    }
    // A single broken number would spread with the waves over the whole sea.
    if (isnan(height) || isnan(speed) || isnan(foam) || !(abs(height) + abs(speed) < 1000.0)) {
        height = speed = foam = 0.0;
    }
    // Waves leave the field without coming back from its edge.
    vec2 rim = min(cell, vec2(textureSize(uState, 0)) - cell);
    float open = smoothstep(0.0, 14.0, min(rim.x, rim.y));
    fragColor = vec4(vec2(height, speed) * open, foam, 1.0);
}`;
/**
 * Waves that run over the water, meet and come back from the bank: a height field around the view,
 * turned like the screen, worked out on the graphics card. `push` moves the water.
 */
export class Ripples {
    readonly stepSeconds = STEP;
    /** Uniforms for whoever wants to see the waves. */
    readonly uniforms = {
        uRipples: { value: null as THREE.Texture | null },
        /** First cell of the field, and its size in cells. */
        uRippleGrid: { value: NOTHING.clone() },
    };
    private last?: THREE.WebGLRenderTarget;
    private next?: THREE.WebGLRenderTarget;
    private scene = new THREE.Scene();
    private camera = new THREE.Camera();
    private material: THREE.RawShaderMaterial;
    private triangle = new THREE.BufferGeometry();
    private paths = Array.from({ length: MAX_PUSHES }, () => new THREE.Vector4());
    private pushes = Array.from({ length: MAX_PUSHES }, () => new THREE.Vector3());
    private count = 0;
    private clock = 0;
    private quiet = CALM_STEPS;
    /** First cell of the field after the last step. */
    private cornerX = 0;
    private cornerY = 0;
    /** @param air Values of `AIR_PUSH` */
    constructor(shore: THREE.Texture, field: THREE.Vector4, air: Record<string, THREE.IUniform>) {
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: FULL_SCREEN,
            fragmentShader: STEP_SHADER,
            uniforms: {
                uState: { value: null },
                uShore: { value: shore },
                uField: { value: field },
                uShift: { value: new THREE.Vector2() },
                uCorner: { value: new THREE.Vector2() },
                uCount: { value: 0 },
                uPaths: { value: this.paths },
                uPushes: { value: this.pushes },
                uIsBlown: { value: false },
                ...air,
            },
            depthTest: false,
            depthWrite: false,
            blending: THREE.NoBlending,
        });
        this.triangle.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
        const mesh = new THREE.Mesh(this.triangle, this.material);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
    }
    /**
     * Presses the water down (`height` below 0) or lifts it along a way.
     * @param foam 0 to 1, how much it churns the water
     */
    push(fromX: number, fromZ: number, toX: number, toZ: number, radius: number, height: number, foam: number): void {
        if (this.count < MAX_PUSHES) {
            const toCell = SCREEN / RIPPLE_CELL;
            this.paths[this.count].set((fromX - fromZ) * toCell, -(fromX + fromZ) * toCell, (toX - toZ) * toCell, -(toX + toZ) * toCell);
            this.pushes[this.count].set(radius / RIPPLE_CELL, height, foam);
            this.count++;
        }
    }
    /** True when it is time to push again and to call `step`. */
    advance(seconds: number): boolean {
        this.clock = Math.min(STEP * MAX_STEPS, this.clock + seconds);
        if (this.clock < STEP) {
            return false;
        }
        this.clock -= STEP;
        return true;
    }
    /** @param isBlown The air moves the water somewhere in the field */
    step(renderer: THREE.WebGLRenderer, { classicBox: view }: ViewWindow, isBlown = false): void {
        this.quiet = this.count || isBlown ? 0 : this.quiet + 1;
        if (this.quiet > CALM_STEPS || !canDrawHeights(renderer)) {
            this.count = 0;
            this.uniforms.uRippleGrid.value.copy(NOTHING);
            return;
        }
        // On the ground a pixel is twice as deep as wide.
        const columns = fit((view.halfWidth * 2 * PIXEL_IN_WORLD) / RIPPLE_CELL);
        const rows = fit((view.halfHeight * 4 * PIXEL_IN_WORLD) / RIPPLE_CELL);
        const x = Math.round((view.centerX * PIXEL_IN_WORLD) / RIPPLE_CELL - columns / 2);
        const y = Math.round((-view.centerY * PIXEL_IN_WORLD * 2) / RIPPLE_CELL - rows / 2);
        for (let i = 0; i < this.count; i++) {
            const path = this.paths[i];
            path.set(path.x - x, path.y - y, path.z - x, path.w - y);
        }
        if (this.next?.width !== columns || this.next.height !== rows) {
            this.next?.dispose();
            this.next = createTarget(columns, rows);
        }
        const { uState, uShift, uCorner, uCount, uIsBlown } = this.material.uniforms;
        const { uRipples, uRippleGrid } = this.uniforms;
        uState.value = uRipples.value;
        uShift.value.set(x - this.cornerX, y - this.cornerY);
        uCorner.value.set(x, y);
        uCount.value = this.count;
        uIsBlown.value = isBlown;
        const before = renderer.getRenderTarget();
        renderer.setRenderTarget(this.next);
        renderer.render(this.scene, this.camera);
        renderer.setRenderTarget(before);
        [this.last, this.next] = [this.next, this.last];
        uRipples.value = this.last.texture;
        uRippleGrid.value.set(x, y, columns, rows);
        this.cornerX = x;
        this.cornerY = y;
        this.count = 0;
    }
    /** One step of a water that has nearly come to rest. */
    rehearse(renderer: THREE.WebGLRenderer, view: ViewWindow): void {
        this.quiet = CALM_STEPS - 1;
        this.step(renderer, view);
    }
    dispose(): void {
        this.last?.dispose();
        this.next?.dispose();
        this.material.dispose();
        this.triangle.dispose();
    }
}
/** Old devices can only draw colours of a byte each, the water stays without waves there. */
function canDrawHeights({ extensions }: THREE.WebGLRenderer): boolean {
    return extensions.has("EXT_color_buffer_float") || extensions.has("EXT_color_buffer_half_float");
}
function createTarget(columns: number, rows: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(columns, rows, {
        type: THREE.HalfFloatType,
        magFilter: THREE.LinearFilter,
        minFilter: THREE.LinearFilter,
        depthBuffer: false,
    });
}
/** Cells along a side of the field: some more than the view, and no new field for every small change of its size. */
function fit(cells: number): number {
    return Math.min(MAX_SIZE, Math.ceil(cells / 32 + 1) * 32);
}
