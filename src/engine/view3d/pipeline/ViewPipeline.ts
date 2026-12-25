import * as THREE from 'three';
import { withoutLate } from '@/engine/gfx/rehearsal/LateRehearsal';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, type QualityProfile, type QualityTier } from '@/performance/quality/VisualQuality';
import { getFlightRecorder } from '@/engine/gfx/recovery/FlightRecorder';
import type { ScenePipeline } from '@/engine/gfx/Renderer';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import { ViewArea } from '../camera/ViewArea';
import type { ViewRig } from '../camera/ViewRig';
import { Lamps } from '../light/Lamps';
import { LightState } from '../light/LightState';
import { LIGHT_SHADER } from '../light/lightShader';
import { Sun, SUN_DIRECTION } from '../light/Sun';
import { BLUR_SHADER, BRIGHT_SHADER, LAY_SHADER, PRESENT_SHADER } from './finishShader';
import { FullScreen } from './FullScreen';
import { getScreenRate } from '@/engine/gfx/ScreenRate';
import { LandPicture } from './LandPicture';
import { Sharpness, type PixelSizes } from './Sharpness';
import { beginTarget, forget, Targets } from './Targets';
import type { Veil } from './Veil';
import { createViewUniforms, type ViewUniforms } from './ViewUniforms';
interface Area {
    x: number;
    y: number;
    width: number;
    height: number;
}
/** What the pipeline needs from the scene of the battlefield. */
export interface PipelineView {
    /** Sprites and effects, drawn over the lit picture with its depth. */
    readonly scene: THREE.Scene;
    readonly camera: THREE.OrthographicCamera;
    readonly rig: ViewRig;
}
/** Large pictures that will be needed soon. */
export interface PictureSource {
    /** The pipeline hands them over to the graphics card, and takes them from the list. */
    readonly fresh: THREE.Texture[];
    /** The card has forgotten pictures, and they are not all there yet. */
    readonly isRefreshing?: boolean;
}
/** Air that bends what is seen through it, see `AirLens`. */
export interface Lens {
    /** Meshes that write by how much, right, left, up and down in a lane each. */
    readonly scene: THREE.Scene;
    /** The air is clear everywhere: nothing is drawn. */
    readonly isEmpty: boolean;
    /** Art pixels per pixel of its picture. */
    readonly grain: number;
    /** Art pixels by which a full lane moves the picture. */
    readonly reach: number;
}
/** Share of the size that the player allows for the shadow map. It covers only what is seen, so that this is enough. */
const SHADOW_SHARE = 0.75;
/** Bytes of pictures that the graphics card gets per frame while a match is running. A larger one has a frame for itself. */
const BYTES_PER_FRAME = 4e6;
/** Of a texel, with its smaller sizes. */
const TEXEL_BYTES = 2 * 4 / 3;
const clearColor = new THREE.Color();
/** Moves the picture on the canvas so little that no edge of an art pixel runs through a pixel of the canvas: they would differ in size. */
function alignShift(shift: number, pixel: number, artPixels: number, canvasPixels: number): number {
    const overhang = (artPixels * pixel - canvasPixels) / 2;
    return (Math.round(shift * pixel + overhang) - overhang) / pixel;
}
/**
 * Draws the battlefield in 3D. Everything solid leaves its colour and shape in a picture of low resolution, the light
 * is worked out once per pixel of it, sprites and effects follow, and at last every pixel becomes a hard square.
 */
export class ViewPipeline implements ScenePipeline {
    /** Land and cliffs, made by `createSolidMesh`. Nothing of them may stand in front of a figure, so they can be drawn in larger pixels. */
    readonly land = new THREE.Scene();
    /** Figures and other solid things, made by `createSolidMesh`. */
    readonly solids = new THREE.Scene();
    /** Water and other smooth things that may read the solid picture. Drawn before the sprites. */
    readonly water = new THREE.Scene();
    /** Transparent things of the 3D view, drawn after the sprites. */
    readonly late = new THREE.Scene();
    readonly uniforms: ViewUniforms = createViewUniforms();
    /** For shaders that read the solid picture: colour, shape and depth, and where a pixel is in the world. */
    readonly surfaceUniforms: Record<string, THREE.IUniform>;
    readonly lightState = new LightState();
    readonly lamps: Lamps;
    readonly sun = new Sun();
    readonly area = new ViewArea();
    private readonly fixed: readonly THREE.Scene[];
    lens?: Lens;
    /** Soft things that are drawn in larger pixels. Their covers belong into the scene of the effects. */
    readonly veils = new Set<Veil>();
    private readonly targets = new Targets();
    private readonly landPicture = new LandPicture(this.uniforms);
    private readonly camera = new THREE.OrthographicCamera();
    private readonly landCamera = new THREE.OrthographicCamera();
    private readonly focus = new THREE.Vector3();
    private readonly shift = new THREE.Vector2();
    private readonly lay = new FullScreen(LAY_SHADER, {
        uLandColor: { value: null }, uLandShape: { value: null }, uLandDepth: { value: null }, uGrid: { value: new THREE.Vector3() },
    }, { depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true });
    private readonly light: FullScreen;
    private readonly bright: FullScreen;
    private readonly blur: FullScreen;
    private readonly present: FullScreen;
    private tier: QualityTier = EffectsQuality.Medium;
    private readonly quality = getVisualQuality();
    private readonly sharpness = new Sharpness(getScreenRate(), true, this.quality);
    private readonly recorder = getFlightRecorder();
    private readonly forget: () => void;
    private pixels?: PixelSizes;
    private bloom = 0;
    /** Milliseconds for which the shadows may stay as they are. */
    private shadowInterval = 0;
    private hasShroud = false;
    private isCareful = false;
    /** The graphics card has nothing of what is to be drawn. */
    private isEmpty = true;
    /** Nor has it been asked for the shaders. */
    private hasNewShaders = true;
    /** Pixels of the picture per pixel of the game at zoom 1, as in the last frame. */
    fineness = 1;
    /** Whoever else has pictures there that three.js does not send again as a whole. The renderer tells only the pipeline. */
    onContextRestored?: () => void;
    constructor(private readonly view: PipelineView, private readonly pictures: PictureSource = { fresh: [] }) {
        for (const scene of [this.land, this.solids, this.water, this.late]) {
            scene.matrixWorldAutoUpdate = false;
        }
        for (const camera of [this.camera, this.landCamera]) {
            camera.matrixAutoUpdate = false;
            camera.matrixWorldAutoUpdate = false;
        }
        this.forget = this.recorder.describe('view', () => {
            const { rig, camera } = this.view, { targets, tier, pixels, isCareful, bloom } = this;
            return { yaw: rig.yaw, pitch: rig.pitch, zoom: camera.zoom, place: camera.position.toArray().map(Math.round),
                size: [targets.width, targets.height], shadows: this.sun.target?.width, tier, pixels, isCareful, bloom };
        });
        const texture = (): THREE.IUniform<THREE.Texture | null> => ({ value: null });
        this.surfaceUniforms = {
            uColor: texture(), uShape: texture(), uDepth: texture(), uEye: { value: new THREE.Vector4() },
            uRight: { value: this.area.right }, uUp: { value: this.area.up }, uBack: { value: new THREE.Vector3() },
            uFrame: { value: new THREE.Vector3() },
        };
        this.lamps = new Lamps(this.surfaceUniforms);
        this.fixed = [this.land, this.solids, this.lamps.scene, this.water, this.late];
        const { lightState } = this;
        this.light = new FullScreen(LIGHT_SHADER, {
            ...this.surfaceUniforms, ...landPoison.uniforms, uTime: this.uniforms.uTime, uClimate: this.uniforms.uClimate,
            uSunDepth: texture(), uSunMatrix: { value: this.sun.matrix }, uSunTexel: { value: 1 }, uSunDirection: { value: SUN_DIRECTION },
            uSunLight: { value: lightState.sun }, uShade: { value: lightState.shade }, uSky: { value: 0 }, uTint: { value: lightState.tint },
            uOvercast: { value: 0 }, uFlash: { value: 0 },
        }, { depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true });
        this.bright = new FullScreen(BRIGHT_SHADER, { uPicture: texture(), uColor: this.surfaceUniforms.uColor });
        this.blur = new FullScreen(BLUR_SHADER, { uPicture: texture(), uStep: { value: new THREE.Vector2() } });
        this.present = new FullScreen(PRESENT_SHADER, {
            ...this.surfaceUniforms, uShroud: texture(), uShroudSize: { value: new THREE.Vector2(1, 1) }, uPicture: texture(), uGlow: texture(), uArea: { value: new THREE.Vector4() }, uPixel: { value: 1 }, uBloom: { value: 0 },
            uShift: { value: this.shift }, uLens: texture(), uBend: { value: 0 },
        });
    }
    /** Pixels that the battlefield is drawn with. */
    get pictureSize(): readonly [number, number] {
        return [this.targets.width, this.targets.height];
    }
    /** All that make up the picture besides the scene of the match. A veil is here from the first turn of what is in it. */
    get scenes(): readonly THREE.Scene[] {
        return [...this.fixed, ...[...this.veils].map(({ scene }) => scene)];
    }
    /** False as long as the battlefield waits for its pictures. */
    get isReady(): boolean {
        return !this.isEmpty;
    }
    /** @param shadowSize Edge of the shadow map that the player allows */
    setQuality(profile: QualityProfile, shadowSize: number): void {
        this.tier = profile.tier;
        this.isCareful = !!profile.isCareful;
        this.bloom = profile.tier <= EffectsQuality.Low || this.isCareful ? 0 : 0.8;
        this.shadowInterval = profile.shadowInterval;
        this.sun.setSize(Math.min(shadowSize, profile.maxShadowMapSize) * SHADOW_SHARE);
        this.light.defines = this.sun.target ? { SHADOWS: profile.tier >= EffectsQuality.High ? 2 : 1 } : {};
        this.definePresent();
        this.landPicture.forget();
        this.hasNewShaders = true;
    }
    /** @param texture One texel per cell of the map in its red channel */
    setShroud(texture: THREE.Texture | undefined, width: number, height: number): void {
        this.present.uniforms.uShroud.value = texture ?? null;
        this.present.uniforms.uShroudSize.value.set(width, height);
        this.hasShroud = !!texture;
        this.definePresent();
    }
    private definePresent(): void {
        this.present.defines = { ...this.hasShroud && { SHROUD: '' }, ...this.tier > EffectsQuality.Low && { SMOOTH: '' } };
    }
    /** Somebody has put things here whose shaders are new, and shows them later: the card gets the time to build them. */
    prepareShaders(): void {
        this.hasNewShaders = true;
    }
    /** Once per frame before the things are updated: where the camera looks. */
    follow(): void {
        const { camera } = this.view;
        this.findFocus(camera);
        this.area.update(camera, this.focus);
    }
    render(renderer: THREE.WebGLRenderer, viewport: Readonly<Area>, pixelScale: number, gpuTime?: number): void {
        const { targets, land, solids, sun, view } = this;
        if (this.hasNewShaders && !this.isCareful) {
            [...this.listPasses(renderer), ...this.listShaders(renderer)].forEach((request) => request());
            const { scenes } = this;
            withoutLate(scenes, () => scenes.forEach((scene) => void renderer.compile(scene, this.camera)));
        }
        this.uploadPictures(renderer);
        if (this.isEmpty) {
            return;
        }
        const { things: pixel, land: landPixel } = this.pixels = this.sharpness.find(this.tier, pixelScale, gpuTime, performance.now(), this.isCareful, this.landPicture.isWhole);
        this.quality.setRoom(this.sharpness);
        this.fineness = pixelScale / pixel;
        this.frame(viewport, pixel);
        // For shaders that count in game pixels, like the lines that show where units go.
        this.camera.userData.pixelScale = this.fineness;
        this.updateUniforms();
        this.sun.suit(targets.width, targets.height);
        if (sun.fit(view.rig, this.focus, this.area.halfWidth, this.area.halfHeight, performance.now(), this.shadowInterval)) {
            this.recorder.enter('sun');
            sun.render(renderer, solids, land);
        }
        this.drawSurfaces(renderer, landPixel / pixel);
        this.bindSurfaces();
        if (this.veils.size) {
            this.recorder.enter('veils');
            this.veils.forEach((veil) => veil.draw(renderer, this.camera, targets.width, targets.height, this.surfaceUniforms));
        }
        this.recorder.enter('light');
        beginTarget(renderer, targets.picture);
        this.light.render(renderer, targets.picture);
        renderer.render(this.lamps.scene, this.camera);
        this.recorder.mark('water');
        renderer.render(this.water, this.camera);
        this.recorder.mark('effects');
        renderer.render(view.scene, this.camera);
        renderer.render(this.late, this.camera);
        forget(renderer, 'depth');
        this.recorder.enter('glow');
        if (this.bloom) {
            this.spreadGlow(renderer);
        }
        this.bendAir(renderer);
        this.recorder.enter('show');
        this.show(renderer, viewport, pixel);
    }
    /**
     * What asks for the shaders of the steps before the first one is needed, so that the card builds them side by side. Each at its first
     * use, one after the other, they take twice as long. A card that has given up once is not burdened with that.
     */
    listPasses(renderer: THREE.WebGLRenderer): (() => void)[] {
        if (this.isCareful) {
            return [];
        }
        this.hasNewShaders = false;
        const { lens } = this;
        return [
            ...lens ? [() => void renderer.compile(lens.scene, this.camera)] : [],
            () => this.landPicture.requestShader(renderer),
            ...[this.lay, this.light, this.present, ...(this.bloom ? [this.bright, this.blur] : [])].map((pass) => () => pass.requestShader(renderer)),
        ];
    }
    /** The same for the shadows. What is in the scenes has to be asked for besides. */
    listShaders(renderer: THREE.WebGLRenderer): (() => void)[] {
        return this.isCareful ? [] : this.sun.listShaders(renderer, this.land, this.solids);
    }
    /**
     * All of them behind the loading screen, later a few per frame so that nobody notices. A card that has given up once
     * gets them bit by bit from the start, and the battlefield is not drawn before it has them all.
     */
    private uploadPictures(renderer: THREE.WebGLRenderer): void {
        const { fresh, isRefreshing } = this.pictures;
        for (let room = this.isEmpty && !this.isCareful ? Infinity : BYTES_PER_FRAME; fresh.length && room > 0;) {
            const picture = fresh.shift()!, { width, height } = picture.image as { width: number; height: number };
            renderer.initTexture(picture);
            // Without this the driver gets them all in one piece.
            renderer.getContext().flush();
            room -= width * height * TEXEL_BYTES;
        }
        this.isEmpty &&= fresh.length > 0 || !!isRefreshing;
    }
    handleContextRestored(): void {
        this.isEmpty = this.hasNewShaders = true;
        this.sun.forget();
        // Three.js makes new targets by itself, but only when they are used as new ones.
        const { width, height } = this.targets;
        this.targets.dispose();
        this.landPicture.drop();
        this.targets.setSize(width, height);
        this.onContextRestored?.();
    }
    dispose(): void {
        this.quality.setRoom(undefined);
        this.forget();
        this.targets.dispose();
        this.landPicture.dispose();
        this.sun.dispose();
        this.lamps.dispose();
        [this.lay, this.light, this.bright, this.blur, this.present].forEach((pass) => pass.dispose());
    }
    /** Where the middle of the view hits the ground. */
    private findFocus(camera: THREE.OrthographicCamera): void {
        const { rig } = this.view, { back } = rig;
        const way = (camera.position.y - rig.focusHeight) / back.y;
        this.focus.copy(camera.position).addScaledVector(back, -way);
    }
    /**
     * Takes over the camera of the game, moved to whole art pixels.
     * @param pixel Canvas pixels per art pixel
     */
    private frame(viewport: Readonly<Area>, pixel: number): void {
        const { camera, targets } = this, { camera: source, rig } = this.view;
        // One more pixel at the edges where the picture is moved by parts of one.
        const margin = pixel > 1 ? 1 : 0;
        const width = Math.ceil(viewport.width / pixel) + margin, height = Math.ceil(viewport.height / pixel) + margin;
        targets.setSize(width, height);
        const unit = (source.right - source.left) / source.zoom / viewport.width * pixel;
        camera.left = -width / 2 * unit;
        camera.right = width / 2 * unit;
        camera.top = height / 2 * unit;
        camera.bottom = -height / 2 * unit;
        camera.near = source.near;
        camera.far = source.far;
        camera.layers.mask = source.layers.mask;
        camera.position.copy(source.position);
        camera.matrix.copy(source.matrix);
        this.shift.set(0, 0);
        if (pixel > 1) {
            const x = source.position.dot(rig.right) / unit, y = source.position.dot(rig.up) / unit;
            this.shift.set(x - Math.round(x), y - Math.round(y));
            camera.position.addScaledVector(rig.right, -this.shift.x * unit).addScaledVector(rig.up, -this.shift.y * unit);
            camera.matrix.setPosition(camera.position);
            this.shift.set(alignShift(this.shift.x, pixel, width, viewport.width), alignShift(this.shift.y, pixel, height, viewport.height));
        }
        camera.matrixWorld.copy(camera.matrix);
        camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
        camera.updateProjectionMatrix();
        const { uEye, uBack, uFrame } = this.surfaceUniforms;
        uEye.value.set(camera.position.x, camera.position.y, camera.position.z, camera.far - camera.near);
        uBack.value.copy(rig.back);
        uFrame.value.set(width, height, unit);
        const { uPixel3, uView, uReach, uNearer } = this.uniforms;
        uPixel3.value.set(unit, unit / Math.sin(rig.pitch));
        uView.value.set(-rig.back.x, -rig.back.z).normalize();
        uReach.value = Math.cos(rig.pitch) / Math.sin(rig.pitch);
        uNearer.value = 1 / Math.sin(rig.pitch) / (camera.far - camera.near);
    }
    /**
     * Leaves the land and everything on it in the picture of the surfaces.
     * @param coarse Art pixels per pixel of the land
     */
    private drawSurfaces(renderer: THREE.WebGLRenderer, coarse: number): void {
        this.recorder.enter('land');
        const { targets, land, landPicture, landCamera } = this, { uPixel3 } = this.uniforms, fine = uPixel3.value.x;
        // Room on every side for the steps in which the land moves. Its middle always lies between two pixels.
        const width = Math.ceil(targets.width / coarse / 4 + 1) * 4, height = Math.ceil(targets.height / coarse / 4 + 1) * 4;
        this.frameLand(width, height, coarse);
        const picture = landPicture.begin(renderer, width, height, landCamera, this.view.rig, fine * coarse, performance.now());
        uPixel3.value.multiplyScalar(coarse);
        renderer.render(land, landCamera);
        uPixel3.value.multiplyScalar(fine / uPixel3.value.x);
        landPicture.end();
        const { uniforms } = this.lay;
        [uniforms.uLandColor.value, uniforms.uLandShape.value] = picture.textures;
        uniforms.uLandDepth.value = picture.depthTexture;
        beginTarget(renderer, targets.surfaces);
        this.lay.render(renderer, targets.surfaces);
        this.recorder.mark('solids');
        renderer.render(this.solids, this.camera);
    }
    /**
     * Points the camera of the land at what the other one sees, on a grid of large pixels that stands still on the map. It moves by
     * two of them at a time: cards paint pixels in groups of four, and those stay whole at the edges of the squares, see `LandPicture`.
     */
    private frameLand(width: number, height: number, coarse: number): void {
        const { camera, landCamera, targets } = this, { rig } = this.view, { uFrame } = this.surfaceUniforms;
        const unit = uFrame.value.z as number, step = unit * coarse, pace = 2 * coarse;
        landCamera.left = -(landCamera.right = width / 2 * step);
        landCamera.bottom = -(landCamera.top = height / 2 * step);
        landCamera.near = camera.near;
        landCamera.far = camera.far;
        landCamera.layers.mask = camera.layers.mask;
        const x = camera.position.dot(rig.right) / unit, y = camera.position.dot(rig.up) / unit;
        const aside = x - Math.round(x / pace) * pace, above = y - Math.round(y / pace) * pace;
        landCamera.position.copy(camera.position).addScaledVector(rig.right, -aside * unit).addScaledVector(rig.up, -above * unit);
        landCamera.matrix.copy(camera.matrix).setPosition(landCamera.position);
        landCamera.matrixWorld.copy(landCamera.matrix);
        landCamera.matrixWorldInverse.copy(landCamera.matrixWorld).invert();
        landCamera.updateProjectionMatrix();
        this.lay.uniforms.uGrid.value.set(aside + (width * coarse - targets.width) / 2, above + (height * coarse - targets.height) / 2, coarse);
    }
    private updateUniforms(): void {
        const { uniforms } = this.light, { lightState, sun } = this;
        uniforms.uSunTexel.value = sun.texel;
        uniforms.uSunDepth.value = sun.target?.depthTexture ?? null;
        uniforms.uSky.value = lightState.sky;
        uniforms.uOvercast.value = lightState.overcast;
        uniforms.uFlash.value = lightState.flash;
    }
    private bindSurfaces(): void {
        const { surfaces } = this.targets, { uColor, uShape, uDepth } = this.surfaceUniforms;
        uColor.value = surfaces.textures[0];
        uShape.value = surfaces.textures[1];
        uDepth.value = surfaces.depthTexture;
    }
    private spreadGlow(renderer: THREE.WebGLRenderer): void {
        const { picture, glow: [first, second] } = this.targets;
        this.bright.uniforms.uPicture.value = picture.texture;
        this.bright.render(renderer, first);
        for (const [from, to, x, y] of [[first, second, 1, 0], [second, first, 0, 1]] as const) {
            this.blur.uniforms.uPicture.value = from.texture;
            this.blur.uniforms.uStep.value.set(x, y);
            this.blur.render(renderer, to);
        }
    }
    /** Leaves in a small picture by how much hot and pressed air bends what is seen. Costs nothing where the air is clear. */
    private bendAir(renderer: THREE.WebGLRenderer): void {
        const { lens, present: { uniforms: { uLens, uBend } } } = this;
        uBend.value = 0;
        if (!lens || lens.isEmpty) {
            return;
        }
        const target = this.targets.getLens(lens.grain), alpha = renderer.getClearAlpha();
        renderer.getClearColor(clearColor);
        renderer.setClearColor(0, 0);
        beginTarget(renderer, target);
        renderer.setClearColor(clearColor, alpha);
        renderer.render(lens.scene, this.camera);
        uLens.value = target.texture;
        uBend.value = lens.reach;
    }
    private show(renderer: THREE.WebGLRenderer, { x, y, width, height }: Readonly<Area>, pixel: number): void {
        const { uniforms } = this.present;
        uniforms.uPicture.value = this.targets.picture.texture;
        uniforms.uGlow.value = this.targets.glow[0].texture;
        uniforms.uArea.value.set(x, y, width, height);
        uniforms.uPixel.value = pixel;
        uniforms.uBloom.value = this.bloom;
        renderer.setRenderTarget(null);
        // Three.js counts the canvas in game pixels.
        const ratio = renderer.getPixelRatio();
        renderer.setViewport(x / ratio, y / ratio, width / ratio, height / ratio);
        this.present.render(renderer, null);
    }
}
