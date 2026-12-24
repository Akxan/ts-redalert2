let answer: Promise<boolean> | undefined;
/**
 * Whether a worker can be a module like the rest of the program. Firefox before version 114 has workers, but only of the old
 * kind, and nobody notices before one is started: some of its users would wait for an answer for ever.
 */
export function supportsModuleWorkers(createWorker = (url: string): Worker => new Worker(url, { type: 'module' })): Promise<boolean> {
    return answer ??= new Promise((resolve) => {
        // Outside of a module these words are a mistake.
        const url = URL.createObjectURL(new Blob(['import.meta; postMessage(true);'], { type: 'text/javascript' }));
        const end = (isSupported: boolean): void => {
            worker?.terminate();
            URL.revokeObjectURL(url);
            resolve(isSupported);
        };
        let worker: Worker | undefined;
        try {
            worker = createWorker(url);
            worker.onmessage = () => end(true);
            worker.onerror = (event) => {
                event.preventDefault();
                end(false);
            };
        }
        catch {
            end(false);
        }
    });
}
