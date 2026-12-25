import { describe, expect, it } from 'bun:test';
import { rememberUnpackState } from '@/engine/gfx/unpackState';
const ROW_LENGTH = 1, SKIP_PIXELS = 2, SKIP_ROWS = 3, ALIGNMENT = 4, IMAGE_HEIGHT = 5, SKIP_IMAGES = 6;
function createContext() {
    const asked: number[] = [], stored: [number, number | boolean][] = [];
    const gl = {
        UNPACK_ROW_LENGTH: ROW_LENGTH, UNPACK_SKIP_PIXELS: SKIP_PIXELS, UNPACK_SKIP_ROWS: SKIP_ROWS, UNPACK_IMAGE_HEIGHT: IMAGE_HEIGHT, UNPACK_SKIP_IMAGES: SKIP_IMAGES,
        getParameter: (name: number) => { asked.push(name); return 77; },
        pixelStorei: (name: number, value: number | boolean) => { stored.push([name, value]); },
    };
    return { gl: gl as unknown as WebGL2RenderingContext, asked, stored };
}
describe('How pixels are read from memory', () => {
    it('is answered without a question to the graphics card, and still set there', () => {
        const { gl, asked, stored } = createContext();
        rememberUnpackState(gl);
        expect([ROW_LENGTH, SKIP_PIXELS, SKIP_ROWS, IMAGE_HEIGHT, SKIP_IMAGES].map((name) => gl.getParameter(name))).toEqual([0, 0, 0, 0, 0]);
        gl.pixelStorei(ROW_LENGTH, 256);
        gl.pixelStorei(SKIP_ROWS, 5);
        expect([ROW_LENGTH, SKIP_PIXELS, SKIP_ROWS].map((name) => gl.getParameter(name))).toEqual([256, 0, 5]);
        expect(asked).toEqual([]);
        expect(stored).toEqual([[ROW_LENGTH, 256], [SKIP_ROWS, 5]]);
    });
    it('leaves all other questions to the card', () => {
        const { gl, asked } = createContext();
        rememberUnpackState(gl);
        gl.pixelStorei(ALIGNMENT, 1);
        expect(gl.getParameter(ALIGNMENT)).toBe(77);
        expect(asked).toEqual([ALIGNMENT]);
    });
    it('begins anew when the context has been restored', () => {
        const { gl, asked, stored } = createContext();
        rememberUnpackState(gl);
        gl.pixelStorei(ROW_LENGTH, 256);
        rememberUnpackState(gl);
        expect(gl.getParameter(ROW_LENGTH)).toBe(0);
        gl.pixelStorei(ROW_LENGTH, 128);
        expect(stored).toEqual([[ROW_LENGTH, 256], [ROW_LENGTH, 128]]);
        expect(asked).toEqual([]);
    });
});
