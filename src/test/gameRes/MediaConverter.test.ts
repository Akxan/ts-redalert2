import { describe, expect, spyOn, test } from 'bun:test';
import type { FFmpeg } from '@ffmpeg/ffmpeg';
import { MediaConverter } from '@/engine/gameRes/MediaConverter';

/** Stands for ffmpeg: "converts" by writing the name of the result before the content. */
class FakeFFmpeg {
    readonly files = new Map<string, Uint8Array>();
    readonly commands: string[][] = [];
    isTerminated = false;

    async writeFile(name: string, bytes: Uint8Array): Promise<void> {
        this.files.set(name, bytes);
    }
    async exec(args: string[]): Promise<number> {
        this.commands.push(args);
        const input = this.files.get(args[1])!, output = args.at(-1)!;
        if (!input.length) {
            return 1;
        }
        this.files.set(output, new TextEncoder().encode(`${output}:${new TextDecoder().decode(input)}`));
        return 0;
    }
    async readFile(name: string): Promise<Uint8Array> {
        const file = this.files.get(name);
        if (!file) {
            throw 'ErrnoError: FS error';
        }
        return file;
    }
    async deleteFile(name: string): Promise<void> {
        this.files.delete(name);
    }
    terminate(): void {
        this.isTerminated = true;
    }
}

function createConverter() {
    const programs: FakeFFmpeg[] = [];
    const converter = new MediaConverter(async () => {
        const program = new FakeFFmpeg();
        programs.push(program);
        return program as unknown as FFmpeg;
    });
    const convert = async (name: string, content: string): Promise<string> =>
        new TextDecoder().decode(await converter.convert(`${name}.wav`, new TextEncoder().encode(content), `${name}.mp3`, ['-q:a', '5']));
    return { converter, programs, convert };
}

describe('MediaConverter', () => {
    test('converts all files with one program and leaves nothing behind in it', async () => {
        const { converter, programs, convert } = createConverter();
        expect(programs).toHaveLength(0);
        expect(await convert('one', 'la')).toBe('one.mp3:la');
        expect(await convert('two', 'lala')).toBe('two.mp3:lala');
        expect(programs).toHaveLength(1);
        expect(programs[0].commands).toEqual([['-i', 'one.wav', '-q:a', '5', 'one.mp3'], ['-i', 'two.wav', '-q:a', '5', 'two.mp3']]);
        expect(programs[0].files.size).toBe(0);
        converter.dispose();
        expect(programs[0].isTerminated).toBe(true);
    });

    test('takes a new program after a failure', async () => {
        const { programs, convert } = createConverter();
        await expect(convert('broken', '')).rejects.toBe('ErrnoError: FS error');
        expect(programs[0].isTerminated).toBe(true);
        expect(await convert('next', 'la')).toBe('next.mp3:la');
        expect(programs).toHaveLength(2);
    });

    test('asks only once for a program that cannot be loaded', async () => {
        const warn = spyOn(console, 'warn').mockImplementation(() => { });
        let tries = 0;
        const converter = new MediaConverter(async () => {
            tries++;
            throw 'TypeError: Failed to fetch';
        });
        expect(await converter.isReady()).toBe(false);
        expect(await converter.isReady()).toBe(false);
        await expect(converter.convert('one.wav', new Uint8Array(1), 'one.mp3', [])).rejects.toThrow('No converter for "one.wav"');
        expect(tries).toBe(1);
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });
});
