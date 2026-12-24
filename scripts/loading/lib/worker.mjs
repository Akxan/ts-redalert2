import { setPriority } from 'node:os';
import { workerData } from 'node:worker_threads';
import { Stage } from './tracer.mjs';

setPriority(15);
const { region: [x0, y0, x1, y1], next } = workerData, stage = new Stage(workerData.stage), ROWS = 4;
for (;;) {
    const from = y0 + Atomics.add(next, 0, ROWS);
    if (from >= y1) {
        break;
    }
    for (let y = from; y < Math.min(y1, from + ROWS); y++) {
        for (let x = x0; x < x1; x++) {
            stage.pixel(x, y);
        }
    }
}
