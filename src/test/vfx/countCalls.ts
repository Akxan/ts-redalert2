/**
 * Calls `run` and says how often these functions of an object were asked meanwhile. For tests that count work instead of
 * measuring time.
 */
export function countCalls(target: any, names: string[], run: () => void): number {
    let calls = 0;
    const originals = names.map((name) => target[name]);
    names.forEach((name, i) => {
        target[name] = function (...args: unknown[]) {
            calls++;
            return originals[i].apply(this, args);
        };
    });
    run();
    names.forEach((name) => delete target[name]);
    return calls;
}
