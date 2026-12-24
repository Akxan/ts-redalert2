import { IconScene } from '../scene/IconScene.mjs';
import { AIRCRAFT } from './aircraft.mjs';
import { BEASTS } from './beasts.mjs';
import { PEOPLE } from './people.mjs';
import { POWERS } from './powers.mjs';
import { SHIPS_AT_SEA } from './ships.mjs';
import { STRUCTURES } from './structures.mjs';
import { VEHICLES } from './vehicles.mjs';

/** Name of the cameo without "icon.shp" -> [side of the frame, look of sky and light, camera, function that fills the scene]. */
export const ICONS = { ...STRUCTURES, ...PEOPLE, ...BEASTS, ...VEHICLES, ...AIRCRAFT, ...SHIPS_AT_SEA, ...POWERS };

export function sceneOf(name) {
    const [side, look, view, draw] = ICONS[name], scene = new IconScene(name, side, look);
    scene.view = view;
    draw(scene);
    scene.prepare();
    return scene;
}
