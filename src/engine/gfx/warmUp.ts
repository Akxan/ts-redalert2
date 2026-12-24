import type * as THREE from 'three';
/** What has to happen before the next step: a moment for the browser, or all shaders that were asked for. */
export type Pause = 'breath' | 'shaders';
/** Milliseconds between two looks at the shaders, and after how many nobody waits for them any longer. */
const SHADER_INTERVAL = 25;
const MOST_WAITING = 45000;
/** Nobody sees a hidden tab, and there the browser lets every pause last a second. */
const breathe = (): Promise<void> => document.hidden ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve));
/**
 * Does the work of the first picture bit by bit while something else covers the canvas, and never waits for the graphics card in one piece.
 * @param isOver True as soon as nobody needs the rest
 */
export async function warmUp(renderer: THREE.WebGLRenderer, steps: Iterable<Pause>, isOver: () => boolean): Promise<void> {
    for (const pause of steps) {
        await breathe();
        for (const end = performance.now() + MOST_WAITING; pause === 'shaders' && !isOver() && isBuilding(renderer) && performance.now() < end;) {
            await new Promise((resolve) => setTimeout(resolve, SHADER_INTERVAL));
        }
        if (isOver()) {
            return;
        }
    }
}
/** Asking a shader anything else before it is ready would stop everything until it is. */
export function isBuilding({ info: { programs } }: THREE.WebGLRenderer): boolean {
    return !!programs?.some((program) => !(program as unknown as { isReady(): boolean }).isReady());
}
