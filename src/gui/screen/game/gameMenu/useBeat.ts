import { useEffect, useReducer } from 'react';
const BEAT_MS = 500;
/** Draws a part anew twice a second: the match behind the menu goes on, and nobody tells of what changes in it. */
export function useBeat(): void {
    const [, beat] = useReducer((count: number) => count + 1, 0);
    useEffect(() => {
        const timer = setInterval(beat, BEAT_MS);
        return () => clearInterval(timer);
    }, []);
}
