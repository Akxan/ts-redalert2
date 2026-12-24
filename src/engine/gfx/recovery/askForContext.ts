/** What the browser says to a page that wants to draw. */
export interface Answer {
    readonly isGranted: boolean;
    /** Why not, in the words of the browser. Some give no reason. */
    readonly reason: string;
}
/** Chrome: "Web page caused context loss and was blocked". */
const BLOCK = /\bblocked\b|caused context loss|not allowed to create/i;
/** Did the browser shut out this page, and not only find no graphics card that it can use? */
export function isBlock(reason: string): boolean {
    return BLOCK.test(reason);
}
/**
 * Runs something that asks a canvas for its context.
 * @returns What the browser said about it, empty if it had nothing against it
 */
export function hearRefusal(canvas: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'>, request: () => void): string {
    let reason = '';
    const listen = (event: Event): void => {
        reason = (event as WebGLContextEvent).statusMessage ?? '';
    };
    canvas.addEventListener('webglcontextcreationerror', listen);
    try {
        request();
    }
    finally {
        canvas.removeEventListener('webglcontextcreationerror', listen);
    }
    return reason;
}
/** Asks for a context only to hear the answer, and gives it back at once: browsers allow few of them at a time. */
export function askForContext(createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')): Answer {
    let isGranted = false, reason = '';
    try {
        const canvas = createCanvas();
        reason = hearRefusal(canvas, () => {
            const gl = canvas.getContext('webgl2');
            isGranted = !!gl && !gl.isContextLost();
            gl?.getExtension('WEBGL_lose_context')?.loseContext();
        });
    }
    catch (error) {
        return { isGranted: false, reason: String(error) };
    }
    return { isGranted, reason };
}
