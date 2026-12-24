import type { FFmpeg } from '@ffmpeg/ffmpeg';
import { supportsModuleWorkers } from '@/platform/moduleWorkers';

/** Milliseconds for its 32 MB. A server that cannot be reached may keep silent for ever, and the game can do without. */
const LONGEST_LOAD = 300_000;

/**
 * Turns music and videos of the original game into files that browsers play. The program behind it has 32 MB and comes
 * from another server, so it is loaded when it is first needed and then serves the whole import.
 */
export class MediaConverter {
    private ffmpeg?: FFmpeg;
    private cannotLoad = false;

    constructor(private readonly load: () => Promise<FFmpeg> = loadFFmpeg) { }

    /** False when the program cannot be loaded; asking again does not try it again. */
    async isReady(): Promise<boolean> {
        if (!this.ffmpeg && !this.cannotLoad) {
            try {
                this.ffmpeg = await this.load();
            }
            catch (error) {
                console.warn('The converter for music and videos cannot be loaded', error);
                this.cannotLoad = true;
            }
        }
        return !!this.ffmpeg;
    }

    /** @param options How the result is encoded; its name decides about the format */
    async convert(name: string, bytes: Uint8Array, resultName: string, options: string[]): Promise<Uint8Array> {
        if (!await this.isReady()) {
            throw new Error(`No converter for "${name}"`);
        }
        const ffmpeg = this.ffmpeg!;
        try {
            await ffmpeg.writeFile(name, bytes);
            await ffmpeg.exec(['-i', name, ...options, resultName]);
            const result = await ffmpeg.readFile(resultName) as Uint8Array;
            await ffmpeg.deleteFile(name);
            await ffmpeg.deleteFile(resultName);
            return result;
        }
        catch (error) {
            // The program may be broken after a failure; the next file gets a new one.
            this.dispose();
            throw error;
        }
    }

    dispose(): void {
        this.ffmpeg?.terminate();
        this.ffmpeg = undefined;
    }
}

async function loadFFmpeg(): Promise<FFmpeg> {
    if (!await supportsModuleWorkers()) {
        throw new Error('This browser cannot run it');
    }
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const ffmpeg = new FFmpeg();
    try {
        await ffmpeg.load({}, { signal: AbortSignal.timeout(LONGEST_LOAD) });
    }
    catch (error) {
        ffmpeg.terminate();
        throw error;
    }
    return ffmpeg;
}
