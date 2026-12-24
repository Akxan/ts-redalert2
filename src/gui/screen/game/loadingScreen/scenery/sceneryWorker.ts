import { SceneryPlayer, type PlayerSettings } from './SceneryPlayer';
export type SceneryRequest = { open: PlayerSettings } | { percent: number } | { gaugeWidth: number };
export type SceneryAnswer = { shown: true } | { error: string };
const scope = self as unknown as {
    onmessage: ((event: MessageEvent<SceneryRequest>) => void) | null;
    postMessage(message: SceneryAnswer): void;
};
let player: SceneryPlayer | undefined;
scope.onmessage = async ({ data }) => {
    if ('open' in data) {
        player = new SceneryPlayer(data.open);
        try {
            await player.open();
            scope.postMessage({ shown: true });
        }
        catch (error) {
            scope.postMessage({ error: String(error) });
        }
    }
    else if ('percent' in data) {
        player?.setProgress(data.percent);
    }
    else {
        player?.setGaugeWidth(data.gaugeWidth);
    }
};
