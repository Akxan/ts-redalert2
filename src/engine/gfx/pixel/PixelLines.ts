import * as THREE from "three";
import { PixelRamps } from "./PixelRamps";
import { QuadInstances } from "./QuadInstances";
/** Signs that end a line or stand alone. Their radius is counted in art pixels. */
export enum LineMark {
    Dot = 1,
    /** Diamond with a core: a place to go to. */
    Diamond = 2,
    /** Corner brackets: something to shoot at. */
    Brackets = 3,
    /** Square with a core: a point on a route. */
    Node = 4
}
export enum LineStyle {
    Dashed = 0,
    Solid = 1,
    /** Only the dark rim. For lines that meet: all rims first, then all cores. */
    Rim = 2,
    /** Only the coloured core. */
    Core = 3
}
export interface PixelLinesLook {
    /** Length of a dash and of the space behind it in screen pixels. */
    dash: number;
    gap: number;
    opacity: number;
    outlineOpacity: number;
}
export interface PixelLinesOptions extends Partial<PixelLinesLook> {
    renderOrder?: number;
    depthTest?: boolean;
    /** Screen pixels that stay free at both ends of a line. */
    trimStart?: number;
    trimEnd?: number;
}
/** Screen pixels per art pixel. */
const CELL = 2;
const MARCH_INTERVAL = 70;
const vertexShader = `
attribute vec3 lineStart;
attribute vec3 lineEnd;
attribute vec3 lineColor;
attribute vec2 lineShape;
uniform vec4 viewport;
uniform float pixelScale;
varying vec2 vOrigin;
varying vec2 vDirection;
varying float vLength;
varying vec3 vColor;
varying vec2 vShape;
vec2 toScreen(vec4 clip) {
    return (viewport.xy + (clip.xy / clip.w * 0.5 + 0.5) * viewport.zw) / pixelScale;
}
void main() {
    vec4 clipStart = projectionMatrix * modelViewMatrix * vec4(lineStart, 1.0);
    vec4 clipEnd = projectionMatrix * modelViewMatrix * vec4(lineEnd, 1.0);
    vec2 start = toScreen(clipStart);
    vec2 way = toScreen(clipEnd) - start;
    bool isMark = lineShape.x > 0.5;
    vLength = isMark ? 0.0 : length(way);
    vDirection = vLength > 0.0 ? way / vLength : vec2(1.0, 0.0);
    vOrigin = isMark ? (floor(start / ${CELL}.0) + 0.5) * ${CELL}.0 : start;
    vColor = lineColor;
    vShape = lineShape;
    float reach = (isMark ? lineShape.y + 2.0 : 3.0) * ${CELL}.0;
    float side = position.x * 0.5 + 0.5;
    vec2 point = vOrigin + vDirection * (side * vLength + position.x * reach) + vec2(-vDirection.y, vDirection.x) * position.y * reach;
    float depth = mix(clipStart.z / clipStart.w, clipEnd.z / clipEnd.w, side);
    gl_Position = vec4((point * pixelScale - viewport.xy) / viewport.zw * 2.0 - 1.0, depth, 1.0);
}`;
/** Every fragment asks for the centre of its art pixel, so lines come out as hard 2x2 steps at any angle. */
const fragmentShader = `
uniform vec3 outlineColor;
uniform float outlineOpacity;
uniform float opacity;
uniform float pixelScale;
uniform vec4 pattern;
uniform float march;
varying vec2 vOrigin;
varying vec2 vDirection;
varying float vLength;
varying vec3 vColor;
varying vec2 vShape;
const float FILL = 2.0;
const float OUTLINE = 1.0;
float ring(float steps, float radius) {
    float gap = abs(steps - radius);
    return gap < 0.5 ? FILL : gap < 1.5 ? OUTLINE : 0.0;
}
float getMark(vec2 grid, float kind, float radius) {
    float far = max(grid.x, grid.y);
    float near = min(grid.x, grid.y);
    float core = far < 0.5 ? FILL : far < 1.5 ? OUTLINE : 0.0;
    if (kind < 1.5) {
        return far < radius + 0.5 ? FILL : far < radius + 1.5 && near < radius + 0.5 ? OUTLINE : 0.0;
    }
    if (kind < 2.5) {
        return max(core, ring(grid.x + grid.y, radius));
    }
    if (kind < 3.5) {
        return near > radius - 2.5 ? ring(far, radius) : near > radius - 3.5 ? min(OUTLINE, ring(far, radius)) : 0.0;
    }
    return max(core, ring(far, radius));
}
float getLine(vec2 offset, float style) {
    float along = dot(offset, vDirection);
    float across = abs(dot(offset, vec2(-vDirection.y, vDirection.x))) / max(abs(vDirection.x), abs(vDirection.y));
    bool isRim = style > 1.5 && style < 2.5;
    float overhang = isRim ? ${CELL}.0 : 0.0;
    if (across >= 3.0 || along < pattern.z - overhang || along > vLength - pattern.w + overhang) {
        return 0.0;
    }
    if (isRim) {
        return OUTLINE;
    }
    if (style > 2.5) {
        return across < 1.0 ? FILL : 0.0;
    }
    if (style < 0.5) {
        float period = pattern.x + pattern.y;
        float phase = mod(along - march, period);
        if (phase > pattern.x) {
            return phase < pattern.x + ${CELL}.0 || phase > period - ${CELL}.0 ? OUTLINE : 0.0;
        }
    }
    return across < 1.0 ? FILL : OUTLINE;
}
void main() {
    vec2 offset = (floor(gl_FragCoord.xy / pixelScale / ${CELL}.0) + 0.5) * ${CELL}.0 - vOrigin;
    float state = vShape.x > 0.5 ? getMark(abs(floor(offset / ${CELL}.0 + 0.5)), vShape.x, vShape.y) : getLine(offset, vShape.y);
    if (state < 0.5) {
        discard;
    }
    gl_FragColor = state > 1.5 ? vec4(vColor, opacity) : vec4(outlineColor, outlineOpacity * opacity);
    #include <colorspace_fragment>
}`;
/**
 * Marching pixel dashes and target signs in world space, all in one draw call and with a constant size on the screen.
 * Usage: `begin()`, any number of `addLine`/`addMark`, `end()`; then `animate()` per frame.
 */
export class PixelLines {
    readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
    private readonly items: QuadInstances;
    constructor(capacity: number, options: PixelLinesOptions = {}) {
        const { renderOrder = 0, depthTest = false, dash = 8, gap = 8, trimStart = 0, trimEnd = 0, opacity = 1, outlineOpacity = 0.6 } = options;
        const viewport = new THREE.Vector4(0, 0, 1, 1);
        this.items = new QuadInstances(Math.max(1, capacity), [["lineStart", 3], ["lineEnd", 3], ["lineColor", 3], ["lineShape", 2]]);
        this.mesh = new THREE.Mesh(this.items.geometry, new THREE.ShaderMaterial({
            uniforms: {
                viewport: { value: viewport },
                pixelScale: { value: 1 },
                outlineColor: { value: new THREE.Color(PixelRamps.ink[0]) },
                outlineOpacity: { value: outlineOpacity },
                opacity: { value: opacity },
                pattern: { value: new THREE.Vector4(dash, gap, trimStart, trimEnd) },
                march: { value: 0 },
            },
            vertexShader,
            fragmentShader,
            transparent: true,
            depthTest,
            depthWrite: false,
        }));
        this.mesh.renderOrder = renderOrder;
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
        this.mesh.raycast = (): void => { };
        this.mesh.onBeforeRender = (renderer, _scene, camera): void => {
            renderer.getCurrentViewport(viewport);
            this.mesh.material.uniforms.pixelScale.value = camera.userData.pixelScale ?? 1;
        };
    }
    get itemCount(): number {
        return this.items.itemCount;
    }
    setLook({ dash, gap, opacity, outlineOpacity }: PixelLinesLook): void {
        const { uniforms } = this.mesh.material;
        uniforms.pattern.value.x = dash;
        uniforms.pattern.value.y = gap;
        uniforms.opacity.value = opacity;
        uniforms.outlineOpacity.value = outlineOpacity;
    }
    begin(): void {
        this.items.begin();
    }
    /** The dashes march from `from` to `to`. */
    addLine(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color, style = LineStyle.Dashed): void {
        this.add(from, to, color, 0, style);
    }
    addMark(at: THREE.Vector3, mark: LineMark, radius: number, color: THREE.Color): void {
        this.add(at, at, color, mark, radius);
    }
    private add(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color, kind: number, detail: number): void {
        const offset = this.items.next();
        const { data } = this.items;
        data[offset] = from.x;
        data[offset + 1] = from.y;
        data[offset + 2] = from.z;
        data[offset + 3] = to.x;
        data[offset + 4] = to.y;
        data[offset + 5] = to.z;
        data[offset + 6] = color.r;
        data[offset + 7] = color.g;
        data[offset + 8] = color.b;
        data[offset + 9] = kind;
        data[offset + 10] = detail;
    }
    end(): void {
        this.items.end();
        this.mesh.visible = this.items.itemCount > 0;
    }
    animate(now: number, isMoving: boolean): void {
        const { march, pattern } = this.mesh.material.uniforms;
        march.value = isMoving ? (Math.floor(now / MARCH_INTERVAL) * CELL) % (pattern.value.x + pattern.value.y) : 0;
    }
    dispose(): void {
        this.items.dispose();
        this.mesh.material.dispose();
    }
}
