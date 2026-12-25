import * as THREE from "three";
import { CLASSIC_PITCH, PIXEL_IN_WORLD, PIXEL_RISE, type ViewRig } from "@/engine/view3d/camera/ViewRig";
import { SUN_DIRECTION } from "@/engine/view3d/light/Sun";
import type { ViewPipeline } from "@/engine/view3d/pipeline/ViewPipeline";
const PIXELS_PER_UNIT = 30 / 256;
const UNITS_PER_TILE = 256;
const back = new THREE.Vector3();
export type ViewDirection = Pick<ViewRig, "isClassic" | "yaw" | "pitch" | "right" | "up" | "version">;
/**
 * What the effects call pixels: pixels of the screen at zoom 1, x to the right, y down, counted from the origin of the
 * world. In the classic view that is the picture of the map. When the camera walks around the map, the axes of the
 * pixels go with it. The conversions are those of whatever direction the view has now.
 */
export class ViewFrame {
    isClassic = true;
    /** Pixels per world unit along x and z. */
    private rightX = PIXELS_PER_UNIT;
    private rightZ = -PIXELS_PER_UNIT;
    private downX = PIXELS_PER_UNIT / 2;
    private downZ = PIXELS_PER_UNIT / 2;
    /** Pixels per world unit of height. */
    private rise = 1 / PIXEL_RISE;
    private version = -1;
    /** The solid things of the 3D view, as `ViewPipeline.surfaceUniforms`: `uDepth` and, in `uEye.w`, what a depth of 1 is. */
    surfaces?: Readonly<Record<string, THREE.IUniform>>;
    /** Where effects put solid and transparent things of their own, and what the shaders of the 3D view share. Undefined in the classic view. */
    stage?: Pick<ViewPipeline, "solids" | "water" | "late" | "veils" | "uniforms" | "lightState" | "prepareShaders">;
    /** For shaders, all share these. */
    readonly uniforms = {
        /** Pixels per tile: to the right along x and z, down along x and z. */
        uToPixels: { value: new THREE.Vector4(30, -30, 15, 15) },
        /** Tiles per pixel: x from right and down, z from right and down. */
        uToTiles: { value: new THREE.Vector4(1 / 60, 1 / 30, -1 / 60, 1 / 30) },
        /** How much of the height is seen, compared to the classic view. */
        uRise: { value: 1 },
        /** Turn of the ground on the screen, and how deep a round thing on the ground looks. */
        uGround: { value: new THREE.Vector2(0, 0.5) },
        /** 1 while the 3D view draws. */
        uSolid: { value: 0 },
        /** Direction of the sun as the viewer sees it: right, up, towards the viewer. */
        uSunSeen: { value: new THREE.Vector3(-0.675, 0.469, 0.57) },
    };
    /**
     * Whether the 3D view draws. Nothing keeps to the grid of the classic view's pixels then: patterns lie on the ground and
     * things are where they are, or all of them would jump and slide while the camera turns.
     */
    set isSolid(isSolid: boolean) {
        this.uniforms.uSolid.value = isSolid ? 1 : 0;
    }
    get isSolid(): boolean {
        return this.uniforms.uSolid.value > 0;
    }
    follow(direction: ViewDirection | undefined): void {
        const version = direction?.version ?? 0;
        if (version === this.version) {
            return;
        }
        this.version = version;
        this.isClassic = !direction || direction.isClassic;
        const { uToPixels, uToTiles, uRise, uGround, uSunSeen } = this.uniforms;
        if (this.isClassic) {
            this.rightX = -(this.rightZ = -PIXELS_PER_UNIT);
            this.downX = this.downZ = PIXELS_PER_UNIT / 2;
            this.rise = 1 / PIXEL_RISE;
            uGround.value.set(0, Math.sin(CLASSIC_PITCH));
        }
        else {
            const { right, up, yaw, pitch } = direction!;
            this.rightX = right.x / PIXEL_IN_WORLD;
            this.rightZ = right.z / PIXEL_IN_WORLD;
            this.downX = -up.x / PIXEL_IN_WORLD;
            this.downZ = -up.z / PIXEL_IN_WORLD;
            this.rise = up.y / PIXEL_IN_WORLD;
            uGround.value.set(yaw, Math.sin(pitch));
        }
        if (direction) {
            const { right, up } = direction, across = SUN_DIRECTION.dot(right), along = SUN_DIRECTION.dot(up);
            uSunSeen.value.set(across, along, SUN_DIRECTION.dot(back.crossVectors(right, up)));
        }
        const { rightX, rightZ, downX, downZ } = this, size = (rightX * downZ - rightZ * downX) * UNITS_PER_TILE;
        uToPixels.value.set(rightX, rightZ, downX, downZ).multiplyScalar(UNITS_PER_TILE);
        uToTiles.value.set(downZ / size, -rightZ / size, -downX / size, rightX / size);
        uRise.value = this.rise * PIXEL_RISE;
    }
    toScreenX(x: number, z: number): number {
        return this.isClassic ? (x - z) * PIXELS_PER_UNIT : x * this.rightX + z * this.rightZ;
    }
    toScreenY(x: number, y: number, z: number): number {
        return this.isClassic ? ((x + z) * PIXELS_PER_UNIT) / 2 - y / PIXEL_RISE : x * this.downX + z * this.downZ - y * this.rise;
    }
    /** What lies at a point of the screen on the plane of a height. */
    toPlace<T extends { x: number; z: number }>(screenX: number, screenY: number, place: T, y: number = 0): T {
        if (this.isClassic) {
            const down = screenY + y / PIXEL_RISE;
            place.x = (down + screenX / 2) / PIXELS_PER_UNIT;
            place.z = (down - screenX / 2) / PIXELS_PER_UNIT;
            return place;
        }
        const { rightX, rightZ, downX, downZ } = this, down = screenY + y * this.rise;
        const size = rightX * downZ - rightZ * downX;
        place.x = (screenX * downZ - down * rightZ) / size;
        place.z = (down * rightX - screenX * downX) / size;
        return place;
    }
}
/** There is one battlefield on the screen at a time. Its effects and their shaders all look the same way. */
export const viewFrame = new ViewFrame();
/** Leaves the object out of the classic view. */
export function showInSolidView<T extends THREE.Object3D>(object: T): T {
    return Object.defineProperty(object, "visible", { get: () => viewFrame.isSolid });
}
