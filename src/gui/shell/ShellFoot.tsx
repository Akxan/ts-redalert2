import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { pickTips, tellTip } from '@/gui/screen/game/loadingScreen/LoadingTips';
import { formatPlace } from './formatPlace';
import type { MenuPage } from './MenuPage';
import type { MenuShell } from './MenuShell';
import { useScale } from './parts';
import { paintRuler, rulerHeight } from './ruler';
interface Note {
    title: string;
    text: string;
}
interface ShellFootProps {
    shell: MenuShell;
    page?: MenuPage;
    /** The number of the page. */
    visit?: number;
}
/** The ruler with the place in view, a tip or the reason why something cannot be done, and the keys of the page. */
export const ShellFoot: React.FC<ShellFootProps> = ({ shell, page, visit }) => {
    const { strings } = shell.options, note = useNote(visit);
    const [tip] = useState(() => pickTips(1, !!window.matchMedia?.('(pointer: coarse)').matches)[0]);
    const said = useSyncExternalStore((listener) => {
        shell.said.onChange.subscribe(listener);
        return () => shell.said.onChange.unsubscribe(listener);
    }, () => shell.said.value);
    const { title, text } = said ? { title: strings.get('TS:DialogNotice'), text: said } : note ?? { title: page?.tipTitle ?? strings.get('TS:LoadingTip'), text: page?.tip ?? tellTip(strings, tip) };
    return (<footer className="shell-foot">
      {shell.options.ruler ?? <Ruler shell={shell} page={page}/>}
      <div className="shell-words">
        <p className="shell-tip" role="status">{title && <b>{title}</b>}{text}</p>
        <p className="shell-keys">{page?.keys?.map(({ key, label }) => <span key={key}><kbd>{key}</kbd>{label}</span>)}</p>
      </div>
    </footer>);
};
/** What the thing under the pointer, or the one that has got the focus, says about itself. Nothing of it is left on another page. */
function useNote(visit?: number): Note | undefined {
    const [note, setNote] = useState<Note>();
    useEffect(() => {
        let owner: Element | null = null;
        setNote(undefined);
        const read = ({ target }: Event): void => {
            const next = target instanceof Element ? target.closest<HTMLElement>('[data-r-tooltip]') : null;
            if (next !== owner) {
                owner = next;
                const text = next?.dataset.rTooltip;
                setNote(text ? { title: next!.dataset.rTitle ?? '', text } : undefined);
            }
        };
        document.addEventListener('pointerover', read);
        document.addEventListener('focusin', read);
        return () => {
            document.removeEventListener('pointerover', read);
            document.removeEventListener('focusin', read);
        };
    }, [visit]);
    return note;
}
/** The scale of the loading page: here it measures the longitude under the map. */
const Ruler: React.FC<{ shell: MenuShell; page?: MenuPage }> = ({ shell, page }) => {
    const canvas = useRef<HTMLCanvasElement>(null), { px, rem } = useScale(), { world } = shell;
    const view = typeof page?.view === 'function' ? page.view() : page?.view, mark = page?.mark === undefined ? view : page.mark, words = mark ? formatPlace(mark) : '';
    useLayoutEffect(() => {
        const draw = (): void => paintRuler(canvas.current!, { px, rem, mark: mark ?? undefined, view, world });
        draw();
        const observer = new ResizeObserver(draw);
        observer.observe(canvas.current!.parentElement!);
        world.onMove.subscribe(draw);
        return () => {
            observer.disconnect();
            world.onMove.unsubscribe(draw);
        };
    }, [world, px, rem, mark?.lon, mark?.lat, view?.lon]);
    return (<div className="shell-ruler">
      <div className="shell-scale"><canvas ref={canvas} height={rulerHeight(rem)} aria-hidden="true"/></div>
      {words && <span className="shell-place">{words}</span>}
    </div>);
};
