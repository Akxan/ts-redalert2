import type { ModelStage } from './ModelStage';
/** Radians per pixel of the page. */
const TURN_ACROSS = 0.0085, TURN_ALONG = 0.0052;
const ZOOM_PER_PIXEL = 0.0032;
const LONGEST_STEP = 0.32;
const LINE = 16;
interface Finger {
    x: number;
    y: number;
}
/** Mouse, trackpad and fingers on the stage: drag to turn, wheel or two fingers to zoom, right button to move the view. */
export function attachStageControls(stage: ModelStage, area: HTMLElement, onTurn: () => void, onReset: () => void): () => void {
    const { canvas } = stage, fingers = new Map<number, Finger>();
    let moves = false;
    const spread = () => {
        const [a, b] = [...fingers.values()];
        return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (event: PointerEvent) => {
        fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        moves = event.button !== 0 || event.shiftKey;
        canvas.setPointerCapture(event.pointerId);
        canvas.classList.add('is-held');
        (document.activeElement as HTMLElement | null)?.blur();
    };
    const move = (event: PointerEvent) => {
        const finger = fingers.get(event.pointerId);
        if (!finger) {
            return;
        }
        const dx = event.clientX - finger.x, dy = event.clientY - finger.y, before = fingers.size > 1 ? spread() : 0;
        finger.x = event.clientX;
        finger.y = event.clientY;
        if (fingers.size > 1) {
            stage.zoomBy(spread() / Math.max(1, before));
            stage.moveBy(dx / 2, dy / 2);
        }
        else if (moves) {
            stage.moveBy(dx, dy);
        }
        else if (dx || dy) {
            onTurn();
            stage.turnBy(-dx * TURN_ACROSS, dy * TURN_ALONG);
        }
    };
    const up = (event: PointerEvent) => {
        fingers.delete(event.pointerId);
        if (!fingers.size) {
            canvas.classList.remove('is-held');
        }
    };
    const wheel = (event: WheelEvent) => {
        // The page itself never scrolls or zooms here.
        event.preventDefault();
        const way = event.deltaY * (event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? 400 : 1) * (event.ctrlKey ? 3 : 1);
        stage.zoomBy(Math.exp(-Math.sign(way) * Math.min(LONGEST_STEP, Math.abs(way) * ZOOM_PER_PIXEL)));
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('dblclick', onReset);
    // The canvas keeps its wheel to itself, the keys above it hand theirs on.
    canvas.addEventListener('wheel', wheel, { passive: false });
    area.addEventListener('wheel', wheel, { passive: false });
    return () => {
        area.removeEventListener('wheel', wheel);
    };
}
