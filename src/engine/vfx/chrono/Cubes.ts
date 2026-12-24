import * as THREE from "three";
import { createSolidMesh, skipMeasuring, SolidMaterial } from "@/engine/view3d/material/SolidMaterial";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { Phase } from "@/engine/view3d/phase/Phase";
import { BODIES, BODY_ROWS, CUBE_FRAGMENT, CUBE_VERTEX, FLIGHT } from "./cubeShader";
import { findCubes } from "./modelCubes";
/** At the end of its course nothing of a body is left, not even in the air. */
export const COURSE_END = 1 + FLIGHT;
/** A figure whose cubes are in the air. Set the course, everything else follows from that. */
export class CubeBody {
    /** 0 = whole .. `COURSE_END` = all of it is gone. */
    course = 0;
    /** The point into which the cubes are drawn, and how far they turn around it, in radians. */
    readonly goal = new THREE.Vector3();
    swirl = 2.4;
    glow = 1;
    readonly place = new THREE.Vector3();
    readonly turn = new THREE.Quaternion();
    scale = 1;
    first = 0;
    constructor(readonly phase: Phase, readonly count: number) { }
    /** Keeps the cubes where the figure is. */
    follow({ place, turn, scale }: Figure): void {
        this.place.copy(place);
        this.turn.copy(turn);
        this.scale = scale;
    }
}
/** The cubes that fly off things on their way through time, all of them in one draw call. */
export class Cubes {
    readonly mesh: THREE.Mesh;
    private readonly cells: THREE.InstancedBufferAttribute;
    private readonly inks: THREE.InstancedBufferAttribute;
    private readonly rows: THREE.Vector4[] = Array.from({ length: BODIES * BODY_ROWS }, () => new THREE.Vector4());
    private readonly bodies: CubeBody[] = [];
    private readonly geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
    private readonly material: SolidMaterial;
    private used = 0;
    constructor(private readonly capacity: number) {
        const { geometry } = this;
        const { corners, sides, index } = createBox();
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(corners, 3));
        geometry.setAttribute("aSide", new THREE.BufferAttribute(sides, 3));
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
        geometry.setAttribute("aCube", this.cells = new THREE.InstancedBufferAttribute(new Int8Array(capacity * 4), 4));
        geometry.setAttribute("aInk", this.inks = new THREE.InstancedBufferAttribute(new Uint8Array(capacity * 4), 4, true));
        geometry.instanceCount = 0;
        this.material = new SolidMaterial({ vertex: CUBE_VERTEX, fragment: CUBE_FRAGMENT, uniforms: { uBodies: { value: this.rows } } });
        this.mesh = createSolidMesh(geometry, this.material);
        this.mesh.visible = false;
    }
    /** @param color Of the owner @returns Undefined if there is no room for more */
    take(figure: Figure, phase: Phase, color: number): CubeBody | undefined {
        const { bodies, capacity, used } = this;
        if (bodies.length >= BODIES || used >= capacity) {
            return undefined;
        }
        const { cells, colors, count } = findCubes(figure, phase, color), kept = Math.min(count, capacity - used), number = bodies.length;
        const body = new CubeBody(phase, kept), to = this.cells.array, ink = this.inks.array;
        body.follow(figure);
        body.first = used;
        // When there is no room for all of them, every second or third one is missing and not a whole side.
        for (let i = 0; i < kept; i++) {
            const from = Math.floor(i * count / kept) * 3, at = (used + i) * 4;
            to[at] = cells[from];
            to[at + 1] = cells[from + 1];
            to[at + 2] = cells[from + 2];
            to[at + 3] = number;
            ink[at] = colors[from];
            ink[at + 1] = colors[from + 1];
            ink[at + 2] = colors[from + 2];
            ink[at + 3] = 255;
        }
        bodies.push(body);
        this.upload(used, used + kept);
        return body;
    }
    release(body: CubeBody): void {
        const { bodies, cells, inks } = this, number = bodies.indexOf(body);
        if (number < 0) {
            return;
        }
        bodies.splice(number, 1);
        const end = body.first + body.count;
        for (const { array } of [cells, inks]) {
            array.copyWithin(body.first * 4, end * 4, this.used * 4);
        }
        const used = this.used - body.count;
        for (let i = body.first; i < used; i++) {
            cells.array[i * 4 + 3]--;
        }
        for (let i = number; i < bodies.length; i++) {
            bodies[i].first -= body.count;
        }
        this.upload(body.first, used);
    }
    update(): void {
        const { bodies, rows, mesh } = this;
        let isBusy = false;
        bodies.forEach(({ place, scale, turn, course, phase, glow, goal, swirl }, i) => {
            const at = i * BODY_ROWS;
            rows[at].set(place.x, place.y, place.z, scale);
            rows[at + 1].set(turn.x, turn.y, turn.z, turn.w);
            rows[at + 2].set(course, phase.cube, phase.seed, glow);
            rows[at + 3].set(phase.core.x, phase.core.y, phase.core.z, 0);
            rows[at + 4].set(phase.span.x, phase.span.y, phase.span.z, 0);
            rows[at + 5].set(goal.x, goal.y, goal.z, swirl);
            isBusy ||= course > 0;
        });
        mesh.visible = isBusy;
        if (isBusy) {
            this.material.touch();
        }
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
        this.bodies.length = this.used = 0;
    }
    private upload(from: number, used: number): void {
        this.used = this.geometry.instanceCount = used;
        for (const attribute of [this.cells, this.inks]) {
            attribute.clearUpdateRanges();
            if (used > from) {
                attribute.addUpdateRange(0, used * 4);
                attribute.needsUpdate = true;
            }
        }
    }
}
/** Corners from -1 to 1, four for each side, so that every side has its own light. */
function createBox(): { corners: Float32Array; sides: Float32Array; index: Uint16Array } {
    const corners: number[] = [], sides: number[] = [], index: number[] = [];
    for (let axis = 0; axis < 3; axis++) {
        for (const way of [-1, 1]) {
            const first = corners.length / 3;
            for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
                const corner = [0, 0, 0], side = [0, 0, 0];
                corner[axis] = side[axis] = way;
                corner[(axis + 1) % 3] = u;
                corner[(axis + 2) % 3] = v;
                corners.push(...corner);
                sides.push(...side);
            }
            index.push(...(way > 0 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 2, 3, 1]).map((i) => first + i));
        }
    }
    return { corners: new Float32Array(corners), sides: new Float32Array(sides), index: new Uint16Array(index) };
}
