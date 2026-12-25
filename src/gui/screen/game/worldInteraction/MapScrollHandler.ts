import * as THREE from 'three';
import { pointEquals } from '@/util/geometry';
import { clamp } from '@/util/math';
import { PointerType } from '@/engine/type/PointerType';
import type { Renderer } from '@/engine/gfx/Renderer';
import { ScrollSpeed } from './ScrollSpeed';
/** Pixels per step while a key is held. */
const KEY_RATE = 30;
export class MapScrollHandler {
    private isActive = false;
    /** It also waits at the border of the map, for as long as somebody wants to go on. */
    private isListening = false;
    private forceScrollCancelRequested = false;
    private panDirection?: THREE.Vector2;
    private pointerFrameNo = 0;
    private forceScrollDirection?: THREE.Vector2;
    private readonly speed = new ScrollSpeed();
    private readonly wantedSpeed = new THREE.Vector2();
    constructor(private readonly renderer: Pick<Renderer, 'getSize'>, private readonly cameraPan: any, private readonly pointer: any, private readonly scrollRate: any, private readonly worldScene: any) { }
    private readonly onFrame = (time: number): void => {
        if (!this.isActive && !this.canGoOn()) {
            if (!this.isWanted()) {
                this.stopListening();
            }
            return;
        }
        this.isActive = true;
        const { speed, wantedSpeed, panDirection, forceScrollDirection } = this;
        wantedSpeed.set(0, 0);
        if (panDirection?.x || panDirection?.y) {
            const canMove = !pointEquals(this.clampPan(panDirection), this.cameraPan.getPan());
            this.pointer.setPointerType(canMove ? PointerType.Scroll : PointerType.NoScroll, this.pointerFrameNo);
            wantedSpeed.copy(panDirection).multiplyScalar((this.scrollRate.value / 5) * 10);
        }
        if (forceScrollDirection) {
            wantedSpeed.copy(forceScrollDirection).multiplyScalar(KEY_RATE);
        }
        const isWanted = wantedSpeed.x !== 0 || wantedSpeed.y !== 0;
        const nextPan = this.clampPan(speed.advance(wantedSpeed, time));
        const hasMoved = !pointEquals(nextPan, this.cameraPan.getPan());
        if (hasMoved) {
            this.cameraPan.setPan(nextPan);
        }
        this.isActive = isWanted ? !pointEquals(this.clampPan(wantedSpeed), nextPan) : hasMoved && !speed.isStill();
        if (this.forceScrollCancelRequested) {
            this.forceScrollCancelRequested = false;
            this.forceScrollDirection = undefined;
        }
        if (!this.isActive) {
            speed.stop();
            if (!this.isWanted()) {
                this.stopListening();
            }
        }
    };
    private isWanted(): boolean {
        return !!this.forceScrollDirection || this.isScrolling();
    }
    /** The view has come away from the border in another way, by a key or the minimap. A mouse that has left the page does not want anything. */
    private canGoOn(): boolean {
        const way = this.forceScrollDirection ?? (this.pointer.isAway ? undefined : this.panDirection);
        return !!way && !pointEquals(this.clampPan(way), this.cameraPan.getPan());
    }
    private start(): void {
        this.isActive = true;
        if (!this.isListening) {
            this.isListening = true;
            this.worldScene.onBeforeCameraUpdate.subscribe(this.onFrame);
        }
    }
    private stopListening(): void {
        if (this.isListening) {
            this.isListening = false;
            this.worldScene.onBeforeCameraUpdate.unsubscribe(this.onFrame);
        }
    }
    /** Where the view gets after a way in pixels of the screen. */
    private clampPan(way: { x: number; y: number }): { x: number; y: number } {
        const { x, y } = this.cameraPan.getPan();
        const limits = this.cameraPan.getPanLimits();
        const { cameraZoom, rig } = this.worldScene, zoom = cameraZoom.getZoom();
        // Only a view that can be turned has a rig. In the flat view the ways on the screen are those of the map.
        const shift = rig ? rig.screenToPan(way.x / zoom, way.y / zoom) : { x: way.x / zoom, y: way.y / zoom };
        return {
            x: clamp(x + shift.x, limits.x, limits.x + limits.width),
            y: clamp(y + shift.y, limits.y, limits.y + limits.height),
        };
    }
    isScrolling(): boolean {
        return !!this.panDirection && (!!this.panDirection.x || !!this.panDirection.y);
    }
    requestForceScroll(direction: THREE.Vector2): void {
        this.forceScrollDirection = direction.clone?.() ?? new THREE.Vector2(direction.x, direction.y);
        this.forceScrollCancelRequested = false;
        this.start();
    }
    cancelForceScroll(): void {
        if (this.isActive) {
            this.forceScrollCancelRequested = true;
        }
        else {
            // At the border of the map nothing moves any more, and the next scroll must not begin with this one.
            this.forceScrollDirection = undefined;
        }
    }
    update(pointer: {
        x: number;
        y: number;
    }): void {
        const { width, height } = this.renderer.getSize();
        let directionX = pointer.x < 3 ? -1 : pointer.x > width - 4 ? 1 : 0;
        let directionY = pointer.y < 3 ? -1 : pointer.y > height - 4 ? 1 : 0;
        if (directionX) {
            if (pointer.y < Math.min(300, height / 3)) {
                directionY = -1;
            }
            else if (pointer.y > Math.max(height - 300, (2 * height) / 3)) {
                directionY = 1;
            }
        }
        else if (directionY) {
            if (pointer.x < Math.min(300, width / 3)) {
                directionX = -1;
            }
            else if (pointer.x > Math.max(width - 300, (2 * width) / 3)) {
                directionX = 1;
            }
        }
        this.panDirection = new THREE.Vector2(directionX, directionY);
        this.pointerFrameNo = ((THREE.MathUtils.radToDeg(this.panDirection.angle()) + 90) % 360) / 45;
        this.start();
    }
    cancel(): void {
        this.stopListening();
        this.isActive = false;
        this.speed.stop();
        this.forceScrollCancelRequested = false;
        this.forceScrollDirection = undefined;
    }
    dispose(): void {
        this.cancel();
    }
}
