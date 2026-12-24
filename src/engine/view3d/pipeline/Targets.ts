import * as THREE from 'three';
const PIXELS: THREE.RenderTargetOptions = {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, stencilBuffer: false,
};
function depthTexture(width: number, height: number): THREE.DepthTexture {
    const texture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    return texture;
}
function createSurfaces(width: number, height: number): THREE.WebGLRenderTarget {
    const target = new THREE.WebGLRenderTarget(width, height, { ...PIXELS, count: 2, depthTexture: depthTexture(width, height) });
    // One sample between four pixels tells whether a thing is on any of them.
    target.textures[1].minFilter = target.textures[1].magFilter = THREE.LinearFilter;
    return target;
}
/**
 * Draws into a target from now on, with nothing in it. A card that works in tiles would fetch the whole old picture from
 * memory first, even if every pixel of it is painted over.
 */
export function beginTarget(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): void {
    renderer.setRenderTarget(target);
    renderer.clear(true, true, false);
}
/** Tells the card that nobody will read the depth, or the colour, of the target that it draws into: it need not write them to memory. */
export function forget(renderer: THREE.WebGLRenderer, part: 'color' | 'depth'): void {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [part === 'depth' ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0]);
}
/** The pictures between the steps of the pipeline, one texel per art pixel. */
export class Targets {
    width = 0;
    height = 0;
    /** The land on its own, in larger pixels. Same pictures as `surfaces`. */
    land?: THREE.WebGLRenderTarget;
    /** Colour with own light, normal with gloss and number of the object, depth. */
    surfaces!: THREE.WebGLRenderTarget;
    /** What the player will see, in the colours of the screen. Its depth is a copy, so that shaders may read the first one. */
    picture!: THREE.WebGLRenderTarget;
    /** Bright parts at a quarter of the size, twice for blurring. */
    glow!: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
    /** By how much the air bends what is seen, see `AirLens`. Only there after something hot has been seen. */
    private lens?: THREE.WebGLRenderTarget;
    /** Returns true if everything was made anew. */
    setSize(width: number, height: number): boolean {
        if (width === this.width && height === this.height) {
            return false;
        }
        this.dispose();
        this.width = width;
        this.height = height;
        this.surfaces = createSurfaces(width, height);
        this.picture = new THREE.WebGLRenderTarget(width, height, { ...PIXELS, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace });
        // Lets three.js write the colours of the screen into it as if it were the canvas.
        (this.picture as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
        const small = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(Math.ceil(width / 4), Math.ceil(height / 4),
            { ...PIXELS, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
        this.glow = [small(), small()];
        return true;
    }
    /** @returns The target for the land, of exactly this size */
    getLand(width: number, height: number): THREE.WebGLRenderTarget {
        if (this.land?.width !== width || this.land.height !== height) {
            this.dropLand();
            this.land = createSurfaces(width, height);
        }
        return this.land;
    }
    /** @param grain Pixels per pixel of the lens */
    getLens(grain: number): THREE.WebGLRenderTarget {
        const width = Math.ceil(this.width / grain), height = Math.ceil(this.height / grain);
        if (this.lens?.width !== width || this.lens.height !== height) {
            this.lens?.dispose();
            this.lens = new THREE.WebGLRenderTarget(width, height, { ...PIXELS, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
        }
        return this.lens;
    }
    dropLand(): void {
        this.land?.depthTexture?.dispose();
        this.land?.dispose();
        this.land = undefined;
    }
    dispose(): void {
        this.dropLand();
        this.lens?.dispose();
        this.lens = undefined;
        if (this.width) {
            for (const target of [this.surfaces, this.picture, ...this.glow]) {
                target.depthTexture?.dispose();
                target.dispose();
            }
        }
        this.width = this.height = 0;
    }
}
