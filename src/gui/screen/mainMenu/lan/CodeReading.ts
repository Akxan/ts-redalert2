import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { LanError } from '@/network/lan/LanError';
import { readCodeOfFile } from './component/CameraView';
export type ReadingWay = 'scan' | 'text';
export interface ReadingState {
    way: ReadingWay;
    isCameraOn: boolean;
    /** What stands in the field for the text. */
    text: string;
    isBusy: boolean;
    error?: string;
}
export function describeLanError(strings: Strings, error: unknown): string {
    if (error instanceof LanError) {
        return strings.get(`TS:LanError:${error.code}`);
    }
    console.error('[LanSetup] The connection failed:', error);
    return strings.get('TS:LanError:Unknown');
}
/** The code of the other side comes in: by camera, from a picture, or as a text. */
export class CodeReading {
    private _state: ReadingState = { way: 'scan', isCameraOn: false, text: '', isBusy: false };
    /** @param take Does something with the code, and fails if it is a wrong one */
    constructor(private readonly strings: Strings, private readonly take: (code: string) => Promise<void>, private readonly onChange: () => void) { }
    get state(): Readonly<ReadingState> {
        return this._state;
    }
    /** Begins anew. The camera is off. */
    reset(way: ReadingWay): void {
        this.change({ way, isCameraOn: false, text: '', isBusy: false, error: undefined });
    }
    readonly switchWay = (): void => this.change({ way: this.state.way === 'scan' ? 'text' : 'scan', isCameraOn: false, error: undefined });
    readonly turnCamera = (): void => this.change({ isCameraOn: !this.state.isCameraOn, error: undefined });
    readonly fail = (error: string): void => this.change({ isCameraOn: false, error });
    readonly write = (text: string): void => this.change({ text, error: undefined });
    readonly paste = async (): Promise<void> => {
        try {
            this.write(await navigator.clipboard.readText());
        }
        catch {
            this.change({ error: this.strings.get('TS:LanPasteFailed') });
        }
    };
    /** @returns Whether it was the right code */
    readonly read = async (code: string): Promise<boolean> => {
        if (this.state.isBusy) {
            return false;
        }
        if (!code.trim()) {
            this.change({ error: this.strings.get('TS:LanNeedCode') });
            return false;
        }
        this.change({ isBusy: true, error: undefined });
        try {
            await this.take(code.trim());
            this.change({ isBusy: false, isCameraOn: false });
            return true;
        }
        catch (error) {
            this.change({ isBusy: false, error: describeLanError(this.strings, error) });
            return false;
        }
    };
    readonly readFile = async (file: Blob): Promise<void> => {
        let code: string | undefined;
        try {
            code = await readCodeOfFile(file);
        }
        catch (error) {
            console.warn('[CodeReading] Not a picture', error);
        }
        await (code === undefined ? this.fail(this.strings.get('TS:LanNoCodeFound')) : this.read(code));
    };
    private change(change: Partial<ReadingState>): void {
        this._state = { ...this._state, ...change };
        this.onChange();
    }
}
