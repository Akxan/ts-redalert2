import { pointEquals } from '../../util/geometry';
import { RenderableContainer } from '../gfx/RenderableContainer';
import { CameraPan } from './CameraPan';
import { avoidPixelBorders, CameraZoom } from './CameraZoom';
import { LightingType } from '../type/LightingType';
import { Coords } from '../../game/Coords';
import { EventDispatcher } from '../../util/event';
import { ShadowQuality } from './entity/unit/ShadowQuality';
import { MeshBatchManager } from '../gfx/batch/MeshBatchManager';
import { BoxedVar } from '../../util/BoxedVar';
import * as THREE from 'three';
import { DirectionalShadowFitter } from './DirectionalShadowFitter';
import { updatePaddedFrustum } from '../gfx/batch/paddedFrustum';
import { getOutputScale } from '../gfx/OutputScale';
import { SHADOW_SURFACE_LAYER } from './entity/map/MapSurface';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { ViewRig } from '@/engine/view3d/camera/ViewRig';
import { facing } from '../gfx/facing';
import type { ScenePipeline } from '../gfx/Renderer';
const AMBIENT_LIGHT_INTENSITY = 0.8;
const CAMERA_FAR = 16000;
/** The scene is moved a little, so that pictures of odd height do not start on the border of two pixels. In pixels of the map. */
const SCENE_SHIFT = 0.1;
const SHADOW_MAP_SIZES = new Map([
    [ShadowQuality.High, 4096],
    [ShadowQuality.Medium, 2048],
    [ShadowQuality.Low, 1024],
    [ShadowQuality.Off, 0]
]);
/** Half the width of the light's view while the heights of the map are unknown. */
const SHADOW_REACH = 3500 * Coords.ISO_WORLD_SCALE;
/** Translucent sprites like shadows are drawn after the models, which are sorted at the origin, and before the effects on the map. */
const SPRITES_SORTED_AT = new THREE.Vector3(1000, 1000, 1000);
export class WorldScene extends RenderableContainer {
    public scene: THREE.Scene;
    public camera: THREE.OrthographicCamera;
    public viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    public cameraPan: CameraPan;
    public cameraZoom: CameraZoom;
    public shadowQuality: BoxedVar<ShadowQuality>;
    /** Direction of the view. */
    readonly rig = new ViewRig();
    /** Draws the scene in place of the renderer. */
    pipeline?: ScenePipeline;
    private hasOwnShadows = true;
    private readonly focus = new THREE.Vector3();
    private lastRigVersion = -1;
    private lastFocusHeight = 0;
    private initialized: boolean = false;
    private ambientLight: THREE.AmbientLight;
    private directionalLight: THREE.DirectionalLight;
    private shadowFitter = new DirectionalShadowFitter(128, 32 * Coords.ISO_WORLD_SCALE);
    private hasShadowReceiverHeights = false;
    private isShadowDue = false;
    private lastShadowTime = 0;
    private lastShadowMatrix = new THREE.Matrix4();
    private haveCastersChanged = false;
    private batchViewFrustum = new THREE.Frustum();
    private batchProjectionMatrix = new THREE.Matrix4();
    private _onBeforeCameraUpdate = new EventDispatcher<WorldScene, number>();
    private _onCameraUpdate = new EventDispatcher<WorldScene, number>();
    private _onTurn = new EventDispatcher<WorldScene, ViewRig>();
    private lastCameraPan?: {
        x: number;
        y: number;
    };
    private lastCameraZoom?: number;
    private meshBatchManager?: MeshBatchManager;
    private lightFocusPoint?: {
        x: number;
        y: number;
    };
    get onBeforeCameraUpdate() {
        return this._onBeforeCameraUpdate.asEvent();
    }
    get onCameraUpdate() {
        return this._onCameraUpdate.asEvent();
    }
    /** The direction of the view has changed, the camera follows in the same frame. */
    get onTurn() {
        return this._onTurn.asEvent();
    }
    static factory(viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    }, enableLighting: BoxedVar<boolean>, shadowQuality: BoxedVar<ShadowQuality>): WorldScene {
        let scene = new THREE.Scene();
        scene.matrixAutoUpdate = false;
        const camera = WorldScene.createCamera(viewport);
        const cameraPan = new CameraPan(enableLighting);
        const cameraZoom = new CameraZoom(enableLighting);
        return new WorldScene(scene, camera, viewport, cameraPan, cameraZoom, shadowQuality);
    }
    static getCameraParams(viewport: {
        width: number;
        height: number;
    }) {
        const alpha = Coords.ISO_CAMERA_ALPHA;
        const beta = Coords.ISO_CAMERA_BETA;
        const worldScale = Coords.ISO_WORLD_SCALE;
        return {
            alpha,
            beta,
            d: (viewport.height / 2) * Coords.COS_ISO_CAMERA_BETA * worldScale,
            aspect: viewport.width / viewport.height,
            far: CAMERA_FAR * worldScale
        };
    }
    static createCamera(viewport: {
        width: number;
        height: number;
    }): THREE.OrthographicCamera {
        const { alpha, beta, d, aspect, far } = this.getCameraParams(viewport);
        const camera = new THREE.OrthographicCamera(-d * aspect, d * aspect, d, -d, 0, far);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = +beta;
        camera.rotation.x = -alpha;
        camera.userData.pictureRotation = camera.rotation.clone();
        return camera;
    }
    constructor(scene: THREE.Scene, camera: THREE.OrthographicCamera, viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    }, cameraPan: CameraPan, cameraZoom: CameraZoom, shadowQuality: BoxedVar<ShadowQuality>) {
        super(scene);
        this.scene = scene;
        this.camera = camera;
        this.viewport = viewport;
        this.cameraPan = cameraPan;
        this.cameraZoom = cameraZoom;
        this.shadowQuality = shadowQuality;
        this.ambientLight = new THREE.AmbientLight(0xFFFFFF, AMBIENT_LIGHT_INTENSITY);
        this.directionalLight = new THREE.DirectionalLight(0xFFFFFF, 1);
        this._onBeforeCameraUpdate = new EventDispatcher<WorldScene, number>();
        this._onCameraUpdate = new EventDispatcher<WorldScene, number>();
    }
    /**
     * Saves weak graphics cards most of the work on a fine screen: as long as a pixel of the map covers whole game pixels,
     * the small picture shows nearly as much as a large one. Only the voxels would get finer.
     */
    get keepsGamePixels(): boolean {
        return !this.pipeline && getVisualQuality().profile.value.tier <= EffectsQuality.Medium && Number.isInteger(this.cameraZoom.getZoom());
    }
    updateViewport(viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    }): void {
        this.viewport = viewport;
        const { d, aspect } = WorldScene.getCameraParams(viewport);
        const camera = this.camera;
        camera.left = -d * aspect;
        camera.right = d * aspect;
        camera.top = d;
        camera.bottom = -d;
        camera.updateProjectionMatrix();
        // Its exact place depends on the size and the resolution of the view.
        this.lastCameraZoom = undefined;
    }
    updateCamera(pan: {
        x: number;
        y: number;
    }, zoom: number): void {
        const { camera, rig } = this;
        const { right, up, back } = rig;
        camera.rotation.y = Coords.ISO_CAMERA_BETA + rig.yaw;
        camera.rotation.x = -rig.pitch;
        facing.copy(rig.facing);
        const { width, height } = this.viewport;
        const pixel = (camera.right - camera.left) / width;
        const pixelScale = this.keepsGamePixels ? 1 : getOutputScale(), pixelZoom = zoom * pixelScale;
        let across = pan.x, down = pan.y, distance = CAMERA_FAR * Coords.ISO_WORLD_SCALE;
        if (!rig.isClassic) {
            const focus = rig.panToWorld(pan, this.focus);
            across = focus.dot(right) / pixel;
            down = -focus.dot(up) / pixel;
            // Behind its goal the map lies on both sides of it.
            distance = distance / 2 + focus.dot(back);
        }
        const x = this.placeOnPixels(across, pixelZoom) + avoidPixelBorders(pixelZoom, width * pixelScale);
        const y = this.placeOnPixels(down, pixelZoom) + avoidPixelBorders(pixelZoom, height * pixelScale, SCENE_SHIFT);
        camera.position.copy(back).multiplyScalar(distance).addScaledVector(right, x * pixel).addScaledVector(up, -y * pixel);
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        camera.updateMatrix();
        camera.updateMatrixWorld(false);
    }
    /**
     * Whole pixels of the screen, or the pictures would flicker while the view moves.
     * Not while the magnification or the direction changes: then the point below the pointer would tremble.
     */
    private placeOnPixels(pan: number, pixelZoom: number): number {
        return this.cameraZoom.isGliding() || this.rig.isTurning ? pan : Math.round(pan * pixelZoom) / pixelZoom;
    }
    create3DObject(): void {
        super.create3DObject();
        if (!this.initialized) {
            this.initialized = true;
            this.scene.position.x -= SCENE_SHIFT * Coords.ISO_WORLD_SCALE;
            this.scene.position.z -= SCENE_SHIFT * Coords.ISO_WORLD_SCALE;
            this.scene.updateMatrix();
            this.scene.add(this.ambientLight);
            const light = this.directionalLight;
            light.position.set(-87.012, 204.338, 195.409);
            if (this.lightFocusPoint) {
                light.position.x += this.lightFocusPoint.x;
                light.position.z += this.lightFocusPoint.y;
                light.target.position.set(this.lightFocusPoint.x, 0, this.lightFocusPoint.y);
                light.target.updateMatrixWorld(undefined);
            }
            const { camera } = light.shadow;
            camera.near = -4000 * Coords.ISO_WORLD_SCALE;
            camera.far = 3000 * Coords.ISO_WORLD_SCALE;
            this.resetShadowCamera();
            light.shadow.autoUpdate = false;
            this.updateShadowQuality();
            this.shadowQuality.onChange.subscribe(this.updateShadowQuality);
            getVisualQuality().profile.onChange.subscribe(this.updateShadowQuality);
            this.scene.add(light);
            this.scene.add(this.camera);
            this.meshBatchManager = new MeshBatchManager(this, SPRITES_SORTED_AT);
            this.add(this.meshBatchManager);
            (this.scene as any).autoUpdate = false;
        }
    }
    /** The option of the player, as far as the device can take it. */
    private readonly updateShadowQuality = (): void => {
        const quality = this.shadowQuality.value, light = this.directionalLight;
        const chosenSize = SHADOW_MAP_SIZES.get(quality);
        if (chosenSize === undefined) {
            throw new Error(`Unsupported shadow quality "${quality}"`);
        }
        const size = Math.min(chosenSize, getVisualQuality().profile.value.maxShadowMapSize);
        light.castShadow = size > 0 && this.hasOwnShadows;
        if (!light.castShadow) {
            this.camera.layers.disable(SHADOW_SURFACE_LAYER);
            this.disposeShadowMap();
            return;
        }
        this.camera.layers.enable(SHADOW_SURFACE_LAYER);
        if (light.shadow.mapSize.x !== size || light.shadow.mapSize.y !== size) {
            this.disposeShadowMap();
            light.shadow.mapSize.set(size, size);
        }
    };
    /** False while something else throws the shadows. */
    set throwsShadows(throwsShadows: boolean) {
        this.hasOwnShadows = throwsShadows;
        this.updateShadowQuality();
    }
    setShadowReceiverHeights(min: number, max: number): void {
        this.shadowFitter.setReceiverHeights(min, max);
        this.hasShadowReceiverHeights = true;
    }
    private resetShadowCamera(): void {
        const { camera } = this.directionalLight.shadow;
        camera.left = camera.bottom = -SHADOW_REACH;
        camera.right = camera.top = SHADOW_REACH;
        camera.updateProjectionMatrix();
    }
    /** Called by the renderer: what the graphics card has drawn itself is gone. */
    handleContextRestored(): void {
        this.disposeShadowMap();
        this.pipeline?.handleContextRestored?.();
    }
    private disposeShadowMap(): void {
        const { shadow } = this.directionalLight;
        shadow.map?.dispose();
        shadow.map = null;
        shadow.needsUpdate = true;
    }
    setLightFocusPoint(x: number, y: number): void {
        this.lightFocusPoint = { x, y };
    }
    applyLighting(lighting: {
        computeTint: (type: LightingType) => THREE.Vector3;
        getAmbientIntensity: () => number;
    }): void {
        const tint = lighting.computeTint(LightingType.Ambient);
        this.ambientLight.color.setRGB(tint.x, tint.y, tint.z);
        this.directionalLight.color.setRGB(tint.x, tint.y, tint.z);
        const ambientIntensity = lighting.getAmbientIntensity();
        this.ambientLight.intensity = ambientIntensity * AMBIENT_LIGHT_INTENSITY;
        this.directionalLight.intensity = ambientIntensity;
    }
    update(deltaTime: number, ...args: any[]): void {
        super.update(deltaTime, ...args);
        this._onBeforeCameraUpdate.dispatch(this, deltaTime);
        const lastPan = this.cameraPan.getPan();
        const shift = this.cameraZoom.update(deltaTime);
        if (shift) {
            // From the place before the change, which may have moved the limits.
            const way = this.rig.screenToPan(shift.x, shift.y);
            this.cameraPan.setPan({ x: lastPan.x + way.x, y: lastPan.y + way.y });
        }
        const { rig } = this;
        rig.focusHeight = this.cameraPan.takeHeight() ?? rig.focusHeight;
        if (rig.update(deltaTime)) {
            this._onTurn.dispatch(this, rig);
        }
        const zoom = this.cameraZoom.getZoom();
        const pan = this.cameraPan.getPan();
        if (!pointEquals(pan, this.lastCameraPan) || this.lastCameraZoom !== zoom || this.lastRigVersion !== rig.version || this.lastFocusHeight !== rig.focusHeight) {
            this.updateCamera(pan, zoom);
            this.lastRigVersion = rig.version;
            this.lastFocusHeight = rig.focusHeight;
            this.lastCameraZoom = zoom;
            this.lastCameraPan = pan;
        }
        this._onCameraUpdate.dispatch(this, deltaTime);
        this.scene.updateMatrixWorld(false);
        const shadowFrustum = this.directionalLight.castShadow ? this.fitShadows(deltaTime) : undefined;
        const hasViewFrustum = updatePaddedFrustum(this.camera, this.viewport, 128,
            this.batchViewFrustum, this.batchProjectionMatrix);
        this.meshBatchManager?.setCullingFrustums(hasViewFrustum ? this.batchViewFrustum : undefined, shadowFrustum);
        this.meshBatchManager?.updateMeshes();
        if (shadowFrustum) {
            this.scheduleShadows(deltaTime);
        }
    }
    /**
     * Points the light at what the camera sees, unless the shadow map of an earlier frame is still good enough.
     * Returns the volume from which shadows can fall into the picture.
     */
    private fitShadows(time: number): THREE.Frustum {
        const light = this.directionalLight, { shadow } = light;
        const age = time - this.lastShadowTime;
        this.isShadowDue = shadow.needsUpdate || age < 0 || age >= getVisualQuality().profile.value.shadowInterval ||
            this.hasShadowReceiverHeights && !this.shadowFitter.covers(this.camera, light, this.viewport);
        if (this.isShadowDue) {
            if (this.hasShadowReceiverHeights && !this.shadowFitter.fit(this.camera, light, this.viewport)) {
                this.shadowFitter.invalidate();
                this.resetShadowCamera();
            }
            shadow.updateMatrices(light);
        }
        return shadow.getFrustum();
    }
    /** Has the shadow map drawn again if it is due and would look different. */
    private scheduleShadows(time: number): void {
        const { shadow } = this.directionalLight;
        this.haveCastersChanged ||= !!this.meshBatchManager?.haveCastersChanged;
        if (this.isShadowDue && (this.haveCastersChanged || shadow.needsUpdate || !this.lastShadowMatrix.equals(shadow.matrix))) {
            shadow.needsUpdate = true;
            this.lastShadowMatrix.copy(shadow.matrix);
            this.lastShadowTime = time;
            this.haveCastersChanged = false;
        }
    }
    dispose(): void {
        this.shadowQuality.onChange.unsubscribe(this.updateShadowQuality);
        getVisualQuality().profile.onChange.unsubscribe(this.updateShadowQuality);
        this.disposeShadowMap();
        if (this.meshBatchManager) {
            this.meshBatchManager.dispose();
            this.remove(this.meshBatchManager);
            this.meshBatchManager = undefined;
        }
        this.scene.remove(this.ambientLight);
        this.scene.remove(this.directionalLight);
    }
}
