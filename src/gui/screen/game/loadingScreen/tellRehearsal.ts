import type { LoadingScreenApi } from './LoadingScreenApi';
/** Milliseconds after which one wants to know why nothing happens. */
const UNNOTICED = 4000;
/** @returns Shows on the loading screen how the graphics card gets ready, the last part of loading */
export function tellRehearsal(screen: LoadingScreenApi, strings: { get(key: string, ...values: string[]): string }): (share: number) => void {
    const start = performance.now();
    let told: string | undefined;
    return (share) => {
        screen.onLoadProgress(95 + share * 5);
        const note = share < 1 && performance.now() - start > UNNOTICED ? strings.get('TS:LoadingShaders', String(Math.floor(share * 100))) : undefined;
        if (note !== told) {
            told = note;
            screen.onNote(note);
        }
    };
}
