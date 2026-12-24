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
    Node = 4,
    /** Used by `addSign`. */
    Sign = 5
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
/** Milliseconds in which the dashes go on by one art pixel. */
const MARCH_INTERVAL = 70;
/** Art pixels between the place a sign belongs to and the upper rim of its plate. */
const SIGN_TOP = 14;
/** Art pixels between two signs for the same place. */
const SIGN_STEP = 9;
/** Largest number on a sign, plus one. */
const SIGN_NUMBERS = 100;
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
    // The art pixels go along with what they belong to, in steps of the smallest pixel the screen has.
    vOrigin = floor(start * pixelScale + 0.5) / pixelScale;
    vColor = lineColor;
    vShape = lineShape;
    float radius = lineShape.y;
    if (lineShape.x > 4.5) {
        radius = ${SIGN_TOP}.0 + 1.0;
        vOrigin.x += floor(lineShape.y / ${SIGN_NUMBERS}.0) * ${SIGN_STEP * CELL}.0;
    }
    float reach = (isMark ? radius + 2.0 : 3.0) * ${CELL}.0;
    float side = position.x * 0.5 + 0.5;
    vec2 point = vOrigin + vDirection * (side * vLength + position.x * reach) + vec2(-vDirection.y, vDirection.x) * position.y * reach;
    float depth = mix(clipStart.z / clipStart.w, clipEnd.z / clipEnd.w, side);
    gl_Position = vec4((point * pixelScale - viewport.xy) / viewport.zw * 2.0 - 1.0, depth, 1.0);
}`;
/**
 * Every fragment asks for the centre of its art pixel, so lines come out as hard 2x2 steps at any angle.
 * Only the ends of the dashes are as strong as they cover their art pixel, otherwise the dashes would march in jerks.
 */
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
const float PLATE = 0.8;
/** Three columns and five rows for each digit, a bit for an art pixel. */
const int DIGITS[10] = int[10](31599, 11415, 29671, 29647, 23497, 31183, 31215, 29257, 31727, 31695);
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
bool isDigit(int digit, float column, float row) {
    return column >= 0.0 && column < 3.0 && row >= 0.0 && row < 5.0 && ((DIGITS[digit] >> (14 - 3 * int(row) - int(column))) & 1) == 1;
}
/** Kind of the art pixel and how dark the plate is. Only the first sign at a place has a pole. */
vec2 getSign(vec2 cell, int number, bool hasPole) {
    float width = number > 9 ? 5.0 : 3.0;
    float side = abs(cell.x);
    float height = abs(cell.y - ${SIGN_TOP - 4}.0);
    if (height > 5.5) {
        return vec2(!hasPole || cell.y < 3.0 || cell.y > ${SIGN_TOP - 8}.5 || side > 1.5 ? 0.0 : side < 0.5 ? FILL : OUTLINE, 0.0);
    }
    if (side < width - 0.5 && height < 3.5) {
        float row = ${SIGN_TOP - 2}.0 - cell.y;
        bool isInk = number > 9 ? isDigit(number / 10, cell.x + 3.0, row) || isDigit(number % 10, cell.x - 1.0, row) : isDigit(number, cell.x + 1.0, row);
        return isInk ? vec2(FILL, 0.0) : vec2(0.0, PLATE);
    }
    bool isRim = side < width + 0.5 && height < 4.5;
    bool isCorner = side > width - 0.5 && height > 3.5;
    bool isPole = hasPole && side < 0.5 && cell.y < ${SIGN_TOP - 8}.0;
    return vec2(isPole || isRim && !isCorner ? FILL : side < width + 1.5 && !(side > width + 0.5 && height > 4.5) ? OUTLINE : 0.0, 0.0);
}
/** How much of the art pixel belongs to a dash and how much to a dash with its rim. */
vec2 getDash(float along) {
    float period = pattern.x + pattern.y;
    float far = abs(mod(along - march - 0.5 * pattern.x + 0.5 * period, period) - 0.5 * period) - 0.5 * pattern.x;
    return clamp(0.5 - vec2(far, far - ${CELL}.0) / ${CELL}.0, 0.0, 1.0);
}
vec2 getLine(vec2 offset, float style) {
    float along = dot(offset, vDirection);
    float across = abs(dot(offset, vec2(-vDirection.y, vDirection.x))) / max(abs(vDirection.x), abs(vDirection.y));
    bool isRim = style > 1.5 && style < 2.5;
    float overhang = isRim ? ${CELL}.0 : 0.0;
    if (across >= 3.0 || along < pattern.z - overhang || along > vLength - pattern.w + overhang) {
        return vec2(0.0);
    }
    float core = across < 1.0 ? 1.0 : 0.0;
    if (isRim) {
        return vec2(0.0, 1.0);
    }
    if (style > 2.5) {
        return vec2(core, 0.0);
    }
    vec2 dash = style < 0.5 ? getDash(along) : vec2(1.0);
    return vec2(core * dash.x, dash.y);
}
void main() {
    // The middle of an art pixel lies on the origin, otherwise a line straight up would run between two of them.
    vec2 cell = floor((gl_FragCoord.xy / pixelScale - vOrigin) / ${CELL}.0 + 0.5);
    // How much of the pixel has the colour, and how dark the rest is.
    float fill;
    float ink;
    if (vShape.x > 0.5) {
        vec2 mark = vShape.x > 4.5 ? getSign(cell, int(mod(vShape.y + 0.5, ${SIGN_NUMBERS}.0)), vShape.y < ${SIGN_NUMBERS}.0) : vec2(getMark(abs(cell), vShape.x, vShape.y), 0.0);
        fill = mark.x > 1.5 ? 1.0 : 0.0;
        ink = mark.x > 0.5 ? outlineOpacity : mark.y;
    }
    else {
        vec2 line = getLine(cell * ${CELL}.0, vShape.y);
        fill = line.x;
        ink = line.y * outlineOpacity;
    }
    float cover = fill + (1.0 - fill) * ink;
    if (cover < 0.01) {
        discard;
    }
    gl_FragColor = vec4(mix(outlineColor, vColor, fill / cover), cover * opacity);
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
    /**
     * A number on a pole above its place.
     * @param slot Number of signs that already stand there, this one gets the space beside them
     */
    addSign(at: THREE.Vector3, number: number, slot: number, color: THREE.Color): void {
        this.add(at, at, color, LineMark.Sign, Math.min(SIGN_NUMBERS - 1, number) + slot * SIGN_NUMBERS);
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
        march.value = isMoving ? (now / MARCH_INTERVAL * CELL) % (pattern.value.x + pattern.value.y) : 0;
    }
    dispose(): void {
        this.items.dispose();
        this.mesh.material.dispose();
    }
}
