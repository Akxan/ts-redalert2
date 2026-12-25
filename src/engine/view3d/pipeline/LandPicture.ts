import * as THREE from 'three';
import type { ViewRig } from '../camera/ViewRig';
import { FullScreen } from './FullScreen';
import { beginTarget, createSurfaces } from './Targets';
import type { ViewUniforms } from './ViewUniforms';
/** Side of the squares that take turns, in pixels of the land. Cards paint whole groups of pixels: in smaller squares many of those would be half empty. */
const SQUARE = 16;
/** After such a pause everything is painted anew, milliseconds. */
const LONG_AGO = 1000;
/**
 * Milliseconds between two frames, on the whole, below which only a quarter is painted per frame, and above which it is half of it again.
 * Either way each place is painted anew some thirty times per second: a fast screen shows no more of the wind, only a smoother way of the view.
 */
const FAST = 10, SLOW = 12;
/** Share of the newest gap in the mean of them. */
const SHARE = 0.05;
/** GLSL for the shaders of the land: whether a pixel stays as the last frame has left it. The caller paints nothing there. */
export const KEPT_LAND = `
/** Part of the picture that is known from the last frame: left, bottom, right, top. */
uniform vec4 uKnown;
/** Where the squares lie on the picture, which colour of the chessboard has its turn, and which rows of it, 2 = all of them. */
uniform vec4 uTurn;
bool isKept() {
    if (any(lessThan(gl_FragCoord.xy, uKnown.xy)) || any(greaterThan(gl_FragCoord.xy, uKnown.zw))) {
        return false;
    }
    ivec2 square = ivec2(gl_FragCoord.xy + uTurn.xy) / ${SQUARE};
    return ((square.x + square.y) & 1) != int(uTurn.z) || (uTurn.w < 1.5 && (square.y & 1) != int(uTurn.w));
}`;
/** Takes the squares that do not have their turn from the last picture. The camera has moved by whole pixels since. */
const KEEP_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uLastColor;
uniform sampler2D uLastShape;
uniform sampler2D uLastDepth;
/** Way over the picture in pixels, and into it. */
uniform vec3 uMoved;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outShape;
${KEPT_LAND}
void main() {
    if (!isKept()) {
        discard;
    }
    ivec2 at = ivec2(gl_FragCoord.xy + uMoved.xy);
    float depth = texelFetch(uLastDepth, at, 0).r;
    outColor = texelFetch(uLastColor, at, 0);
    outShape = texelFetch(uLastShape, at, 0);
    gl_FragDepth = depth < 1.0 ? depth + uMoved.z : 1.0;
}`;
/**
 * The land on its own, before anything stands on it. To paint it is the dearest part of a frame, but from one frame to the next hardly
 * anything happens there: light and shadows come later, only blades and waves move. So the squares of a chessboard that lies still on the
 * map take turns, and each pixel is painted in every other frame, on a fast screen in every fourth. As long as the view only moves over the map the others are right to the
 * pixel; when it turns or zooms the whole picture is painted.
 */
export class LandPicture {
    /** The one that is painted, and the last one. */
    private targets?: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
    private readonly keep: FullScreen;
    /** Where the last picture was taken from: place in its own pixels, distance, directions, size of a pixel, depth of the view. */
    private readonly last = { x: 0, y: 0, away: 0, view: new Float64Array(11), time: -Infinity };
    private readonly view = new Float64Array(11);
    private turn = 0;
    /** Mean of the milliseconds between two frames. */
    private gap = 1000 / 60;
    private isFast = false;
    private isKnown = false;
    /** The last picture had to be painted as a whole. */
    isWhole = true;
    constructor(private readonly uniforms: ViewUniforms) {
        const { uKnown, uTurn } = uniforms;
        this.keep = new FullScreen(KEEP_SHADER, {
            uLastColor: { value: null }, uLastShape: { value: null }, uLastDepth: { value: null }, uMoved: { value: new THREE.Vector3() }, uKnown, uTurn,
        }, { depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true });
    }
    /** What is painted next has other shaders, or the card has lost the last picture. */
    forget(): void {
        this.isKnown = false;
    }
    /**
     * Makes the target ready for the land and puts in what stays. The land has to be drawn into it right after that.
     * @param camera Its place is a whole, even number of pixels to the right of and above the middle of the map
     * @param step World units per pixel
     */
    begin(renderer: THREE.WebGLRenderer, width: number, height: number, camera: THREE.OrthographicCamera, rig: ViewRig, step: number, now: number): THREE.WebGLRenderTarget {
        const { last, view, uniforms: { uKnown, uTurn } } = this, { right, up, back } = rig, { position } = camera;
        if (this.targets?.[0].width !== width || this.targets[0].height !== height) {
            this.drop();
            this.targets = [createSurfaces(width, height), createSurfaces(width, height)];
        }
        const targets = this.targets, [old, target] = targets;
        targets.reverse();
        const x = Math.round(position.dot(right) / step), y = Math.round(position.dot(up) / step), away = position.dot(back);
        [right.x, right.y, right.z, up.x, up.y, up.z, back.x, back.y, back.z, step, camera.far - camera.near].forEach((value, i) => (view[i] = value));
        this.isWhole = !this.isKnown || now - last.time > LONG_AGO || view.some((value, i) => value !== last.view[i]);
        this.gap += (Math.min(now - last.time, LONG_AGO / 10) - this.gap) * SHARE;
        this.isFast = this.gap < (this.isFast ? SLOW : FAST);
        this.turn = (this.turn + 1) % 4;
        beginTarget(renderer, target);
        const across = x - last.x, ahead = y - last.y;
        if (this.isWhole || Math.abs(across) >= width || Math.abs(ahead) >= height) {
            this.isWhole = true;
            uKnown.value.set(1, 1, 0, 0);
        }
        else {
            const { uLastColor, uLastShape, uLastDepth, uMoved } = this.keep.uniforms;
            uKnown.value.set(Math.max(0, -across), Math.max(0, -ahead), width - Math.max(0, across), height - Math.max(0, ahead));
            uTurn.value.set(wrap(x - width / 2), wrap(y - height / 2), this.turn & 1, this.isFast ? this.turn >> 1 : 2);
            [uLastColor.value, uLastShape.value] = old.textures;
            uLastDepth.value = old.depthTexture;
            uMoved.value.set(across, ahead, (away - last.away) / (camera.far - camera.near));
            this.keep.render(renderer, target);
        }
        Object.assign(last, { x, y, away, time: now });
        last.view.set(view);
        this.isKnown = true;
        return target;
    }
    requestShader(renderer: THREE.WebGLRenderer): void {
        this.keep.requestShader(renderer);
    }
    /** Everybody who draws with the shaders of the land later on paints all of it. */
    end(): void {
        this.uniforms.uKnown.value.set(1, 1, 0, 0);
    }
    drop(): void {
        this.targets?.forEach((target) => {
            target.depthTexture?.dispose();
            target.dispose();
        });
        this.targets = undefined;
        this.isKnown = false;
    }
    dispose(): void {
        this.drop();
        this.keep.dispose();
    }
}
/** The pattern of the squares repeats after two of them. */
function wrap(pixels: number): number {
    return ((pixels % (2 * SQUARE)) + 2 * SQUARE) % (2 * SQUARE);
}
