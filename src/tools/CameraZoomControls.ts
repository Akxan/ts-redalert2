import { PointerEvents } from '../gui/PointerEvents';
import { CameraZoom } from '../engine/renderable/CameraZoom';
import { WheelSteps } from '../gui/screen/game/worldInteraction/WheelSteps';
interface PointerEventData {
    wheelDeltaY: number;
    timeStamp: number;
}
export class CameraZoomControls {
    private pointerEvents: PointerEvents;
    private cameraZoom: CameraZoom;
    private handleWheel: (event: PointerEventData) => void;
    constructor(pointerEvents: PointerEvents, cameraZoom: CameraZoom) {
        this.pointerEvents = pointerEvents;
        this.cameraZoom = cameraZoom;
        const wheelSteps = new WheelSteps();
        this.handleWheel = (event: PointerEventData) => {
            wheelSteps.turn(this.cameraZoom, event);
        };
    }
    init(): void {
        this.pointerEvents.addEventListener("canvas", "wheel", this.handleWheel);
    }
    destroy(): void {
        this.pointerEvents.removeEventListener("canvas", "wheel", this.handleWheel);
    }
}
