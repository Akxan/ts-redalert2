import { Engine } from '@/engine/Engine';
import { NO_TEAM_ID } from '@/game/gameopts/constants';
import { Rules } from '@/game/rules/Rules';
import { JsxRenderer } from '@/gui/jsx/JsxRenderer';
import { LoadingScreenHost } from '@/gui/screen/game/loadingScreen/LoadingScreenHost';
import { ReplayLoadingScreenApi } from '@/gui/screen/game/loadingScreen/ReplayLoadingScreenApi';
import { UiScene } from '@/gui/UiScene';
import { element } from '@/tools/models/elements';
import { findChoices, type StagePlayer } from '@/tools/world/createMatch';
import type { Plate } from '@/tools/world/LoadingPlate';
/** Milliseconds that the loading screen can be seen at least, or it would only flash. */
const LEAST = 350;
/** The loading screen of a match, for a page that is one. */
export class LivePlate implements Plate {
    readonly element = element('div', 'live-loading');
    readonly ready: Promise<void>;
    private readonly scene: UiScene;
    private readonly screen: ReplayLoadingScreenApi;
    private readonly start = performance.now();
    /** @param margin Pixels at the right edge that something else covers */
    constructor(strings: any, title: string, players: readonly StagePlayer[], { clientWidth, clientHeight: height }: HTMLElement, margin: number) {
        const width = clientWidth - margin;
        const rules = new Rules(Engine.getRules());
        const scene = this.scene = UiScene.factory({ x: 0, y: 0, width, height }), html = scene.getHtmlContainer()!;
        this.element.dataset.liveLoadingScreen = '1';
        html.setElement(this.element);
        html.setSize('100%', '100%');
        this.screen = new ReplayLoadingScreenApi(new LoadingScreenHost(rules as any, strings, scene, new JsxRenderer(Engine.images, Engine.palettes, scene.getCamera())));
        this.ready = this.screen.start(players.map((player) => ({ name: player.name, ...findChoices(rules, player), teamId: NO_TEAM_ID })), title);
        scene.create3DObject();
        scene.update(0);
    }
    show(share: number): void {
        this.screen.onLoadProgress(share * 100);
    }
    leave(): void {
        this.show(1);
        window.setTimeout(() => {
            this.screen.dispose();
            this.scene.destroy();
            this.element.remove();
        }, Math.max(0, LEAST - (performance.now() - this.start)));
    }
}
