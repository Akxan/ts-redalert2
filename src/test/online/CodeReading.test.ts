import { describe, expect, test } from 'bun:test';
import { CodeReading } from '@/gui/screen/mainMenu/lan/CodeReading';
import { LanError } from '@/network/lan/LanError';
const strings = { get: (key: string): string => key };
const open = (take: (code: string) => Promise<void> = async () => undefined): { reading: CodeReading; changes: () => number } => {
    let count = 0;
    const reading = new CodeReading(strings, take, () => count++);
    return { reading, changes: () => count };
};
describe('the code of the other side', () => {
    test('is taken without the blanks that came with it, and the camera goes off', async () => {
        const taken: string[] = [], { reading } = open(async (code) => void taken.push(code));
        reading.turnCamera();
        expect(await reading.read('  ra2lan:x\n')).toBe(true);
        expect(taken).toEqual(['ra2lan:x']);
        expect(reading.state).toMatchObject({ isBusy: false, isCameraOn: false, error: undefined });
    });
    test('that is a wrong one leaves the camera on, says why, and the next key takes the reason away', async () => {
        const { reading } = open(() => Promise.reject(new LanError('unreadable')));
        reading.turnCamera();
        expect(await reading.read('hello')).toBe(false);
        expect(reading.state).toMatchObject({ isBusy: false, isCameraOn: true, error: 'TS:LanError:unreadable' });
        reading.write('ra2');
        expect(reading.state.error).toBeUndefined();
    });
    test('is not needed twice at the same time: the camera sees it many times a second', async () => {
        let end = (): void => undefined, count = 0;
        const { reading } = open(() => new Promise((resolve) => { count++; end = resolve; })), first = reading.read('a');
        expect(reading.state.isBusy).toBe(true);
        expect(await reading.read('a')).toBe(false);
        end();
        expect(await first).toBe(true);
        expect(count).toBe(1);
    });
    test('that is empty is asked for', async () => {
        const { reading } = open(() => Promise.reject(new Error('must not be called')));
        await reading.read('  ');
        expect(reading.state.error).toBe('TS:LanNeedCode');
    });
    test('may not be pasted where the browser refuses it, and the player hears it', async () => {
        const { reading } = open(), had = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
        Object.defineProperty(navigator, 'clipboard', { value: { readText: () => Promise.reject(new Error('no')) }, configurable: true });
        await reading.paste();
        had ? Object.defineProperty(navigator, 'clipboard', had) : delete (navigator as any).clipboard;
        expect(reading.state.error).toBe('TS:LanPasteFailed');
    });
    test('begins anew with every page', () => {
        const { reading } = open();
        reading.switchWay();
        reading.write('half a code');
        reading.fail('no camera');
        reading.reset('text');
        expect(reading.state).toEqual({ way: 'text', isCameraOn: false, text: '', isBusy: false, error: undefined });
    });
});
