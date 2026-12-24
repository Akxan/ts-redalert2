/** Value of a short stepped motion: one entry per `stepTime`, the last one stays. */
export function getStep(steps: readonly number[], elapsed: number, stepTime: number): number {
    return steps[Math.min(steps.length - 1, Math.max(0, Math.floor(elapsed / stepTime)))];
}
