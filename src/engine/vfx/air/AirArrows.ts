import * as THREE from "three";
import type { VfxContext } from "../core/VfxContext";
import { toPlace } from "../weather/places";
import type { Flow } from "./AirField";
import { clamp } from "./shapes";
/** What the arrows show. Everything may be left out. All lengths in world units (51.2 = 1 m). */
export interface ArrowOptions {
    /** Height above the ground of a layer of arrows, or several of them. Usually 40. */
    heights?: readonly number[];
    /** Instead of layers a wall of arrows that stands on the ground: a place in the middle of its foot, its direction in radians (0 = along x) and its size. */
    wall?: { x: number; z: number; angle?: number; width?: number; height?: number };
    /** World units between two arrows. */
    step?: number;
    /** World units around the middle of the view, or around `x` and `z`. */
    reach?: number;
    x?: number;
    z?: number;
    /** Only rotors, explosions, engines and fires, without the wind of the weather. */
    onlySources?: boolean;
    /** World units per second that make an arrow as long as the way to the next one, and that are drawn red. */
    storm?: number;
    /** Slower air has no arrow. */
    faint?: number;
}
/** More are not drawn. */
const MOST = 6000;
/** A shaft of two triangles and a head of one. */
const CORNERS = 9;
/** Width of the shaft and of the head as shares of the length of the longest arrow. */
const SHAFT = 0.07;
const HEAD = 0.2;
/** Colours from calm air to a storm and beyond. */
const COLORS = [[0.35, 0.6, 1], [0.25, 0.95, 0.75], [1, 0.95, 0.25], [1, 0.25, 0.1], [1, 0.2, 0.9]] as const;
const flow: Flow = { x: 0, y: 0, z: 0 };
const way = new THREE.Vector3();
const eye = new THREE.Vector3();
const aside = new THREE.Vector3();
/**
 * Draws the wind as arrows over everything, to see what `AirField` does. Nothing in the game switches it on, only a script:
 * `__ra2debug.worldView.vfx.find("air").arrows.show({ heights: [40] })` and `.hide()`.
 */
export class AirArrows {
    private options?: ArrowOptions;
    private mesh?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    private count = 0;
    constructor(private readonly ctx: VfxContext) { }
    show(options: ArrowOptions = {}): void {
        this.options = options;
        if (!this.mesh) {
            const geometry = new THREE.BufferGeometry();
            for (const name of ["position", "color"]) {
                geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MOST * CORNERS * 3), 3).setUsage(THREE.DynamicDrawUsage));
            }
            const material = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, fog: false });
            material.toneMapped = false;
            const mesh = (this.mesh = new THREE.Mesh(geometry, material));
            mesh.renderOrder = 1e6;
            mesh.frustumCulled = false;
            mesh.raycast = () => { };
            this.ctx.root.add(mesh);
        }
    }
    hide(): void {
        this.options = undefined;
        if (this.mesh) {
            this.ctx.root.remove(this.mesh);
            this.mesh.geometry.dispose();
            this.mesh.material.dispose();
            this.mesh = undefined;
        }
    }
    update(): void {
        const { options, mesh, ctx: { view, ground, source } } = this;
        if (!options || !mesh) {
            return;
        }
        this.count = 0;
        eye.set(0, 0, 1).applyQuaternion(source.scene.camera.quaternion);
        const { wall, step = wall ? 60 : 128, heights = [40] } = options;
        if (wall) {
            const { angle = 0, width = 1600, height = 900 } = wall, columns = Math.floor(width / step / 2);
            for (let column = -columns; column <= columns; column++) {
                const x = wall.x + Math.cos(angle) * column * step, z = wall.z + Math.sin(angle) * column * step, floor = ground.groundY(x, z);
                for (let up = step / 2; up < height; up += step) {
                    this.add(x, floor + up, z, step);
                }
            }
        }
        else {
            const middle = toPlace(view.centerX, view.centerY), reach = options.reach ?? Math.min(40, Math.sqrt(MOST / heights.length) / 2) * step;
            const count = Math.floor(reach / step), middleX = Math.round((options.x ?? middle.x) / step), middleZ = Math.round((options.z ?? middle.z) / step);
            for (const height of heights) {
                for (let row = -count; row <= count; row++) {
                    for (let column = -count; column <= count; column++) {
                        // They stay at their places while the camera moves.
                        const x = (middleX + column) * step, z = (middleZ + row) * step, y = Math.max(ground.groundY(x, z), ground.roofY(x, z)) + height;
                        if (view.contains(x, y, z, 40)) {
                            this.add(x, y, z, step);
                        }
                    }
                }
            }
        }
        const { position, color } = mesh.geometry.attributes;
        position.needsUpdate = color.needsUpdate = true;
        mesh.geometry.setDrawRange(0, this.count * CORNERS);
    }
    private add(x: number, y: number, z: number, step: number): void {
        const { air } = this.ctx, { onlySources, storm = 1400, faint = 12 } = this.options!;
        if (this.count >= MOST) {
            return;
        }
        if (onlySources) {
            flow.x = flow.y = flow.z = 0;
            air.sourcesAt(x, y, z, flow);
        }
        else {
            air.at(x, y, z, flow);
        }
        const speed = Math.hypot(flow.x, flow.y, flow.z);
        if (!(speed > faint)) {
            return;
        }
        // Weak wind is still seen: the length grows with the root of the speed.
        const share = Math.sqrt(speed / storm), length = step * 0.95 * Math.min(1.5, share);
        way.set(flow.x, flow.y, flow.z).multiplyScalar(length / speed);
        aside.crossVectors(way, eye);
        const across = aside.length(), wide = step * Math.min(1, 0.5 + share * 0.5);
        aside.multiplyScalar(across > 0.001 ? 1 / across : 0);
        const { position, color } = this.mesh!.geometry.attributes, at = this.count * CORNERS, neck = Math.max(0, 1 - (HEAD * 1.4 * wide) / length);
        const corner = (index: number, along: number, side: number) =>
            (position as THREE.BufferAttribute).setXYZ(at + index, x + way.x * along + aside.x * side, y + way.y * along + aside.y * side, z + way.z * along + aside.z * side);
        const half = (SHAFT * wide) / 2, head = (HEAD * wide) / 2;
        corner(0, 0, -half);
        corner(1, 0, half);
        corner(2, neck, half);
        corner(3, 0, -half);
        corner(4, neck, half);
        corner(5, neck, -half);
        corner(6, neck, -head * 2);
        corner(7, neck, head * 2);
        corner(8, 1, 0);
        const shade = clamp(speed / storm / 1.3) * (COLORS.length - 1), first = Math.min(COLORS.length - 2, Math.floor(shade)), mix = shade - first;
        for (let i = 0; i < CORNERS; i++) {
            const [r, g, b] = COLORS[first].map((value, item) => value + (COLORS[first + 1][item] - value) * mix);
            (color as THREE.BufferAttribute).setXYZ(at + i, r, g, b);
        }
        this.count++;
    }
}
