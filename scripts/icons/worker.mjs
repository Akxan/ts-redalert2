import { parentPort, workerData } from 'node:worker_threads';
import { ICON } from './atlas.mjs';
import { sceneOf } from './recipes/index.mjs';
import { Tracer } from './render/Tracer.mjs';
import { develop } from './render/develop.mjs';

/** Painted twice as large, then reduced: `samples` = points per pixel, `rays` = rays per point for the light of the surroundings. */
const { samples, rays } = workerData.draft ? { samples: 1, rays: 1 } : { samples: 4, rays: 2 };

parentPort.on('message', (name) => {
    const scene = sceneOf(name);
    const film = new Tracer(scene).render(ICON.width * 2, ICON.height * 2, samples, rays);
    parentPort.postMessage({ name, rgb: develop(film, scene).rgb });
});
