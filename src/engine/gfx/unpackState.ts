type Asked = Pick<WebGL2RenderingContext, 'getParameter' | 'pixelStorei' | 'UNPACK_ROW_LENGTH' | 'UNPACK_SKIP_PIXELS' | 'UNPACK_SKIP_ROWS' | 'UNPACK_IMAGE_HEIGHT' | 'UNPACK_SKIP_IMAGES'>;
const remembered = new WeakMap<object, Map<number, number | boolean>>();
/**
 * Three.js asks how pixels are read from memory before it sends a part of a texture. The browser hands the question on to its graphics process
 * and lets the page wait until everything asked for so far is done, which takes the longer the busier the card is. So the page remembers the
 * answers itself. Call it again for a context that has been restored: it begins anew.
 */
export function rememberUnpackState(gl: Asked): void {
    let known = remembered.get(gl);
    if (!known) {
        known = new Map();
        remembered.set(gl, known);
        const state = known, ask = gl.getParameter.bind(gl), store = gl.pixelStorei.bind(gl);
        gl.getParameter = (name: number) => state.has(name) ? state.get(name) : ask(name);
        gl.pixelStorei = (name: number, value: number | boolean) => {
            if (state.has(name)) {
                state.set(name, value);
            }
            store(name, value);
        };
    }
    for (const name of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_IMAGES]) {
        known.set(name, 0);
    }
}
