import type * as THREE from 'three';
/** What three.js knows about a shader that it has compiled. */
export interface Program {
    readonly name?: string;
    readonly type?: string;
    /** The same for the driver. */
    readonly program: WebGLProgram;
    readonly vertexShader?: WebGLShader;
    readonly fragmentShader?: WebGLShader;
    /** Asks the graphics driver without waiting for it. */
    isReady(): boolean;
}
/** The shader that a material is drawn with, undefined before three.js has asked for one. */
export function programOf(renderer: THREE.WebGLRenderer, material: THREE.Material): Program | undefined {
    return (renderer.properties.get(material) as { currentProgram?: Program }).currentProgram;
}
/** Whether the driver can be asked if it is through with a shader. If not, one can only wait for it. */
export function canAsk(renderer: THREE.WebGLRenderer): boolean {
    return renderer.extensions.has('KHR_parallel_shader_compile');
}
/** The driver still builds it, and somebody has a use for it: three.js throws a shader away together with its last material. */
export function isPending(renderer: THREE.WebGLRenderer, program: Program): boolean {
    return (renderer.info.programs as unknown as Program[]).includes(program) && !program.isReady();
}
const verdicts = new WeakMap<Program, boolean>();
/**
 * Whether the driver could not build it; the console says why. Three.js would ask for the messages of the driver at the first use of every
 * shader, and the answer to that alone may take 20 seconds although the shader itself has long been there. So that is switched off, and
 * only broken shaders are asked about.
 * To be called when `isReady()`: before that everything waits for the driver.
 */
export function isBroken(renderer: THREE.WebGLRenderer, program: Program): boolean {
    let verdict = verdicts.get(program);
    if (verdict === undefined) {
        const gl = renderer.getContext();
        verdict = gl.getProgramParameter(program.program, gl.LINK_STATUS) === false && !gl.isContextLost();
        verdicts.set(program, verdict);
        if (verdict) {
            const { vertexShader, fragmentShader } = program;
            console.error(`THREE.WebGLProgram: Shader Error in ${program.name || program.type || 'a shader'}:`, gl.getProgramInfoLog(program.program),
                ...[vertexShader, fragmentShader].map((shader) => shader && gl.getShaderInfoLog(shader)));
        }
    }
    return verdict;
}
