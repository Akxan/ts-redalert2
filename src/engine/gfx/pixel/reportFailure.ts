const reported = new Set<string>();
/** For decoration that switches itself off instead of ending the match. The same problem is only logged once. */
export function reportFailure(part: string, error: unknown): void {
    const problem = `${part}: ${error}`;
    if (!reported.has(problem)) {
        reported.add(problem);
        console.error(`${part}: switched off after an error`, error);
    }
}
