import { getOutputScale, OutputScaleWatcher } from '@/engine/gfx/OutputScale';
import { EffectsQuality, getQualityProfile } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import type { Language } from './modelNames';
import { addressOf, ShowRoom } from './ShowRoom';
/** The show room as a page of its own, without the game around it. `?lang=en` shows it in English. */
async function start(): Promise<void> {
    const language: Language = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'zh';
    const response = await fetch(`/res/locale/${language === 'zh' ? 'zh-CN' : 'en-US'}.json`);
    const texts = await response.json() as Record<string, string>;
    const root = document.getElementById('ra2web-root')!, profile = new BoxedVar(getQualityProfile(EffectsQuality.Ultra));
    const watcher = new OutputScaleWatcher(window, () => ({ width: window.innerWidth, height: window.innerHeight }), profile, () => room.resize());
    watcher.init();
    window.addEventListener('resize', () => watcher.refresh());
    const host = document.createElement('div');
    host.style.height = '100%';
    const room = await ShowRoom.create(host, {
        text: (key) => texts[key.toLowerCase()] ?? key, language, getOutputScale, profile,
        onOpen: (pick) => history.replaceState(null, '', `#${encodeURIComponent(addressOf(pick))}`),
    });
    root.replaceChildren(host);
    await room.openAddress(location.hash.slice(1), 'vehicles');
    // Another address in the same window. What the page itself writes there does not come back.
    window.addEventListener('hashchange', () => void room.openAddress(location.hash.slice(1), 'vehicles'));
    Object.assign(window, { room, stage: room.stage });
}
start().catch((error) => {
    console.error(error);
    document.getElementById('note')!.textContent = `打不开：${(error as Error).message}`;
});
