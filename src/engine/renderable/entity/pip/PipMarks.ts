import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { PixelLines } from "@/engine/gfx/pixel/PixelLines";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { QuadInstances } from "@/engine/gfx/pixel/QuadInstances";
import { reportFailure } from "@/engine/gfx/pixel/reportFailure";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
export interface PipMarkSource {
    /** Paints what is to be seen in this frame. False means that there is nothing left to paint. */
    paintMarks(marks: PipMarks, now: number): boolean;
}
enum MarkKind {
    Rect = 0,
    Meter = 1,
    Frame = 2,
    Chevron = 3
}
/** World units per sprite pixel, seen from the camera. */
const SPRITE_PIXEL = Coords.ISO_WORLD_SCALE * Coords.COS_ISO_CAMERA_BETA;
const RENDER_ORDER = 1000001;
const LINE_RENDER_ORDER = 999990;
const vertexShader = `
attribute vec3 anchor;
attribute vec4 box;
attribute vec4 tint;
attribute vec4 shape;
varying vec2 vSpot;
varying vec2 vSize;
varying vec4 vTint;
varying vec4 vShape;
void main() {
    vSpot = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5) * box.zw;
    vSize = box.zw;
    vTint = tint;
    vShape = shape;
    vec4 view = viewMatrix * vec4(anchor, 1.0);
    view.xy += vec2(box.x + vSpot.x, box.y - vSpot.y) * ${SPRITE_PIXEL.toFixed(6)};
    gl_Position = projectionMatrix * view;
}`;
/** Works in whole sprite pixels, so the marks have the same grid as the health bars. */
const fragmentShader = `
uniform vec3 ink;
varying vec2 vSpot;
varying vec2 vSize;
varying vec4 vTint;
varying vec4 vShape;
const float INK_OPACITY = 0.7;
void main() {
    vec2 spot = floor(vSpot);
    vec2 rest = vSize - 1.0 - spot;
    bool isInk = false;
    bool isDim = false;
    if (vShape.x > 2.5) {
        float depth = spot.y - abs(spot.x - floor(vSize.x * 0.5));
        if (depth < 0.0 || depth > vShape.y + 1.0) {
            discard;
        }
        isInk = depth < 1.0 || depth > vShape.y;
    }
    else if (vShape.x > 1.5) {
        vec2 edge = min(spot, rest);
        float across = min(edge.x, edge.y);
        float along = max(edge.x, edge.y);
        if (across > vShape.z + 1.0 || along >= vShape.y || edge.x + edge.y < 1.0 || (vShape.w > 0.5 && spot.y < rest.y)) {
            discard;
        }
        isInk = across < 1.0 || across > vShape.z || along >= vShape.y - 1.0;
    }
    else if (vShape.x > 0.5) {
        float inner = vSize.x - 2.0;
        float at = spot.x - 1.0;
        float segment = floor(at * vShape.y / (inner + 1.0));
        bool isGap = floor((at + 1.0) * vShape.y / (inner + 1.0)) > segment;
        isInk = at < 0.0 || at >= inner || rest.y < 1.0 || isGap;
        isDim = at >= vShape.z;
    }
    vec4 color = isDim ? vec4(vTint.rgb * 0.08, vTint.a) : vTint;
    gl_FragColor = isInk ? vec4(ink, INK_OPACITY * vTint.a) : color;
    #include <colorspace_fragment>
}`;
/**
 * Moving marks on top of units: lost health, reload bars, selection frames. The sprites of the overlay are batched and
 * costly to change, so everything that changes from frame to frame is collected here and drawn at once.
 * There is one instance per scene. It asks its sources after all objects have moved, so the marks never lag behind.
 */
export class PipMarks {
    private static readonly instances = new WeakMap<THREE.Object3D, PipMarks>();
    /** Lines in world space, for buildings. */
    readonly lines = new PixelLines(24, { renderOrder: LINE_RENDER_ORDER, depthTest: true });
    /** Whether marks may move, the same for all sources of a frame. */
    hasMotion = true;
    private readonly items = new QuadInstances(32, [["anchor", 3], ["box", 4], ["tint", 4], ["shape", 4]]);
    private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
    private readonly sources = new Set<PipMarkSource>();
    private userCount = 0;
    private lastTime?: number;
    private nextTime = 0;
    private hasFailed = false;
    /** The marks of the scene that shows this object, undefined as long as it is not part of a scene. */
    static acquire(object: THREE.Object3D): PipMarks | undefined {
        let root = object;
        while (root.parent) {
            root = root.parent;
        }
        if (!(root as THREE.Scene).isScene) {
            return undefined;
        }
        let marks = PipMarks.instances.get(root);
        if (!marks) {
            marks = new PipMarks(root);
            PipMarks.instances.set(root, marks);
        }
        marks.userCount++;
        return marks;
    }
    private constructor(private readonly root: THREE.Object3D) {
        this.mesh = new THREE.Mesh(this.items.geometry, new THREE.ShaderMaterial({
            uniforms: { ink: { value: new THREE.Color(PixelRamps.ink[0]) } },
            vertexShader,
            fragmentShader,
            transparent: true,
            depthTest: false,
            depthWrite: false,
        }));
        this.mesh.name = "pip_marks";
        this.mesh.renderOrder = RENDER_ORDER;
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
        this.mesh.raycast = (): void => { };
        // Matrices are updated when every object has reached its place for this frame. The mesh comes last in the scene.
        this.mesh.updateMatrixWorld = (): void => this.collect();
        root.add(this.lines.mesh, this.mesh);
    }
    /** To be called in every frame in which the source has something to show. */
    request(source: PipMarkSource, now: number): void {
        this.sources.add(source);
        this.nextTime = now;
    }
    /** @param source None if whoever acquired it has never requested anything */
    release(source?: PipMarkSource): void {
        if (source) {
            this.sources.delete(source);
            this.lastTime = undefined;
        }
        if (--this.userCount <= 0) {
            PipMarks.instances.delete(this.root);
            this.root.remove(this.lines.mesh, this.mesh);
            this.lines.dispose();
            this.items.dispose();
            this.mesh.material.dispose();
        }
    }
    private collect(): void {
        if (this.nextTime === this.lastTime || this.hasFailed) {
            return;
        }
        this.lastTime = this.nextTime;
        this.hasMotion = isUiMotionOn();
        this.items.begin();
        this.lines.begin();
        try {
            for (const source of this.sources) {
                if (!source.paintMarks(this, this.nextTime)) {
                    this.sources.delete(source);
                }
            }
        }
        catch (error) {
            this.hasFailed = true;
            this.items.begin();
            this.lines.begin();
            reportFailure("Unit marks", error);
        }
        this.items.end();
        this.lines.end();
        this.mesh.visible = this.items.itemCount > 0;
    }
    /** Positions are given in sprite pixels from the anchor, y upwards, and name the top left corner. */
    addRect(anchor: THREE.Vector3, x: number, y: number, width: number, height: number, color: THREE.Color, opacity = 1): void {
        this.add(MarkKind.Rect, anchor, x, y, width, height, color, opacity, 0, 0, 0);
    }
    /** Bar of `segments` with a dark edge at the left, the right and the bottom. `lit` pixels are filled. */
    addMeter(anchor: THREE.Vector3, x: number, y: number, width: number, height: number, segments: number, lit: number, color: THREE.Color): void {
        this.add(MarkKind.Meter, anchor, x, y, width, height, color, 1, segments, lit, 0);
    }
    /** Corner brackets. An arm longer than the box gives a closed frame. */
    addFrame(anchor: THREE.Vector3, x: number, y: number, width: number, height: number, arm: number, thickness: number, color: THREE.Color, isBottomOnly = false): void {
        this.add(MarkKind.Frame, anchor, x, y, width, height, color, 1, arm, thickness, Number(isBottomOnly));
    }
    /** Arrow head that points up. */
    addChevron(anchor: THREE.Vector3, x: number, y: number, width: number, thickness: number, color: THREE.Color): void {
        this.add(MarkKind.Chevron, anchor, x, y, width, Math.ceil(width / 2) + thickness + 1, color, 1, thickness, 0, 0);
    }
    private add(kind: MarkKind, anchor: THREE.Vector3, x: number, y: number, width: number, height: number, color: THREE.Color, opacity: number, a: number, b: number, c: number): void {
        const offset = this.items.next();
        const { data } = this.items;
        data[offset] = anchor.x;
        data[offset + 1] = anchor.y;
        data[offset + 2] = anchor.z;
        data[offset + 3] = x;
        data[offset + 4] = y;
        data[offset + 5] = width;
        data[offset + 6] = height;
        data[offset + 7] = color.r;
        data[offset + 8] = color.g;
        data[offset + 9] = color.b;
        data[offset + 10] = opacity;
        data[offset + 11] = kind;
        data[offset + 12] = a;
        data[offset + 13] = b;
        data[offset + 14] = c;
    }
}
