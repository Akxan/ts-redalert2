import { useSyncExternalStore } from 'react';
import { fitOver, pageSize, setMenu } from './rootElement';
/** Sizes that hang on the window. */
export interface Scale {
    /** Page pixels per pixel of the painted map, always a whole number of pixels of the screen. */
    px: number;
    /** Size of the letters of the page, the `rem` of theatre.css. */
    rem: number;
}
/** One pixel of the map: 2 page pixels up to 1200 lines, 3 at 1440, 5 at 2160. */
export function mapPixel(height: number, ratio = 1): number {
    const wanted = Math.max(2, Math.round(height / 480));
    return Math.max(1, Math.round(wanted * ratio)) / ratio;
}
/** 14 at 768 lines, 15.5 at 860, 19.4 at 1080, 39 at 2160. The same sum stands in theatre.css for the time before the program runs. */
export function letterSize(width: number, height: number): number {
    return Math.min(64, Math.max(14, Math.min(height * 0.018, width * 0.0134)));
}
const listeners = new Set<() => void>();
let current: Scale | undefined, isFollowing = false;
function refresh(): void {
    const { width, height } = pageSize(), next: Scale = { px: mapPixel(height, window.devicePixelRatio || 1), rem: letterSize(width, height) };
    fitOver();
    if (next.px !== current?.px || next.rem !== current?.rem) {
        current = next;
        const { style } = document.documentElement;
        style.setProperty('--px', `${next.px}px`);
        style.fontSize = `${next.rem}px`;
        listeners.forEach((listener) => listener());
    }
}
/** Keeps the sizes of the page right for the window, as long as the page is there. */
export function followWindow(): void {
    if (isFollowing) {
        return;
    }
    isFollowing = true;
    refresh();
    window.addEventListener('resize', refresh);
    const root = document.getElementById('ra2web-root');
    if (root && typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(refresh).observe(root);
    }
}
/**
 * The menus before a match fill the window, even when a smaller resolution was chosen for the battle. Their frame gives its element
 * here when it opens, and nothing when it closes: letters are measured by the window meanwhile, questions cover all of it.
 */
export function measureBy(menu?: HTMLElement): void {
    setMenu(menu);
    followWindow();
    refresh();
}
export function getScale(): Scale {
    if (!current) {
        followWindow();
    }
    return current!;
}
function subscribe(listener: () => void): () => void {
    followWindow();
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
/** Draws a part anew when the window has got another size. */
export function useScale(): Scale {
    return useSyncExternalStore(subscribe, getScale);
}
