import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import classNames from 'classnames';
import type { MenuPage } from './MenuPage';
import type { MenuShell } from './MenuShell';
import { Button, Icon, IconButton, PixelTitle, PrimaryButton } from './parts';
import { ShellFoot } from './ShellFoot';
import type { PageLayer } from './ShellModel';
import { Slot } from './Slot';
export interface MenuFrameProps {
    shell: MenuShell;
}
/** The living map, over it the page, at its edges what is the same on every page: way back, title, sound, full screen, ruler, tip. */
export const MenuFrame: React.FC<MenuFrameProps> = ({ shell }) => {
    const { layers, isWaiting, isDeparting } = useSyncExternalStore(shell.model.subscribe, shell.model.get);
    const last = useRef<MenuPage>(undefined), page = last.current = layers[layers.length - 1]?.page ?? last.current;
    return (<div className={classNames('shell', { departing: isDeparting, waiting: isWaiting })}>
      <Slot element={shell.world.element} className="shell-world"/>
      {layers.map((layer) => <Page key={layer.visit} layer={layer} shell={shell}/>)}
      <Head shell={shell} page={page}/>
      <ShellFoot shell={shell} page={page} visit={layers[layers.length - 1]?.visit}/>
    </div>);
};
const Page: React.FC<{ layer: PageLayer; shell: MenuShell }> = ({ layer: { visit, page, isLeaving }, shell }) => {
    const place = useRef<HTMLElement>(null), open = useRef<HTMLDivElement>(null), { work, side, wide, whole, primary, second, view, flight } = page;
    const target = JSON.stringify(typeof view === 'function' ? view() : view);
    useLayoutEffect(() => {
        if (!isLeaving) {
            shell.showView(view, open.current, flight);
        }
    }, [target, isLeaving]);
    useLayoutEffect(() => {
        if (isLeaving) {
            const timer = setTimeout(() => shell.model.drop(visit), LEAVE_MS);
            return () => clearTimeout(timer);
        }
        shell.focusPage(place.current!);
        if (open.current) {
            const observer = new ResizeObserver(shell.keepView);
            observer.observe(open.current);
            return () => observer.disconnect();
        }
    }, [isLeaving]);
    useLayoutEffect(() => {
        if (!isLeaving) {
            shell.keepFocus(place.current!);
        }
    }, [page]);
    return (<main ref={place} className={classNames('shell-page', isLeaving ? 'leaving' : 'entering')} inert={isLeaving}>
      {whole}
      {wide && <div className="shell-wide shell-rise">{wide}</div>}
      {work && <div className="shell-work shell-rise">{work}</div>}
      {(side || primary || second) && <div className="shell-side">
          <div ref={open} className="shell-open"/>
          {side && <div className="shell-aside shell-rise">{side}</div>}
          {(primary || second) && <div className="shell-acts shell-rise">
              {second && <Button tall {...second}/>}
              {primary && <PrimaryButton className="shell-primary" {...primary}/>}
            </div>}
        </div>}
    </main>);
};
/** As long as the animation in shell.css. */
const LEAVE_MS = 110;
const Head: React.FC<{ shell: MenuShell; page?: MenuPage }> = ({ shell, page }) => (<header className="shell-head">
    {page?.back?.label && <button type="button" className="shell-back" data-part-sound="back" onClick={() => shell.goBack()}>
        <Icon name="back"/>
        <span>{page.back.label}</span>
      </button>}
    {page?.title && !page.whole && <PixelTitle text={page.title} level={1}/>}
    <Tools shell={shell}/>
  </header>);
/** Sound and full screen: on every page at the same place. */
const Tools: React.FC<{ shell: MenuShell }> = ({ shell }) => {
    const { strings, fullScreen, mixer } = shell.options, [isFull, setFull] = useState(() => !!fullScreen?.isFullScreen());
    const isMuted = useSyncExternalStore((listener) => {
        mixer?.onVolumeChange.subscribe(listener);
        return () => mixer?.onVolumeChange.unsubscribe(listener);
    }, () => shell.isMuted);
    useEffect(() => {
        fullScreen?.onChange.subscribe(setFull);
        return () => fullScreen?.onChange.unsubscribe(setFull);
    }, [fullScreen]);
    return (<div className="shell-tools">
      <IconButton icon={isMuted ? 'mute' : 'sound'} label={strings.get('TS:ShellSound')} hint={strings.get('TS:ShellSoundDesc')} pressed={!isMuted} onClick={() => shell.toggleMuted()}/>
      {fullScreen?.isAvailable() && <IconButton icon={isFull ? 'unfull' : 'full'} label={strings.get('TS:ShellFullScreen')} hint={strings.get('STT:Fullscreen')} pressed={isFull} onClick={() => void shell.toggleFullScreen()}/>}
    </div>);
};
