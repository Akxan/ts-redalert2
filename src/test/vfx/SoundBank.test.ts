import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { SoundBank } from '@/engine/vfx/sound/SoundBank';
import { FakeContext } from './fakeAudio';

const warnings = spyOn(console, 'warn').mockImplementation(() => { });
afterEach(() => warnings.mockClear());
const flush = () => new Promise((resolve) => setImmediate(resolve));

/** A bank whose files arrive when `deliver` is called. */
function createBank() {
    const fake = new FakeContext();
    const asked: string[] = [];
    const waiting = new Map<string, { resolve: (bytes: ArrayBuffer) => void; reject: (error: Error) => void }>();
    const bank = new SoundBank((file) => new Promise((resolve, reject) => {
        asked.push(file);
        waiting.set(file, { resolve, reject });
    }));
    const deliver = async (file: string, error?: Error) => {
        const { resolve, reject } = waiting.get(file)!;
        error ? reject(error) : resolve(new TextEncoder().encode(file).buffer as ArrayBuffer);
        await flush();
    };
    return { bank, fake, context: fake as unknown as BaseAudioContext, asked, deliver };
}

describe('SoundBank', () => {
    test('loads a file once, when it is wanted for the first time', async () => {
        const { bank, context, fake, asked, deliver } = createBank();
        expect(bank.get('drip', context)).toBeUndefined();
        expect(bank.get('drip', context)).toBeUndefined();
        await deliver('drip');
        const buffer = bank.get('drip', context);
        expect(buffer).toBeDefined();
        expect(bank.get('drip', context)).toBe(buffer!);
        expect(asked).toEqual(['drip']);
        expect(fake.decoded).toEqual(['drip']);
    });

    test('loads few at a time, and what is wanted now before what may be wanted later', async () => {
        const { bank, context, asked, deliver } = createBank();
        bank.preload(['a', 'b', 'c', 'd', 'e'], context);
        bank.get('f', context);
        expect(asked).toEqual(['a', 'b', 'c']);
        await deliver('b');
        await deliver('a');
        expect(asked).toEqual(['a', 'b', 'c', 'f', 'd']);
    });

    test('reports a broken file once and goes on with the others', async () => {
        const { bank, context, asked, deliver } = createBank();
        bank.preload(['a', 'b', 'c', 'd'], context);
        await deliver('a', new Error('HTTP 404'));
        expect(asked).toContain('d');
        for (let i = 0; i < 5; i++) {
            expect(bank.get('a', context)).toBeUndefined();
        }
        await flush();
        expect(asked.filter((file) => file === 'a')).toHaveLength(1);
        expect(warnings).toHaveBeenCalledTimes(1);
    });

    test('asks again later for a file that did not arrive', async () => {
        let now = 1000;
        const clock = spyOn(performance, 'now').mockImplementation(() => now);
        const { bank, context, asked, deliver } = createBank();
        bank.get('drip', context);
        await deliver('drip', new Error('Failed to fetch'));
        now += 5000;
        expect(bank.get('drip', context)).toBeUndefined();
        expect(asked).toEqual(['drip']);
        now += 20_000;
        bank.preload(['drip'], context);
        await deliver('drip', new Error('Failed to fetch'));
        now += 25_000;
        bank.get('drip', context);
        await deliver('drip');
        expect(bank.get('drip', context)).toBeDefined();
        expect(asked).toEqual(['drip', 'drip', 'drip']);
        expect(warnings).toHaveBeenCalledTimes(1);
        clock.mockRestore();
    });

    test('drops what was not wanted for the longest time when there is no more room', async () => {
        const { bank, context, asked, deliver } = createBank();
        // Each of them takes 48000 * 4 bytes.
        bank.room = 500_000;
        for (const file of ['a', 'b', 'c']) {
            bank.get(file, context);
            await deliver(file);
            bank.get('a', context);
        }
        expect(bank.get('a', context)).toBeDefined();
        expect(bank.get('c', context)).toBeDefined();
        expect(bank.get('b', context)).toBeUndefined();
        expect(asked).toEqual(['a', 'b', 'c', 'b']);
    });

    test('needs half of the room for two channels on a weak device', async () => {
        const { bank, context, deliver } = createBank();
        bank.isMono = true;
        bank.get('rainSoft', context);
        await deliver('rainSoft');
        expect(bank.get('rainSoft', context)!.numberOfChannels).toBe(1);
        bank.isMono = false;
        bank.get('rainStorm', context);
        await deliver('rainStorm');
        expect(bank.get('rainStorm', context)!.numberOfChannels).toBe(2);
    });
});
