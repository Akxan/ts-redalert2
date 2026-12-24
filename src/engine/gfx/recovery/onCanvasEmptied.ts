/**
 * When the graphics process of the browser ends, not only the picture of the game is gone. Every 2D canvas of the page is
 * empty as well and has forgotten the settings of its context. The HUD is simply built anew then. This is for the
 * pictures that live longer.
 * @param paintAgain Called as soon as the canvas can be painted again
 * @returns Stops waiting
 */
export function onCanvasEmptied(canvas: HTMLCanvasElement, paintAgain: () => void): () => void {
    canvas.addEventListener('contextrestored', paintAgain);
    return () => canvas.removeEventListener('contextrestored', paintAgain);
}
