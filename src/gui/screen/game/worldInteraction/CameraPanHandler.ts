import * as THREE from 'three';
import { pointEquals } from '@/util/geometry';
import { PointerType } from '@/engine/type/PointerType';
import { clamp } from '@/util/math';
import { ScrollSpeed } from './ScrollSpeed';
export class CameraPanHandler {
    private startPos?: {
        x: number;
        y: number;
    };
    private initialPan?: {
        x: number;
        y: number;
    };
    private readonly panVector = new THREE.Vector2();
    private isPanning = false;
    private paused = false;
    private stickyMode = false;
    private readonly speed = new ScrollSpeed();
    constructor(private readonly cameraPan: any, private readonly pointer: any, private readonly panRate: any, private readonly freeCamera: any, private readonly worldScene: any) { }
    private readonly onFrame = (time: number): void => {
        if (this.paused || !this.isPanning) {
            return;
        }
        const { panVector, speed, stickyMode } = this;
        if (!panVector.x && !panVector.y && speed.isStill()) {
            this.pointer.setPointerType(PointerType.Pan);
            return;
        }
        const currentPan = this.cameraPan.getPan();
        const reachable = this.clampPan(currentPan, panVector);
        const blockedX = panVector.x && reachable.x === currentPan.x;
        const blockedY = panVector.y && reachable.y === currentPan.y;
        let subFrame = 0;
        if (blockedX || blockedY) {
            const blocked = new THREE.Vector2(blockedX ? Math.sign(panVector.x) : 0, blockedY ? Math.sign(panVector.y) : 0);
            subFrame = 1 + ((THREE.MathUtils.radToDeg(blocked.angle()) + 90) % 360) / 45;
        }
        this.pointer.setPointerType(PointerType.Pan, subFrame);
        const nextPan = stickyMode
            ? this.clampPan(this.initialPan!, panVector)
            : this.clampPan(currentPan, speed.advance(panVector, time));
        const panChanged = !pointEquals(nextPan, currentPan);
        if (panChanged) {
            this.cameraPan.setPan(nextPan);
        }
        this.isPanning = stickyMode ? panChanged : !pointEquals(reachable, currentPan) || !speed.isStill();
        if (!this.isPanning) {
            speed.stop();
        }
    };
    /** Where the view gets from a place after a way in pixels of the screen. */
    private clampPan(from: { x: number; y: number }, way: { x: number; y: number }): { x: number; y: number } {
        const { cameraZoom, rig } = this.worldScene, zoom = cameraZoom.getZoom();
        const shift = rig.screenToPan(way.x / zoom, way.y / zoom);
        const x = from.x + shift.x, y = from.y + shift.y;
        if (this.freeCamera.value) {
            return { x, y };
        }
        const limits = this.cameraPan.getPanLimits();
        return { x: clamp(x, limits.x, limits.x + limits.width), y: clamp(y, limits.y, limits.y + limits.height) };
    }
    start(pointer: {
        x: number;
        y: number;
    }): void {
        this.startPos = pointer;
        this.initialPan = undefined;
        this.isPanning = false;
        this.panVector.set(0, 0);
        this.worldScene.onBeforeCameraUpdate.subscribe(this.onFrame);
    }
    update(pointer: {
        x: number;
        y: number;
    }, sticky: boolean): void {
        if (!this.startPos) {
            return;
        }
        if (sticky) {
            this.initialPan ||= this.cameraPan.getPan();
            this.panVector.x = this.startPos.x - pointer.x;
            this.panVector.y = this.startPos.y - pointer.y;
        }
        else {
            const rate = (this.panRate.value / 5) * 100;
            this.panVector.x = (rate * clamp(pointer.x - this.startPos.x, -600, 600)) / 600;
            this.panVector.y = (rate * clamp(pointer.y - this.startPos.y, -600, 600)) / 600;
        }
        this.isPanning = true;
        this.stickyMode = sticky;
    }
    finish(): void {
        this.worldScene.onBeforeCameraUpdate.unsubscribe(this.onFrame);
        this.pointer.setPointerType(PointerType.Default);
        this.initialPan = undefined;
        this.startPos = undefined;
        this.isPanning = false;
        this.panVector.set(0, 0);
        this.speed.stop();
    }
    setPaused(paused: boolean): void {
        this.paused = paused;
        this.speed.stop();
    }
    dispose(): void {
        this.finish();
    }
}
