import { describe, expect, it } from 'bun:test';
import * as THREE from 'three';
import { TextureRects } from '@/engine/gfx/TextureRects';
const SIZE = 64;
function createPicture() {
    const texture = new THREE.DataTexture(new Uint8Array(SIZE * SIZE * 4), SIZE, SIZE), sent: number[][] = [];
    const renderer = {
        copyTextureToTexture: (source: THREE.Texture, target: THREE.Texture, { min, max }: THREE.Box2, to: THREE.Vector2) => {
            expect(target).toBe(texture);
            expect((source as THREE.DataTexture).image.data).toBe(texture.image.data);
            expect([to.x, to.y]).toEqual([min.x, min.y]);
            sent.push([min.x, min.y, max.x, max.y]);
        },
    } as unknown as THREE.WebGLRenderer;
    return { rects: new TextureRects(texture), texture, renderer, sent };
}
describe('What has changed in a picture', () => {
    it('goes to the graphics card as one rectangle where it lies together', () => {
        const { rects, renderer, sent } = createPicture();
        rects.mark(10, 7);
        rects.mark(11, 5, 9);
        rects.mark(14, 20);
        rects.send(renderer);
        expect(sent).toEqual([[5, 10, 21, 15]]);
    });
    it('goes in several ones where it lies far apart, up to the edges', () => {
        const { rects, renderer, sent } = createPicture();
        rects.mark(0, 0, SIZE - 1);
        rects.mark(40, 3);
        rects.mark(SIZE - 1, SIZE - 1);
        rects.send(renderer);
        expect(sent).toEqual([[0, 0, SIZE, 1], [3, 40, 4, 41], [SIZE - 1, SIZE - 1, SIZE, SIZE]]);
    });
    it('is sent once', () => {
        const { rects, renderer, sent } = createPicture();
        rects.mark(3, 3);
        rects.send(renderer);
        rects.send(renderer);
        rects.mark(30, 1);
        rects.send(renderer);
        expect(sent).toEqual([[3, 3, 4, 4], [1, 30, 2, 31]]);
    });
    it('goes as a whole after the graphics card has lost it', () => {
        const { rects, texture } = createPicture(), { version } = texture;
        rects.sendAll();
        expect(texture.version).toBe(version + 1);
    });
});
