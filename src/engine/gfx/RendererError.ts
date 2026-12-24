export class RendererError extends Error {
    /** @param reason What the browser said, if it said anything */
    constructor(message?: string, readonly reason: string = '') {
        super(message);
        this.name = 'RendererError';
    }
}
