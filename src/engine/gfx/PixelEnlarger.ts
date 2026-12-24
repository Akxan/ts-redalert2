import * as THREE from "three";
const VERTEX_SHADER = `
in vec2 corner;
void main() {
    gl_Position = vec4(corner, 0.0, 1.0);
}`;
const FRAGMENT_SHADER = `
precision highp float;
uniform highp sampler2D uPicture;
uniform vec2 uCorner;
uniform float uScale;
out vec4 fragColor;
void main() {
    fragColor = vec4(texelFetch(uPicture, ivec2((gl_FragCoord.xy - uCorner) / uScale), 0).rgb, 1.0);
}`;
/** Enlarges a picture that was drawn into the bottom left corner of its area to the whole area, without smoothing. */
export class PixelEnlarger {
    private scene = new THREE.Scene();
    private camera = new THREE.Camera();
    private geometry = new THREE.BufferGeometry();
    private material = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: { uPicture: { value: null }, uCorner: { value: new THREE.Vector2() }, uScale: { value: 1 } },
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
    });
    private picture?: THREE.FramebufferTexture;
    constructor() {
        this.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
        // Without a "position" attribute three.js cannot work out how much to draw.
        this.geometry.setDrawRange(0, 3);
        const mesh = new THREE.Mesh(this.geometry, this.material);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
    }
    /** All sizes in pixels of the drawing buffer. The viewport of the renderer has to cover the whole area. */
    render(renderer: THREE.WebGLRenderer, x: number, y: number, width: number, height: number, scale: number): void {
        const picture = this.getPicture(width, height);
        const { uPicture, uCorner, uScale } = this.material.uniforms;
        uCorner.value.set(x, y);
        uPicture.value = picture;
        uScale.value = scale;
        renderer.copyFramebufferToTexture(picture, uCorner.value);
        renderer.render(this.scene, this.camera);
    }
    private getPicture(width: number, height: number): THREE.FramebufferTexture {
        if (this.picture?.image.width !== width || this.picture.image.height !== height) {
            this.picture?.dispose();
            this.picture = new THREE.FramebufferTexture(width, height);
            this.picture.minFilter = this.picture.magFilter = THREE.NearestFilter;
            this.picture.generateMipmaps = false;
        }
        return this.picture;
    }
    dispose(): void {
        this.picture?.dispose();
        this.geometry.dispose();
        this.material.dispose();
    }
}
