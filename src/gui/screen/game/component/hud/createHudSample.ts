import type { Hud } from '@/gui/screen/game/component/Hud';
import { UiScene } from '@/gui/UiScene';
/**
 * A control panel that nobody sees. The real one appears together with the battlefield, and that picture would stand still until the
 * graphics card knows how to draw the panel. With this one it finds out behind the loading screen.
 * @returns undefined if it cannot be made. The match goes on without it
 */
export function createHudSample(factory: { create(): Hud }, viewport: UiScene['viewport']): UiScene | undefined {
    try {
        const scene = UiScene.factory(viewport);
        scene.add(factory.create());
        scene.create3DObject();
        scene.update(performance.now());
        return scene;
    }
    catch (error) {
        console.warn('The control panel has no rehearsal', error);
        return undefined;
    }
}
