import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import classNames from 'classnames';
import type { Strings } from '@/data/Strings';
import { ReactFormat } from '@/gui/ReactFormat';
import { Button, KeyHint, measureBy, PixelTitle, PrimaryButton, ScrollArea, toParagraphs } from '@/gui/shell/parts';
import { overElement } from '@/gui/shell/parts/rootElement';
import './stopPage.css';
type Texts = Pick<Strings, 'get'>;
export interface StopPageProps {
    /** Name of the game. */
    name: string;
    /** The first paragraph is what is wrong, the others are what helps. */
    message: string;
    /** What there is to do, one after the other. */
    steps?: readonly string[];
    /** Not there if the page must not begin anew by itself. */
    retry?: { label: string; onClick(): void };
    /** Another way to go on. */
    other?: { label: string; onClick(): void };
    /** For whoever looks for the cause. */
    details?: { title: string; text: string };
    /** Is called once with the element of the page. */
    onShown?(page: HTMLElement): void;
}
/** The game cannot start: the start page without its living map, which may be the very thing that is missing. */
export const StopPage: React.FC<StopPageProps> = ({ name, message, steps, retry, other, details, onShown }) => {
    const page = useRef<HTMLDivElement>(null), [what, ...help] = toParagraphs(message, ReactFormat.formatUrls);
    // It fills the window like the menus: nobody looks after the size of the root element this early.
    useLayoutEffect(() => {
        measureBy(page.current!);
        onShown?.(page.current!);
        return () => measureBy();
    }, []);
    useEffect(() => page.current?.querySelector<HTMLElement>('.shell-primary')?.focus(), []);
    return createPortal(<div ref={page} className={classNames('stop-page', { active: retry || other })} role="alertdialog" aria-label={name}>
      <div className="stop-world"/>
      <div className="stop-words">
        <PixelTitle text={name} size={4.7} level={1}/>
        <div className="stop-what">{what}</div>
        {(help.length > 0 || steps) && (<div className="th-saying stop-help">
            {help}
            {steps && <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>}
          </div>)}
        {details && (<div className="th-plate stop-details">
            <h2>{details.title}</h2>
            <ScrollArea readable aria-label={details.title}><pre>{details.text}</pre></ScrollArea>
          </div>)}
      </div>
      {(retry || other) && (<div className="stop-acts">
          {other && <Button tall label={other.label} onClick={other.onClick}/>}
          {retry && <PrimaryButton className="shell-primary" label={retry.label} onClick={retry.onClick}/>}
        </div>)}
      <div className="stop-foot">{retry && <KeyHint keys="Enter" label={retry.label}/>}</div>
    </div>, overElement());
};
/** What somebody who looks for the cause wants to know: the error, what has led to it, and where. */
export function describeError(error: unknown, version = ''): string {
    const lines: string[] = [];
    let cause = error;
    // An error may name itself as its cause.
    for (let depth = 0; cause && depth < 5; depth++) {
        lines.push(cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause));
        cause = (cause as { cause?: unknown }).cause;
    }
    const stack = error instanceof Error ? (error.stack ?? '').split('\n').map((line) => line.trim()).filter((line) => /^at |@/.test(line)).slice(0, 12) : [];
    return [...lines, ...stack, [version, globalThis.navigator?.userAgent].filter(Boolean).join(' | ')].filter(Boolean).join('\n');
}
/** For the time before there is a menu. The page stays until the player takes the other way, if there is one. */
export function showStopPage(strings: Texts, message: string, { error, version, steps, canReload = true, other, onShown }: {
    error?: unknown;
    version?: string;
    steps?: readonly string[];
    /** No if the browser goes on refusing after a page has reloaded itself. */
    canReload?: boolean;
    /** Label of the button that lets the start go on without what is missing. */
    other?: string;
    onShown?(page: HTMLElement): void;
} = {}): Promise<void> {
    return new Promise((resolve) => {
        // It hangs elsewhere, the element is only there because React wants one.
        const root = createRoot(document.createElement('div'));
        root.render(<StopPage name={strings.get('TS:ShellName')} message={message} steps={steps} onShown={onShown} details={error ? { title: strings.get('TS:ErrorDetails'), text: describeError(error, version) } : undefined} retry={canReload ? { label: strings.get('TS:TryAgain'), onClick: () => window.location.reload() } : undefined} other={other ? {
                label: other,
                onClick: () => {
                    root.unmount();
                    resolve();
                },
            } : undefined}/>);
    });
}
