import * as THREE from "three";
export type Defines = Record<string, number>;
/** What three.js knows about a shader that it has compiled. */
interface Program {
    isReady(): boolean;
    /** Filled when the shader is drawn for the first time. */
    diagnostics?: { runnable: boolean };
}
const camera = new THREE.Camera();
/**
 * A material whose shader changes while the match goes on. An old machine compiles for seconds, so a new shader waits
 * in the background until the graphics driver is done with it.
 */
export class ShaderSwap {
    current: THREE.RawShaderMaterial;
    private next?: THREE.RawShaderMaterial;
    private isCompiling = false;
    constructor(private create: (defines: Defines) => THREE.RawShaderMaterial, defines: Defines) {
        this.current = create(defines);
    }
    /** Of the shader in use. */
    get defines(): Defines {
        return this.current.defines as Defines;
    }
    request(defines: Defines): void {
        if (this.next && !isSame(this.next, defines)) {
            this.next.dispose();
            this.next = undefined;
        }
        if (!this.next && !isSame(this.current, defines)) {
            this.next = this.create(defines);
            this.isCompiling = false;
        }
    }
    /**
     * Call between two frames.
     * @param renderer Without one the new shader is not waited for
     * @return Whether it has taken over
     */
    advance(renderer?: THREE.WebGLRenderer): boolean {
        const { next } = this;
        if (!next || renderer?.getContext().isContextLost()) {
            return false;
        }
        if (renderer && !this.isCompiling) {
            renderer.compile(new THREE.Mesh(undefined, next), camera);
            this.isCompiling = true;
        }
        if (renderer && !getProgram(renderer, next)?.isReady()) {
            return false;
        }
        this.current.dispose();
        this.current = next;
        this.next = undefined;
        return true;
    }
    /** Whether the graphics driver does not take the shader in use. */
    isRefused(renderer: THREE.WebGLRenderer): boolean {
        return getProgram(renderer, this.current)?.diagnostics?.runnable === false;
    }
    /** After a lost GL context nothing of the work in the background is left. */
    invalidate(): void {
        this.isCompiling = false;
    }
    dispose(): void {
        this.current.dispose();
        this.next?.dispose();
    }
}
function isSame(material: THREE.RawShaderMaterial, defines: Defines): boolean {
    return Object.entries(defines).every(([name, value]) => material.defines![name] === value);
}
function getProgram(renderer: THREE.WebGLRenderer, material: THREE.Material): Program | undefined {
    return (renderer.properties.get(material) as { currentProgram?: Program }).currentProgram;
}
