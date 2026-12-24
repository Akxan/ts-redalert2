import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { GraphicsHealth } from '@/engine/gfx/recovery/GraphicsHealth';
import { listWaysOut } from '@/gui/recovery/GraphicsNotice';
import { PictureLossCare } from '@/gui/screen/game/PictureLossCare';

const { warn, error } = console;
beforeEach(() => {
    console.warn = console.error = () => { };
});
afterEach(() => {
    Object.assign(console, { warn, error });
});

function start(isHeld: boolean, save?: () => Promise<void>) {
    const seen: string[] = [], health = new GraphicsHealth(() => ({ isGranted: false, reason: 'blocked' }));
    const player = { isLocked: true, isMenuOpen: false };
    const care = new PictureLossCare({
        isHeld, save, health,
        pointer: {
            lock: () => (seen.push('lock'), player.isLocked = true),
            unlock: () => (seen.push('unlock'), player.isLocked = false),
            getUserLockMode: () => player.isLocked,
        },
        sound: { audioSystem: { setMuted: (isMuted) => seen.push(isMuted ? 'silence' : 'sound') } },
        isMenuOpen: () => player.isMenuOpen,
    });
    return { care, health, player, seen };
}

describe('PictureLossCare', () => {
    test('a short loss saves the recording and nothing else', async () => {
        let saves = 0;
        const { health, seen } = start(true, async () => void saves++);
        expect(health.match).toEqual({ isHeld: true, isSaved: false });
        health.lose(0);
        await Promise.resolve();
        expect(saves).toBe(1);
        expect(health.match!.isSaved).toBe(true);
        health.recover();
        expect(seen).toEqual([]);
    });

    test('a block gives the mouse to the notice and silences a match that stands still, until the picture is back', () => {
        const { health, seen } = start(true);
        health.lose(0);
        health.check(3000);
        expect(seen).toEqual(['unlock', 'silence']);
        health.recover();
        expect(seen).toEqual(['unlock', 'silence', 'sound', 'lock']);
    });

    test('a match against others is heard further on', () => {
        const { health, seen } = start(false);
        health.lose(0);
        health.check(3000);
        health.recover();
        expect(seen).toEqual(['unlock', 'lock']);
    });

    test('nobody gets a locked mouse who had none, or who is in the menu', () => {
        for (const change of [{ isLocked: false }, { isMenuOpen: true }]) {
            const { health, player, seen } = start(false);
            Object.assign(player, change);
            health.lose(0);
            health.check(3000);
            health.recover();
            expect(seen).toEqual(['unlock']);
        }
    });

    test('says nothing about a recording that could not be stored', async () => {
        const { health } = start(true, () => Promise.reject(new Error('no space')));
        health.lose(0);
        await new Promise((resolve) => setTimeout(resolve));
        expect(health.match!.isSaved).toBe(false);
    });

    test('the end of the match takes the silence with it, but not the match that comes next', () => {
        const { care, health, seen } = start(true);
        health.lose(0);
        health.check(3000);
        const next = health.match = { isHeld: false, isSaved: false };
        care.dispose();
        expect(seen).toEqual(['unlock', 'silence', 'sound']);
        expect(health.match).toBe(next);
        health.recover();
        expect(seen.length).toBe(3);
    });
});

test('a page that is shut out is reloaded first, a browser without a graphics card is closed first', () => {
    const strings = { get: (key: string) => key.slice(11) };
    expect(listWaysOut(strings, true)).toEqual(['Reload', 'Quit']);
    expect(listWaysOut(strings, false)).toEqual(['Quit', 'Reload']);
});
