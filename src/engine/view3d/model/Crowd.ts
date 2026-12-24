import * as THREE from 'three';
import { createSolidMesh, type SolidMaterial } from '../material/SolidMaterial';
import type { Roster } from './Roster';
const FIRST_KINDS = 32;
/** What the vertex shader has to know to find out which figure it draws. */
export const CROWD_SHADER = `
#ifdef GL_ANGLE_multi_draw
#define KIND gl_DrawID
#else
uniform int uKind;
#define KIND uKind
#endif
/** Where the lists of this crowd begin: first the place of the list of every kind, then the lists. */
uniform int uFirst;`;
/** Has to come before everything else in the vertex shader. */
export const CROWD_HEAD = `
#ifdef GL_ANGLE_multi_draw
#extension GL_ANGLE_multi_draw : require
#endif
`;
/** Somebody in the list of a kind. */
export interface Listed {
    /** Who is added later has a higher number, and is seen of two that are equally near. */
    readonly order: number;
    /** Where the graphics card finds its numbers. */
    row: number;
}
/** A model in one of its states, and all who show it. */
export interface Kind {
    readonly crowd: Crowd;
    /** Its corners in the index of the crowd. */
    first: number;
    count: number;
    /** By their order. */
    readonly shown: Listed[];
}
/** What three.js knows of a material. */
interface Prepared {
    currentProgram: { getUniforms(): { setValue(gl: WebGL2RenderingContext, name: string, value: number): void } };
}
/** Everything that is drawn with the vertices and the picture of one pack: any number of models in a single draw call. */
export class Crowd {
    readonly mesh: THREE.Mesh;
    private readonly kinds: Kind[] = [];
    /** Of the kinds that somebody shows: corners, their place in the index in bytes, figures. */
    private corners = new Int32Array(FIRST_KINDS);
    private places = new Int32Array(FIRST_KINDS);
    private figures = new Int32Array(FIRST_KINDS);
    private drawn = 0;
    private readonly first: THREE.IUniform<number>;
    /** @param geometry Without anything that belongs to a single figure */
    constructor(geometry: THREE.InstancedBufferGeometry, material: SolidMaterial, castsShadow = true) {
        // Three.js prepares everything and draws nobody, then it is our turn.
        geometry.instanceCount = 0;
        this.mesh = createSolidMesh(geometry, material, castsShadow);
        this.mesh.visible = false;
        this.mesh.onAfterRender = (renderer, _scene, _camera, _geometry, half) => this.draw(renderer, half);
        this.first = material.surface.uniforms.uFirst;
        material.surface.onBeforeCompile = material.shadow.onBeforeCompile = askForMultiDraw;
    }
    /** Kinds that somebody shows. */
    get size(): number {
        return this.drawn;
    }
    /** @param first Number of the first of its corners in the index */
    add(first: number, count: number): Kind {
        const kind: Kind = { crowd: this, first, count, shown: [] };
        this.kinds.push(kind);
        return kind;
    }
    remove(kind: Kind): void {
        const index = this.kinds.indexOf(kind);
        if (index >= 0) {
            this.kinds.splice(index, 1);
        }
    }
    /** Writes down whom it draws. */
    enlist(roster: Roster): void {
        const bytes = this.mesh.geometry.index!.array.BYTES_PER_ELEMENT, start = roster.count;
        this.drawn = 0;
        for (const { shown, first, count } of this.kinds) {
            if (shown.length) {
                if (this.drawn === this.corners.length) {
                    this.makeRoom();
                }
                this.corners[this.drawn] = count;
                this.places[this.drawn] = first * bytes;
                this.figures[this.drawn++] = shown.length;
                roster.add(0);
            }
        }
        let number = start;
        for (const { shown } of this.kinds) {
            if (shown.length) {
                roster.set(number++, roster.count);
                for (const { row } of shown) {
                    roster.add(row);
                }
            }
        }
        this.first.value = start;
        this.mesh.visible = this.drawn > 0;
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        this.mesh.removeFromParent();
    }
    /** Program, buffers and uniforms are those of the mesh, three.js has just set them. */
    private draw(renderer: THREE.WebGLRenderer, material: THREE.Material): void {
        const { corners, places, figures, drawn, mesh: { geometry: { index } } } = this, gl = renderer.getContext() as WebGL2RenderingContext;
        const type = index!.array.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
        if (!renderer.extensions.has('WEBGL_multi_draw')) {
            const uniforms = (renderer.properties.get(material) as Prepared).currentProgram.getUniforms();
            for (let i = 0; i < drawn; i++) {
                uniforms.setValue(gl, 'uKind', i);
                gl.drawElementsInstanced(gl.TRIANGLES, corners[i], type, places[i], figures[i]);
                renderer.info.update(corners[i], gl.TRIANGLES, figures[i]);
            }
            return;
        }
        const extension = renderer.extensions.get('WEBGL_multi_draw') as WEBGL_multi_draw;
        extension.multiDrawElementsInstancedWEBGL(gl.TRIANGLES, corners, 0, type, places, 0, figures, 0, drawn);
        let count = 0;
        for (let i = 0; i < drawn; i++) {
            count += corners[i] * figures[i];
        }
        renderer.info.update(count, gl.TRIANGLES, 1);
    }
    private makeRoom(): void {
        for (const name of ['corners', 'places', 'figures'] as const) {
            const larger = new Int32Array(this[name].length * 2);
            larger.set(this[name]);
            this[name] = larger;
        }
    }
}
/** The shader compiler only knows an extension that the page has asked for. */
function askForMultiDraw(_: unknown, renderer: THREE.WebGLRenderer): void {
    renderer.extensions.has('WEBGL_multi_draw');
}
/** Keeps the list in its order. */
export function join({ shown }: Kind, one: Listed): void {
    let at = shown.length;
    while (at > 0 && shown[at - 1].order > one.order) {
        at--;
    }
    shown.splice(at, 0, one);
}
export function leave({ shown }: Kind, one: Listed): void {
    shown.splice(shown.indexOf(one), 1);
}
