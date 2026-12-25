export interface LoadingScreenApi {
    start(...args: any[]): Promise<void>;
    onLoadProgress(percent: number): void;
    /** Says why it takes long, in the place of the tips. Nothing = the tips again. */
    onNote(note?: string): void;
    dispose(): void;
    updateViewport(): void;
}
