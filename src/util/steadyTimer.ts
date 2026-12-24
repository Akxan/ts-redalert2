/** Calls back at a steady pace, also while the page is hidden: then only the timers of a worker keep it. */
export function startSteadyTimer(millis: number, callback: () => void): () => void {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${millis});`], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = callback;
    return () => {
        worker.terminate();
        URL.revokeObjectURL(url);
    };
}
