import { VERTEX } from './shaders';
const COMPLETION_STATUS = 0x91b1;
/** A program of the graphics card and the places of its inputs. */
export class Program {
    private readonly handle: WebGLProgram;
    private readonly places = new Map<string, WebGLUniformLocation>();
    constructor(private readonly gl: WebGL2RenderingContext, fragment: string) {
        this.handle = gl.createProgram();
        for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, text);
            gl.compileShader(shader);
            gl.attachShader(this.handle, shader);
            // It goes together with the program.
            gl.deleteShader(shader);
        }
        gl.bindAttribLocation(this.handle, 0, 'corner');
        gl.linkProgram(this.handle);
    }
    /** Does the driver still translate it? To ask for anything else would hold up the page until it is ready. */
    isTranslated(parallel: unknown): boolean {
        return !parallel || this.gl.isContextLost() || !!this.gl.getProgramParameter(this.handle, COMPLETION_STATUS);
    }
    /** @param units Number of the texture for every picture the program looks at */
    finish(units: Readonly<Record<string, number>>): void {
        const { gl, handle } = this;
        if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
            const words = [gl.getProgramInfoLog(handle), ...(gl.getAttachedShaders(handle) ?? []).map((shader) => gl.getShaderInfoLog(shader))];
            throw new Error(`The map cannot be drawn: ${words.filter(Boolean).join('\n') || 'no reason given'}`);
        }
        gl.useProgram(handle);
        const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
        for (let i = 0; i < count; i++) {
            const { name, type } = gl.getActiveUniform(handle, i)!;
            const place = gl.getUniformLocation(handle, name)!;
            if (type === gl.SAMPLER_2D) {
                gl.uniform1i(place, units[name]);
            }
            else {
                this.places.set(name, place);
            }
        }
    }
    use(): void {
        this.gl.useProgram(this.handle);
    }
    set(name: string, x: number, y?: number, z?: number, w?: number): void {
        const { gl } = this, place = this.places.get(name);
        if (!place) {
            return;
        }
        if (w !== undefined) {
            gl.uniform4f(place, x, y!, z!, w);
        }
        else if (z !== undefined) {
            gl.uniform3f(place, x, y!, z);
        }
        else if (y !== undefined) {
            gl.uniform2f(place, x, y);
        }
        else {
            gl.uniform1f(place, x);
        }
    }
    setWhole(name: string, value: number): void {
        const place = this.places.get(name);
        if (place) {
            this.gl.uniform1i(place, value);
        }
    }
}
