import { getModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { ModelStage } from './ModelStage';
import { ViewerPanel } from './ViewerPanel';
const TURN_PER_PIXEL = 0.0085;
async function start(): Promise<void> {
    const view = document.getElementById('view')!, note = document.getElementById('note')!;
    const library = getModelLibrary();
    await library.open();
    const stage = new ModelStage(view, library), panel = new ViewerPanel(stage);
    document.getElementById('side')!.append(panel.list);
    document.getElementById('foot')!.append(panel.bar);
    view.append(panel.title);
    const resize = () => stage.setSize(view.clientWidth, view.clientHeight);
    new ResizeObserver(resize).observe(view);
    resize();
    let held: { id: number; moves: boolean } | undefined;
    const { canvas } = stage;
    canvas.addEventListener('pointerdown', (event) => {
        held = { id: event.pointerId, moves: event.button !== 0 || event.shiftKey };
        canvas.setPointerCapture(event.pointerId);
        panel.stopCircling();
    });
    canvas.addEventListener('pointermove', (event) => {
        if (held?.id === event.pointerId) {
            if (held.moves) {
                stage.moveBy(event.movementX, event.movementY);
            }
            else {
                stage.rig.turnBy(-event.movementX * TURN_PER_PIXEL, event.movementY * TURN_PER_PIXEL * 0.6);
            }
        }
    });
    const release = () => (held = undefined);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('dblclick', () => stage.resetView());
    view.addEventListener('wheel', (event) => {
        event.preventDefault();
        stage.zoomBy(Math.exp(-Math.sign(event.deltaY) * Math.min(0.22, Math.abs(event.deltaY) * 0.004)));
    }, { passive: false });
    const frame = (time: number) => {
        stage.update(time);
        requestAnimationFrame(frame);
    };
    panel.openAddress();
    requestAnimationFrame(frame);
    note.remove();
    Object.assign(window, { stage, panel });
}
start().catch((error) => {
    console.error(error);
    document.getElementById('note')!.textContent = `打不开：${(error as Error).message}`;
});
